import { useState, useRef, useEffect } from "react";
import { Mic, Square, Volume2, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface AudioRecorderProps {
  onAudioReady: (blob: Blob, mimeType: string) => void;
  isProcessing: boolean;
}

export default function AudioRecorder({ onAudioReady, isProcessing }: AudioRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      stopRecordingResources();
    };
  }, []);

  const stopRecordingResources = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
    }
  };

  const startRecording = async () => {
    setError(null);
    audioChunksRef.current = [];
    setRecordingTime(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        }
      });
      
      // Determine the best MIME type supported by the browser
      let mimeType = "audio/webm;codecs=opus";
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "audio/webm";
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "audio/ogg";
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "audio/mp4";
      }
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = ""; // Fallback to browser default
      }

      const options: MediaRecorderOptions = {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 64000 // High speech quality with small file size for superfast upload
      };

      let mediaRecorder: MediaRecorder;
      try {
        mediaRecorder = new MediaRecorder(stream, options);
      } catch {
        mediaRecorder = new MediaRecorder(stream);
      }
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const finalMime = mediaRecorder.mimeType || "audio/webm";
        const audioBlob = new Blob(audioChunksRef.current, { type: finalMime });
        onAudioReady(audioBlob, finalMime);
        
        // Stop all tracks in the stream
        stream.getTracks().forEach((track) => track.stop());
      };

      // Start visualizing
      setupVisualizer(stream);

      // Start recording and timer
      mediaRecorder.start(250); // Slice every 250ms
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);

    } catch (err: any) {
      console.error("Microphone access error:", err);
      setError("Could not access your microphone. Please allow permissions.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      stopRecordingResources();
    }
  };

  const setupVisualizer = (stream: MediaStream) => {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const audioContext = new AudioContextClass();
    const analyser = audioContext.createAnalyser();
    const source = audioContext.createMediaStreamSource(stream);
    
    source.connect(analyser);
    analyser.fftSize = 256;
    
    audioContextRef.current = audioContext;
    analyserRef.current = analyser;

    drawVisuals();
  };

  const drawVisuals = () => {
    if (!canvasRef.current || !analyserRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      if (!isRecording) return;
      animationFrameRef.current = requestAnimationFrame(draw);
      
      analyser.getByteFrequencyData(dataArray);
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const barWidth = (canvas.width / bufferLength) * 1.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = dataArray[i] / 1.5;
        
        // Gradient color for visualizer bars
        const grad = ctx.createLinearGradient(0, canvas.height, 0, 0);
        grad.addColorStop(0, "rgba(99, 102, 241, 0.4)"); // Indigo
        grad.addColorStop(1, "rgba(79, 70, 229, 1)");   // Indigo darker
        
        ctx.fillStyle = grad;
        // Rounded bar drawing
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, canvas.height - barHeight, barWidth - 2, barHeight, 4);
        } else {
          ctx.rect(x, canvas.height - barHeight, barWidth - 2, barHeight);
        }
        ctx.fill();
        
        x += barWidth;
      }
    };

    draw();
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = (seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <div className="flex flex-col items-center bg-slate-50 border border-slate-200 rounded p-5 shadow-xs relative overflow-hidden">
      <div className="absolute top-2.5 right-2.5 flex items-center space-x-1 px-1.5 py-0.5 bg-indigo-50 text-indigo-700 text-[9px] font-bold rounded uppercase tracking-widest">
        <Volume2 className="w-3 h-3 animate-pulse mr-0.5" />
        <span>Live</span>
      </div>

      <div className="text-center mb-4">
        <h3 className="text-xs font-bold text-slate-700 mb-0.5">Record Voice Live</h3>
        <p className="text-[10px] text-slate-400 max-w-xs">
          Record meetings, notes, or lectures to analyze.
        </p>
      </div>

      {isRecording ? (
        <div className="w-full flex flex-col items-center">
          {/* Visual Waveform Canvas */}
          <div className="w-full h-12 bg-white border border-slate-200 rounded mb-3 overflow-hidden shadow-inner flex items-center justify-center">
            <canvas 
              ref={canvasRef} 
              width={320} 
              height={48} 
              className="w-full h-full block" 
            />
          </div>

          <div className="flex items-center space-x-4 mb-3">
            <div className="flex items-center space-x-1.5 bg-red-50 px-2.5 py-1 rounded border border-red-100">
              <span className="w-2 h-2 bg-red-600 rounded-full animate-ping" />
              <span className="text-xs font-mono font-bold text-red-600">
                {formatTime(recordingTime)}
              </span>
            </div>
          </div>

          <button
            onClick={stopRecording}
            id="btn-stop-recording"
            disabled={isProcessing}
            className="flex items-center justify-center space-x-1.5 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2 rounded text-xs uppercase tracking-wider shadow-xs transition-all disabled:opacity-50 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-white" />
            <span>Stop Recording</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center w-full">
          <button
            onClick={startRecording}
            id="btn-start-recording"
            disabled={isProcessing}
            className="flex items-center justify-center w-12 h-12 bg-indigo-600 hover:bg-indigo-700 text-white rounded shadow-xs hover:scale-105 transition-all disabled:opacity-50 cursor-pointer relative group"
          >
            <Mic className="w-5 h-5" />
            <span className="absolute -bottom-0.5 w-2 h-2 bg-emerald-500 rounded-full border border-white scale-0 group-hover:scale-100 transition-transform" />
          </button>
          
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2.5 animate-pulse">
            Click to start recording
          </span>
        </div>
      )}

      {error && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 flex items-start space-x-2 text-red-600 bg-red-50 p-3 rounded-xl border border-red-100 text-xs w-full"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </motion.div>
      )}
    </div>
  );
}
