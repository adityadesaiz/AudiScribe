import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Body parser with 200MB limits for base64 audio uploads
  app.use(express.json({ limit: "200mb" }));
  app.use(express.urlencoded({ limit: "200mb", extended: true }));

  // Initialize Gemini client safely
  let ai: GoogleGenAI | null = null;
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
          'x-goog-api-client': 'aistudio-build'
        }
      }
    });
  }

  // Store active chunked upload sessions
  interface UploadSession {
    mimeType: string;
    chunks: Buffer[];
    totalChunks: number;
    uploadedCount: number;
    createdAt: number;
  }

  const uploadSessions = new Map<string, UploadSession>();

  // Periodically clean up old sessions (older than 30 minutes) to prevent memory leaks
  setInterval(() => {
    const now = Date.now();
    for (const [id, session] of uploadSessions.entries()) {
      if (now - session.createdAt > 30 * 60 * 1000) {
        uploadSessions.delete(id);
      }
    }
  }, 5 * 60 * 1000);

  // 1. Initialize Chunked Upload Session
  app.post("/api/upload-chunk/init", (req, res) => {
    try {
      const { mimeType, totalChunks } = req.body;
      if (!mimeType) {
        return res.status(400).json({ error: "Missing mimeType" });
      }
      if (!totalChunks || typeof totalChunks !== "number" || totalChunks <= 0) {
        return res.status(400).json({ error: "Invalid or missing totalChunks" });
      }

      const uploadId = Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
      uploadSessions.set(uploadId, {
        mimeType,
        chunks: new Array(totalChunks),
        totalChunks,
        uploadedCount: 0,
        createdAt: Date.now()
      });

      res.json({ uploadId });
    } catch (err: any) {
      console.error("Init upload error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // 2. Upload Individual Chunk
  app.post("/api/upload-chunk", (req, res) => {
    try {
      const { uploadId, chunkIndex, totalChunks, chunkData } = req.body;
      if (!uploadId || chunkIndex === undefined || totalChunks === undefined || !chunkData) {
        return res.status(400).json({ error: "Missing required parameters" });
      }

      const session = uploadSessions.get(uploadId);
      if (!session) {
        return res.status(404).json({ error: "Upload session not found or expired" });
      }

      if (chunkIndex < 0 || chunkIndex >= session.totalChunks) {
        return res.status(400).json({ error: "Invalid chunkIndex" });
      }

      // Convert the base64 chunk data to Buffer
      const buffer = Buffer.from(chunkData, "base64");
      
      if (!session.chunks[chunkIndex]) {
        session.chunks[chunkIndex] = buffer;
        session.uploadedCount++;
      }

      res.json({ success: true, uploadedCount: session.uploadedCount, totalChunks: session.totalChunks });
    } catch (err: any) {
      console.error("Upload chunk error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Helper to robustly call Gemini with retries, exponential backoff, and model fallback on 503 / high demand
  async function generateWithFallbackAndRetry(
    primaryModel: string,
    contents: any[],
    baseConfig: any
  ): Promise<any> {
    if (!ai) {
      throw new Error("Gemini API key is not configured.");
    }

    // Determine fallback models ordered by speed & availability
    const fallbackChain = [
      primaryModel,
      "gemini-2.5-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-2.5-pro"
    ];
    // Remove duplicates while preserving priority order
    const modelsToTry = Array.from(new Set(fallbackChain));

    let lastError: any = null;

    for (let modelIndex = 0; modelIndex < modelsToTry.length; modelIndex++) {
      const model = modelsToTry[modelIndex];
      const maxRetries = modelIndex === 0 ? 2 : 1; // Retry primary twice, fallback once

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          // Prepare config for this model
          const config = { ...baseConfig };
          // If flash model, zero out thinking budget for maximum speed
          if (model.includes("flash")) {
            config.thinkingConfig = { thinkingBudget: 0 };
          } else {
            delete config.thinkingConfig;
          }

          const response = await ai.models.generateContent({
            model,
            contents,
            config,
          });

          let text = response.text;
          if (!text) {
            throw new Error(`Empty response returned from Gemini (${model}).`);
          }

          // Clean markdown wrappers if present
          text = text.trim();
          if (text.startsWith("```json")) {
            text = text.replace(/^```json\s*/i, "").replace(/\s*```$/, "");
          } else if (text.startsWith("```")) {
            text = text.replace(/^```\s*/, "").replace(/\s*```$/, "");
          }

          const parsed = JSON.parse(text.trim());
          return parsed;

        } catch (err: any) {
          lastError = err;
          const errorMsg = err?.message || JSON.stringify(err) || "";
          const isUnavailableOrRateLimited =
            errorMsg.includes("503") ||
            errorMsg.includes("UNAVAILABLE") ||
            errorMsg.includes("high demand") ||
            errorMsg.includes("429") ||
            errorMsg.includes("RESOURCE_EXHAUSTED") ||
            errorMsg.includes("overloaded");

          console.warn(`[Gemini Attempt] Model: ${model}, Attempt: ${attempt + 1}/${maxRetries + 1}, Error: ${errorMsg}`);

          // If it's a 503 or transient error and we have retries left for this model, wait and retry
          if (attempt < maxRetries && isUnavailableOrRateLimited) {
            const delayMs = 1200 * (attempt + 1) + Math.random() * 500;
            await new Promise((r) => setTimeout(r, delayMs));
            continue;
          }

          // If not retrying on this model, break inner loop and switch to next fallback model
          break;
        }
      }
    }

    throw lastError || new Error("All Gemini models failed to transcribe audio. Please try again.");
  }

  // 3. Process Chunked Upload Session with Gemini
  app.post("/api/process-audio-chunked", async (req, res) => {
    try {
      if (!ai) {
        return res.status(500).json({
          error: "Gemini API key is not configured. Please check your secrets panel in Settings."
        });
      }

      const { uploadId, prompt, customInstructions, model, speedMode } = req.body;
      const targetModel = model || "gemini-3.7-flash";
      if (!uploadId) {
        return res.status(400).json({ error: "Missing uploadId" });
      }

      const session = uploadSessions.get(uploadId);
      if (!session) {
        return res.status(404).json({ error: "Upload session not found or expired. Please try uploading the file again." });
      }

      // Verify all chunks are received
      for (let i = 0; i < session.totalChunks; i++) {
        if (!session.chunks[i]) {
          return res.status(400).json({ error: `Missing chunk at index ${i}. Upload is incomplete.` });
        }
      }

      // Combine all chunks and convert to Base64 for the inlineData API call
      const fullBuffer = Buffer.concat(session.chunks);
      const audioData = fullBuffer.toString("base64");
      const mimeType = session.mimeType;

      // Delete session from memory to free space
      uploadSessions.delete(uploadId);

      const audioPart = {
        inlineData: {
          mimeType,
          data: audioData,
        },
      };

      const systemInstruction = speedMode === "turbo" 
        ? `You are an ultra-fast audio transcription engine.
Transcribe the audio accurately and provide a concise summary with key highlights. Format output as valid JSON matching schema.`
        : `You are an expert audio transcription and analysis system.
Analyze the provided audio file and generate:
1. An extremely accurate, complete, word-for-word (or clean-read) transcript.
2. A comprehensive, beautifully formatted summary of the main discussion.
3. 3-7 key takeaways as scannable bullet points.
4. Action items with clear owners/tasks if mentioned.
5. A list of logical chapter-based or topic-based segments with relative time stamps (e.g. 00:00, 01:15, etc.).
6. Key topics/keywords.
7. Technical or speaker overview characteristics (e.g., sound quality, speaker count, primary language, tone).

Format the output as a clean, structured JSON object fitting the response schema. If there are no specific action items, return an empty array. Do not invent timestamps if they cannot be reasonably estimated; estimate them logically based on the audio flow.`;

      const userPrompt = prompt 
        ? `Here is the audio file to analyze. Please pay special attention to this context/request: "${prompt}".\n${customInstructions || ""}`
        : `Please transcribe and analyze this audio file.\n${customInstructions || ""}`;

      const config: any = {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transcript: {
              type: Type.STRING,
              description: "The full text transcription of the audio, broken into readable paragraphs. Use speaker labels like Speaker 1:, Speaker 2: if multiple speakers are detected."
            },
            summary: {
              type: Type.STRING,
              description: "A concise, executive summary of the entire audio conversation or content."
            },
            keyTakeaways: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "The most important bullet points, key takeaways, or learnings."
            },
            actionItems: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Tasks, action items, or follow-ups explicitly or implicitly stated in the audio."
            },
            chapters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: "Segment or chapter title." },
                  time: { type: Type.STRING, description: "Timestamp representing the beginning of this segment (e.g., '00:00', '01:30')." },
                  summary: { type: Type.STRING, description: "Short summary of what is discussed in this segment." }
                },
                required: ["title", "time", "summary"]
              },
              description: "Sequential list of topics or chapters discussed in the audio with timestamps."
            },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "List of key terms, names, or concepts mentioned frequently."
            },
            speakerInfo: {
              type: Type.STRING,
              description: "Information about speakers (e.g., '2 speakers discussing technical specs, clear recording quality')."
            }
          },
          required: ["transcript", "summary", "keyTakeaways", "actionItems", "chapters", "keywords", "speakerInfo"]
        }
      };

      const parsedResult = await generateWithFallbackAndRetry(
        targetModel,
        [audioPart, { text: userPrompt }],
        config
      );

      res.json(parsedResult);

    } catch (error: any) {
      console.error("Error processing audio in chunked flow:", error);
      res.status(500).json({
        error: error.message || "An error occurred while transcribing the audio file."
      });
    }
  });

  // API endpoint for Audio Transcription and Summary
  app.post("/api/process-audio", async (req, res) => {
    try {
      if (!ai) {
        return res.status(500).json({
          error: "Gemini API key is not configured. Please check your secrets panel in Settings."
        });
      }

      const { audioData, mimeType, prompt, customInstructions, model, speedMode } = req.body;
      const targetModel = model || "gemini-3.7-flash";

      if (!audioData) {
        return res.status(400).json({ error: "No audio data provided." });
      }

      if (!mimeType) {
        return res.status(400).json({ error: "Missing audio mimeType." });
      }

      const audioPart = {
        inlineData: {
          mimeType,
          data: audioData,
        },
      };

      const systemInstruction = speedMode === "turbo"
        ? `You are an ultra-fast audio transcription engine.
Transcribe the audio accurately and provide a concise summary with key highlights. Format output as valid JSON matching schema.`
        : `You are an expert audio transcription and analysis system.
Analyze the provided audio file and generate:
1. An extremely accurate, complete, word-for-word (or clean-read) transcript.
2. A comprehensive, beautifully formatted summary of the main discussion.
3. 3-7 key takeaways as scannable bullet points.
4. Action items with clear owners/tasks if mentioned.
5. A list of logical chapter-based or topic-based segments with relative time stamps (e.g. 00:00, 01:15, etc.).
6. Key topics/keywords.
7. Technical or speaker overview characteristics (e.g., sound quality, speaker count, primary language, tone).

Format the output as a clean, structured JSON object fitting the response schema. If there are no specific action items, return an empty array. Do not invent timestamps if they cannot be reasonably estimated; estimate them logically based on the audio flow.`;

      const userPrompt = prompt 
        ? `Here is the audio file to analyze. Please pay special attention to this context/request: "${prompt}".\n${customInstructions || ""}`
        : `Please transcribe and analyze this audio file.\n${customInstructions || ""}`;

      const config: any = {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            transcript: {
              type: Type.STRING,
              description: "The full text transcription of the audio, broken into readable paragraphs. Use speaker labels like Speaker 1:, Speaker 2: if multiple speakers are detected."
            },
            summary: {
              type: Type.STRING,
              description: "A concise, executive summary of the entire audio conversation or content."
            },
            keyTakeaways: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "The most important bullet points, key takeaways, or learnings."
            },
            actionItems: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Tasks, action items, or follow-ups explicitly or implicitly stated in the audio."
            },
            chapters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING, description: "Segment or chapter title." },
                  time: { type: Type.STRING, description: "Timestamp representing the beginning of this segment (e.g., '00:00', '01:30')." },
                  summary: { type: Type.STRING, description: "Short summary of what is discussed in this segment." }
                },
                required: ["title", "time", "summary"]
              },
              description: "Sequential list of topics or chapters discussed in the audio with timestamps."
            },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "List of key terms, names, or concepts mentioned frequently."
            },
            speakerInfo: {
              type: Type.STRING,
              description: "Information about speakers (e.g., '2 speakers discussing technical specs, clear recording quality')."
            }
          },
          required: ["transcript", "summary", "keyTakeaways", "actionItems", "chapters", "keywords", "speakerInfo"]
        }
      };

      const parsedResult = await generateWithFallbackAndRetry(
        targetModel,
        [audioPart, { text: userPrompt }],
        config
      );

      res.json(parsedResult);

    } catch (error: any) {
      console.error("Error processing audio:", error);
      res.status(500).json({
        error: error.message || "An error occurred while transcribing the audio file."
      });
    }
  });

  // Serve static files in production / Vite middleware in development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
