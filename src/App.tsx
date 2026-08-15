import { useState, useEffect, useRef } from "react";
import { 
  AudioLines, FileAudio, Settings2, Sparkles, AlertCircle, HelpCircle, CheckCircle2, Cpu, ChevronDown, Zap
} from "lucide-react";
import { motion } from "motion/react";

import AudioUploader from "./components/AudioUploader";
import AudioRecorder from "./components/AudioRecorder";
import TranscriptViewer from "./components/TranscriptViewer";
import HistorySidebar from "./components/HistorySidebar";
import { TranscriptionResult } from "./types";

const AVAILABLE_MODELS = [
  {
    id: "gemini-3.7-flash",
    name: "Gemini 3.7 Flash",
    tag: "Latest",
    badge: "Fastest Engine",
    desc: "State-of-the-art speed with zero thinking delay for instant transcription."
  },
  {
    id: "gemini-3.6-flash",
    name: "Gemini 3.6 Flash",
    tag: "Flash 3.6",
    badge: "Next-Gen Flash",
    desc: "Fast multimodal audio understanding and high accuracy."
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    tag: "Flash 2.5",
    badge: "Ultra Fast",
    desc: "High throughput audio processing optimized for voice memos & quick notes."
  },
  {
    id: "gemini-3.5-pro",
    name: "Gemini 3.5 Pro",
    tag: "Pro 3.5",
    badge: "Deep Reasoning",
    desc: "Advanced multimodal reasoning for complex or multi-speaker audio."
  },
  {
    id: "gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    tag: "Pro 2.5",
    badge: "In-Depth",
    desc: "In-depth comprehension for long discussions & comprehensive summaries."
  }
];

const PRESET_PROMPTS = [
  { id: "general", label: "General Clean", icon: "✨", prompt: "Provide a clean, readable verbatim transcript and structured summary." },
  { id: "meeting", label: "Meeting Minutes", icon: "👥", prompt: "Structure the transcript with speaker highlights. Focus the summary heavily on key decisions, next steps, and specific action items." },
  { id: "lecture", label: "Lecture Notes", icon: "🎓", prompt: "Organize the summary by key concepts, definitions, and technical terms. Provide a detailed overview of complex ideas discussed." },
  { id: "interview", label: "Interview", icon: "🎙️", prompt: "Highlight questions and answers carefully. Summarize the key insights, sentiments, and primary conclusions of the interviewee." }
];

