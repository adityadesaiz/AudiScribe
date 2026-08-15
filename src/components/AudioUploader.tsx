import React, { useState, useRef } from "react";
import { Upload, FileAudio, X } from "lucide-react";
import { motion } from "motion/react";

interface AudioUploaderProps {
  onFileSelected: (file: File) => void;
  selectedFile: File | null;
  onClear: () => void;
}

export default function AudioUploader({ onFileSelected, selectedFile, onClear }: AudioUploaderProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith("audio/") || file.type.startsWith("video/") || getAudioExtension(file.name)) {
        onFileSelected(file);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileSelected(e.target.files[0]);
    }
  };

  const getAudioExtension = (filename: string) => {
    const ext = filename.split(".").pop()?.toLowerCase();
    return ["mp3", "wav", "m4a", "ogg", "webm", "flac", "aac", "opus", "mp4", "mov", "mkv", "avi"].includes(ext || "");
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const triggerInput = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/*,.m4a,.mp3,.wav,.webm,.flac,.aac,.ogg,.opus,.mp4,.mov,.mkv,.avi"
        onChange={handleFileChange}
        className="hidden"
      />

      {selectedFile ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-indigo-50/50 border border-indigo-200 rounded p-4 flex items-center justify-between shadow-xs"
        >
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 bg-indigo-600 rounded flex items-center justify-center text-white shrink-0 shadow-xs">
              <FileAudio className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className={`text-xs font-bold truncate ${selectedFile.size > 200 * 1024 * 1024 ? "text-rose-700" : "text-slate-800"}`} title={selectedFile.name}>
                {selectedFile.name}
              </h4>
              <p className={`text-[10px] font-semibold uppercase tracking-wider ${selectedFile.size > 200 * 1024 * 1024 ? "text-rose-500" : "text-indigo-600"}`}>
                {formatBytes(selectedFile.size)} &bull; {selectedFile.type || "Media Format"}
              </p>
              {selectedFile.size > 200 * 1024 * 1024 && (
                <p className="text-[9px] text-rose-600 font-bold uppercase tracking-wider mt-1">
                  ⚠️ Exceeds 200MB Limit
                </p>
              )}
            </div>
          </div>

          <button
            onClick={onClear}
            id="btn-clear-uploaded-file"
            className="p-1.5 bg-white hover:bg-red-50 text-slate-400 hover:text-red-500 rounded border border-slate-200 shadow-xs transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      ) : (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={triggerInput}
          id="uploader-container"
          className={`border border-dashed rounded p-6 text-center cursor-pointer transition-all ${
            isDragActive
              ? "border-indigo-500 bg-indigo-50/40 scale-[0.99] shadow-inner"
              : "border-slate-200 hover:border-indigo-400 hover:bg-slate-50/50"
          }`}
        >
          <div className="flex flex-col items-center justify-center">
            <div className="w-9 h-9 rounded bg-slate-100 flex items-center justify-center mb-2.5 text-slate-400 group-hover:scale-110 transition-transform">
              <Upload className="w-4 h-4" />
            </div>
            
            <h3 className="text-xs font-bold text-slate-700 mb-0.5">
              Drag & drop audio or video file here
            </h3>
            <p className="text-[10px] text-slate-400 mb-2.5">
              or click to browse your files (up to 200MB)
            </p>
            
            <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-500 text-[9px] font-bold rounded uppercase tracking-widest">
              MP3, WAV, M4A, WEBM, MP4, MOV, FLAC
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