export default function App() {
  // Input states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMimeType, setRecordedMimeType] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"upload" | "record">("upload");
  
  // Model & Speed Options
  const [selectedModel, setSelectedModel] = useState<string>("gemini-3.7-flash");
  const [speedMode, setSpeedMode] = useState<"turbo" | "balanced">("turbo");
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("general");
  
  // Processing States & Live Timers
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastProcessingTime, setLastProcessingTime] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  // App Data & History
  const [transcriptionResult, setTranscriptionResult] = useState<TranscriptionResult | null>(null);
  const [history, setHistory] = useState<TranscriptionResult[]>([]);

  // Live Stopwatch Effect
  useEffect(() => {
    if (isProcessing) {
      setElapsedSeconds(0);
      const startTime = Date.now();
      timerRef.current = setInterval(() => {
        setElapsedSeconds(Math.floor((Date.now() - startTime) / 100) / 10);
      }, 100);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isProcessing]);

  // Load History from LocalStorage
  useEffect(() => {
    const saved = localStorage.getItem("audio_transcript_history");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setHistory(parsed);
        if (parsed.length > 0) {
          setTranscriptionResult(parsed[0]);
        }
      } catch (err) {
        console.error("Error loading history:", err);
      }
    }
  }, []);

  const saveHistory = (updatedHistory: TranscriptionResult[]) => {
    setHistory(updatedHistory);
    localStorage.setItem("audio_transcript_history", JSON.stringify(updatedHistory));
  };

  const handleFileSelected = (file: File) => {
    setSelectedFile(file);
    setRecordedBlob(null);
    setRecordedMimeType("");
    setError(null);
  };

  const handleAudioReady = (blob: Blob, mimeType: string) => {
    setRecordedBlob(blob);
    setRecordedMimeType(mimeType);
    setSelectedFile(null);
    setError(null);
  };

  const handleClearInputs = () => {
    setSelectedFile(null);
    setRecordedBlob(null);
    setRecordedMimeType("");
    setError(null);
  };

  const convertToBase64 = (fileOrBlob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(",")[1];
        resolve(base64);
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(fileOrBlob);
    });
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleSubmit = async () => {
    setError(null);
    setIsProcessing(true);
    const startTimestamp = Date.now();
    setProgressStep("Preparing audio...");

    try {
      let audioBlob: Blob | null = null;
      let mimeType = "";
      let fileName = "";
      let fileSizeString = "";

      if (selectedFile) {
        audioBlob = selectedFile;
        let fileType = selectedFile.type;
        if (!fileType) {
          const extension = selectedFile.name.split(".").pop()?.toLowerCase();
          if (extension === "m4a") {
            fileType = "audio/m4a";
          } else if (extension === "mp3") {
            fileType = "audio/mp3";
          } else if (extension === "wav") {
            fileType = "audio/wav";
          } else if (extension === "ogg") {
            fileType = "audio/ogg";
          } else if (extension === "webm") {
            fileType = "audio/webm";
          } else if (extension === "flac") {
            fileType = "audio/flac";
          } else if (extension === "aac") {
            fileType = "audio/aac";
          } else if (extension === "mp4") {
            fileType = "video/mp4";
          } else if (extension === "mov") {
            fileType = "video/quicktime";
          } else if (extension === "mkv") {
            fileType = "video/x-matroska";
          } else if (extension === "avi") {
            fileType = "video/x-msvideo";
          }
        }
        mimeType = fileType || "audio/mp3";
        fileName = selectedFile.name;
        fileSizeString = formatBytes(selectedFile.size);
      } else if (recordedBlob) {
        audioBlob = recordedBlob;
        mimeType = recordedMimeType || "audio/webm";
        fileName = `Voice Recording - ${new Date().toLocaleDateString()}`;
        fileSizeString = formatBytes(recordedBlob.size);
      }

      if (!audioBlob) {
        throw new Error("Please select an audio file or record some voice first.");
      }

      // Pre-validation: limit files to 200MB
      const MAX_FILE_SIZE_MB = 200;
      const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
      if (audioBlob.size > MAX_FILE_SIZE_BYTES) {
        throw new Error(
          `The audio file is too large (${formatBytes(audioBlob.size)}). The maximum supported file size is ${MAX_FILE_SIZE_MB}MB.`
        );
      }

      // Select preset instruction
      const activePreset = PRESET_PROMPTS.find(p => p.id === selectedPreset);
      const customInstructions = activePreset ? activePreset.prompt : "";

      let data: any;

      // FAST PATH: For files <= 12MB, upload directly in ONE single request without chunking overhead
      const DIRECT_UPLOAD_LIMIT_BYTES = 12 * 1024 * 1024;
      if (audioBlob.size <= DIRECT_UPLOAD_LIMIT_BYTES) {
        setProgressStep("Transcribing with Gemini...");
        const audioData = await convertToBase64(audioBlob);

        const response = await fetch("/api/process-audio", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioData,
            mimeType,
            model: selectedModel,
            speedMode,
            prompt: customPrompt,
            customInstructions
          })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || `Server responded with status ${response.status}`);
        }

        data = await response.json();
      } else {
        // PARALLEL CHUNKED PATH: For larger files (>12MB), upload 4MB chunks concurrently
        const CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4MB per chunk for faster throughput
        const totalChunks = Math.ceil(audioBlob.size / CHUNK_SIZE_BYTES);

        setProgressStep("Initializing upload session...");
        const initResponse = await fetch("/api/upload-chunk/init", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mimeType, totalChunks })
        });

        if (!initResponse.ok) {
          const errData = await initResponse.json().catch(() => ({}));
          throw new Error(errData.error || "Failed to initialize upload session.");
        }

        const { uploadId } = await initResponse.json();

        // Upload in parallel batches of 3 chunks
        const BATCH_CONCURRENCY = 3;
        for (let i = 0; i < totalChunks; i += BATCH_CONCURRENCY) {
          const batchIndices = Array.from(
            { length: Math.min(BATCH_CONCURRENCY, totalChunks - i) },
            (_, idx) => i + idx
          );

          setProgressStep(`Uploading chunks ${i + 1}-${Math.min(i + BATCH_CONCURRENCY, totalChunks)} of ${totalChunks}...`);

          await Promise.all(
            batchIndices.map(async (chunkIndex) => {
              const start = chunkIndex * CHUNK_SIZE_BYTES;
              const end = Math.min(audioBlob.size, start + CHUNK_SIZE_BYTES);
              const chunkBlob = audioBlob.slice(start, end);
              const chunkData = await convertToBase64(chunkBlob);

              const chunkResponse = await fetch("/api/upload-chunk", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  uploadId,
                  chunkIndex,
                  totalChunks,
                  chunkData
                })
              });

              if (!chunkResponse.ok) {
                const errData = await chunkResponse.json().catch(() => ({}));
                throw new Error(errData.error || `Failed to upload chunk ${chunkIndex + 1}`);
              }
            })
          );
        }

        setProgressStep("Transcribing audio with Gemini...");
        const response = await fetch("/api/process-audio-chunked", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uploadId,
            model: selectedModel,
            speedMode,
            prompt: customPrompt,
            customInstructions
          })
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || `Server responded with status ${response.status}`);
        }

        data = await response.json();
      }

      const totalTimeSec = ((Date.now() - startTimestamp) / 1000).toFixed(1);
      setLastProcessingTime(parseFloat(totalTimeSec));
      
      const newResult: TranscriptionResult = {
        ...data,
        id: crypto.randomUUID(),
        fileName,
        fileSize: fileSizeString,
        date: new Date().toLocaleString()
      };

      // Add to local history list
      const updatedHistory = [newResult, ...history];
      saveHistory(updatedHistory);
      setTranscriptionResult(newResult);

    } catch (err: any) {
      console.error(err);
      setError(err.message || "Something went wrong while processing your transcription request.");
    } finally {
      setIsProcessing(false);
      setProgressStep("");
    }
  };

  const handleDeleteItem = (id: string) => {
    const updated = history.filter(item => item.id !== id);
    saveHistory(updated);
    
    if (transcriptionResult?.id === id) {
      setTranscriptionResult(updated.length > 0 ? updated[0] : null);
    }
  };

  const handleClearHistory = () => {
    saveHistory([]);
    setTranscriptionResult(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-indigo-100 selection:text-indigo-900 font-sans">
      {/* Top Header Navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded bg-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow-xs">
              A
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-base text-slate-900 tracking-tight">AudioScribe</span>
                <span className="text-[10px] uppercase font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded tracking-widest flex items-center gap-0.5 whitespace-nowrap">
                  <Zap className="w-2.5 h-2.5 fill-amber-500 text-amber-500" /> Turbo Speed
                </span>
              </div>
              <p className="text-[11px] text-slate-500">Fast AI Audio & Video Transcription</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {lastProcessingTime !== null && (
              <span className="hidden sm:flex items-center space-x-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full whitespace-nowrap">
                <Zap className="w-3 h-3 text-emerald-600" />
                <span>Last run: {lastProcessingTime}s</span>
              </span>
            )}

            <div className="relative">
              <button
                onClick={() => setIsModelMenuOpen(!isModelMenuOpen)}
                id="btn-model-selector-header"
                className="flex items-center space-x-2 bg-slate-100 hover:bg-slate-200/80 px-3 py-1.5 rounded-full border border-slate-200 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wider font-mono">
                  {AVAILABLE_MODELS.find(m => m.id === selectedModel)?.name || selectedModel} Active
                </span>
                <ChevronDown className={`w-3 h-3 text-slate-500 transition-transform ${isModelMenuOpen ? "rotate-180" : ""}`} />
              </button>

              {isModelMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white rounded-lg shadow-xl border border-slate-200 py-2 z-30">
                  <div className="px-3 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select Gemini Model</p>
                    <Cpu className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                  {AVAILABLE_MODELS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => { setSelectedModel(m.id); setIsModelMenuOpen(false); }}
                      id={`model-option-header-${m.id}`}
                      className={`w-full px-3 py-2 text-left flex items-start space-x-2.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                        selectedModel === m.id ? "bg-indigo-50/60" : ""
                      }`}
                    >
                      <Cpu className={`w-4 h-4 mt-0.5 shrink-0 ${selectedModel === m.id ? "text-indigo-600" : "text-slate-400"}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-bold ${selectedModel === m.id ? "text-indigo-900" : "text-slate-800"}`}>
                            {m.name}
                          </span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                            selectedModel === m.id ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                          }`}>
                            {m.badge}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{m.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Column: Input & Options (5 cols) */}
          <div className="lg:col-span-5 space-y-5">
            {/* Input Method Box */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2 text-slate-800">
                  <AudioLines className="w-4 h-4 text-indigo-600" />
                  <h2 className="font-bold text-xs uppercase tracking-widest text-slate-400">Audio Source</h2>
                </div>
                
                {/* Tabs */}
                <div className="flex bg-slate-100 p-0.5 rounded border border-slate-200">
                  <button
                    onClick={() => { setActiveTab("upload"); handleClearInputs(); }}
                    id="btn-tab-upload"
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                      activeTab === "upload" 
                        ? "bg-white text-slate-900 shadow-xs" 
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    Upload File
                  </button>
                  <button
                    onClick={() => { setActiveTab("record"); handleClearInputs(); }}
                    id="btn-tab-record"
                    className={`px-2.5 py-1 rounded text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                      activeTab === "record" 
                        ? "bg-white text-slate-900 shadow-xs" 
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    Record Mic
                  </button>
                </div>
              </div>

              {activeTab === "upload" ? (
                <AudioUploader 
                  onFileSelected={handleFileSelected} 
                  selectedFile={selectedFile}
                  onClear={handleClearInputs}
                />
              ) : (
                <AudioRecorder 
                  onAudioReady={handleAudioReady} 
                  isProcessing={isProcessing}
                />
              )}

              {/* Show short status label if recorded but not submitted */}
              {recordedBlob && !selectedFile && (
                <div className="mt-4 flex items-center justify-between bg-indigo-50/50 border border-indigo-100 rounded p-3">
                  <div className="flex items-center space-x-2">
                    <FileAudio className="w-4 h-4 text-indigo-500" />
                    <span className="text-xs font-semibold text-indigo-900">Live Recording Loaded</span>
                  </div>
                  <button
                    onClick={handleClearInputs}
                    id="btn-clear-recording-state"
                    className="text-[10px] text-slate-400 hover:text-red-500 font-bold uppercase cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Tuning Settings */}
            <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
              <div className="flex items-center space-x-2 mb-4 text-slate-800">
                <Settings2 className="w-4 h-4 text-indigo-500" />
                <h3 className="font-bold text-xs uppercase tracking-widest text-slate-400">Transcription Settings</h3>
              </div>

              {/* Speed Mode Selector */}
              <div className="mb-4 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-widest flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-500 fill-amber-500" /> Speed Profile
                  </label>
                  <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                    {speedMode === "turbo" ? "⚡ Fastest (<5s)" : "🎯 Full Analysis"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSpeedMode("turbo")}
                    id="btn-speed-turbo"
                    className={`py-2 px-2.5 rounded-md text-left transition-all border cursor-pointer ${
                      speedMode === "turbo"
                        ? "bg-amber-50 border-amber-400 text-amber-950 ring-1 ring-amber-400/30"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 font-bold text-xs">
                      <span>⚡ Turbo Speed</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">Zero thinking lag, instant output</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpeedMode("balanced")}
                    id="btn-speed-balanced"
                    className={`py-2 px-2.5 rounded-md text-left transition-all border cursor-pointer ${
                      speedMode === "balanced"
                        ? "bg-indigo-50 border-indigo-400 text-indigo-950 ring-1 ring-indigo-400/30"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center space-x-1.5 font-bold text-xs">
                      <span>🎯 Detailed</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">Chapters, diarization & takeaways</p>
                  </button>
                </div>
              </div>

              {/* Gemini Model Selector */}
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    Gemini AI Engine
                  </label>
                  <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider font-mono bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                    {AVAILABLE_MODELS.find(m => m.id === selectedModel)?.badge}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {AVAILABLE_MODELS.map((model) => {
                    const isSelected = selectedModel === model.id;
                    return (
                      <button
                        key={model.id}
                        onClick={() => setSelectedModel(model.id)}
                        id={`btn-select-model-${model.id}`}
                        type="button"
                        className={`p-2.5 border rounded-lg text-left transition-all cursor-pointer ${
                          isSelected
                            ? "border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-500/20 shadow-2xs"
                            : "border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-xs font-bold ${isSelected ? "text-indigo-950" : "text-slate-800"}`}>
                            {model.name}
                          </span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                            isSelected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
                          }`}>
                            {model.tag}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 leading-snug line-clamp-2">
                          {model.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Model Presets */}
              <div className="mb-4">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
                  Analysis Template Preset
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PRESET_PROMPTS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => setSelectedPreset(preset.id)}
                      id={`preset-prompt-${preset.id}`}
                      className={`p-2.5 border rounded flex flex-col items-start text-left transition-all cursor-pointer ${
                        selectedPreset === preset.id
                          ? "border-indigo-500 bg-indigo-50/50"
                          : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/50"
                      }`}
                    >
                      <span className="text-sm mb-1">{preset.icon}</span>
                      <span className="text-xs font-bold text-slate-800">{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Guidance Prompt */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                  Focus Instructions (Optional)
                </label>
                <textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g., 'Transcribe in French', 'List speaker 1 as Dr. Sarah', 'Ignore intro music'..."
                  className="w-full h-16 p-2.5 border border-slate-200 rounded text-xs bg-slate-50/50 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 resize-none text-slate-800"
                />
              </div>

              {/* Submit Button */}
              <button
                onClick={handleSubmit}
                id="btn-submit-transcribe"
                disabled={isProcessing || (!selectedFile && !recordedBlob)}
                className="w-full mt-4 flex items-center justify-center space-x-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 px-4 rounded text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs whitespace-nowrap"
              >
                {isProcessing ? (
                  <div className="flex items-center space-x-2">
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>{progressStep}</span>
                    <span className="font-mono text-[11px] bg-indigo-800/60 px-1.5 py-0.5 rounded">
                      {elapsedSeconds.toFixed(1)}s
                    </span>
                  </div>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Transcribe & Analyze</span>
                  </>
                )}
              </button>

              {error && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 flex items-start space-x-2 bg-red-50 border border-red-100 p-3 rounded text-red-600 text-xs"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">Error occurred</p>
                    <p className="text-[11px] mt-0.5">{error}</p>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Quick Helper Tips */}
            <div className="bg-slate-50 border border-slate-200 rounded p-4 text-[11px] text-slate-600 space-y-2">
              <div className="flex items-center space-x-1.5 font-bold text-slate-700">
                <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
                <span>Speed Optimization Tips</span>
              </div>
              <ul className="space-y-1 text-slate-500 list-disc list-inside">
                <li>Files under 12MB upload instantly in a single rapid request.</li>
                <li><strong>Turbo Speed</strong> removes internal chain-of-thought delay for near-instant results.</li>
                <li>Live voice recordings use compressed 64kbps Opus audio for minimal latency.</li>
              </ul>
            </div>
          </div>

          {/* Right Column: Active Results & History (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {isProcessing ? (
              <div className="bg-white border border-slate-200 rounded-lg p-12 shadow-xs text-center flex flex-col items-center justify-center min-h-[450px]">
                <div className="relative mb-4">
                  <div className="w-12 h-12 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
                  <Sparkles className="w-5 h-5 text-indigo-500 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
                </div>
                <h3 className="text-sm font-bold text-slate-800 mb-1.5">Processing Audio with Gemini</h3>
                <p className="text-xs text-slate-500 max-w-sm mb-4 leading-relaxed">
                  Generating word-for-word transcript, key takeaways, and breakdown in real-time.
                </p>
                <div className="flex items-center space-x-2 px-3.5 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded font-mono text-[11px] font-bold tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
                  <span>{progressStep}</span>
                  <span className="text-indigo-900 bg-indigo-200/60 px-1.5 py-0.5 rounded ml-1">
                    {elapsedSeconds.toFixed(1)}s
                  </span>
                </div>
              </div>
            ) : transcriptionResult ? (
              <TranscriptViewer 
                result={transcriptionResult}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center flex flex-col items-center justify-center min-h-[420px] shadow-xs">
                <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-full flex items-center justify-center mb-4">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-bold text-slate-800 mb-1">No Transcript Loaded</h3>
                <p className="text-xs text-slate-500 max-w-sm mb-6">
                  Select an audio or video file from your computer or record live speech to generate high-speed transcripts, chapters, and takeaways.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <span className="px-2 py-1 bg-slate-100 rounded">⚡ Turbo Mode</span>
                  <span>&bull;</span>
                  <span className="px-2 py-1 bg-slate-100 rounded">👥 Diarization</span>
                  <span>&bull;</span>
                  <span className="px-2 py-1 bg-slate-100 rounded">📝 Action Items</span>
                </div>
              </div>
            )}

            {/* History Sidebar / Section */}
            <HistorySidebar 
              history={history}
              selectedId={transcriptionResult?.id || null}
              onSelect={(item) => setTranscriptionResult(item)}
              onDelete={handleDeleteItem}
              onClearAll={handleClearHistory}
            />
          </div>

        </div>
      </main>
    </div>
  );
}
