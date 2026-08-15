import { useState } from "react";
import { History, Search, Trash2, Calendar, FileAudio, ChevronRight } from "lucide-react";
import { TranscriptionResult } from "../types";
import { motion, AnimatePresence } from "motion/react";

interface HistorySidebarProps {
  history: TranscriptionResult[];
  selectedId: string | null;
  onSelect: (item: TranscriptionResult) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export default function HistorySidebar({ 
  history, 
  selectedId, 
  onSelect, 
  onDelete, 
  onClearAll 
}: HistorySidebarProps) {
  const [searchTerm, setSearchTerm] = useState("");

  const filteredHistory = history.filter((item) =>
    item.fileName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <History className="w-3.5 h-3.5" />
          </div>
          <span className="font-bold text-xs uppercase tracking-widest text-slate-400">Saved Files</span>
        </div>
        {history.length > 0 && (
          <button
            onClick={() => {
              if (confirm("Are you sure you want to clear your entire history?")) {
                onClearAll();
              }
            }}
            id="btn-clear-history"
            className="text-[9px] font-bold text-red-500 hover:text-red-600 px-1.5 py-0.5 rounded hover:bg-red-50 transition-colors uppercase tracking-wider cursor-pointer"
          >
            Clear All
          </button>
        )}
      </div>

      {/* Search Input */}
      <div className="relative mb-3">
        <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search saved..."
          className="w-full pl-8 pr-2.5 py-1 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
        />
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto space-y-1.5 max-h-[350px] pr-1">
        <AnimatePresence initial={false}>
          {filteredHistory.length > 0 ? (
            filteredHistory.map((item) => {
              const isActive = item.id === selectedId;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className={`group relative rounded p-2.5 border transition-all flex items-start justify-between cursor-pointer ${
                    isActive
                      ? "bg-indigo-50 border-indigo-200 shadow-xs"
                      : "bg-white border-slate-100 hover:border-slate-200 hover:bg-slate-50/50"
                  }`}
                  onClick={() => onSelect(item)}
                >
                  <div className="flex items-start space-x-2.5 min-w-0 pr-6">
                    <div className={`w-7 h-7 rounded flex items-center justify-center shrink-0 ${
                      isActive ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors"
                    }`}>
                      <FileAudio className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className={`text-xs font-semibold truncate ${isActive ? "text-indigo-900" : "text-slate-700"}`}>
                        {item.fileName}
                      </h4>
                      <div className="flex items-center space-x-1 mt-0.5 text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                        <Calendar className="w-2.5 h-2.5" />
                        <span>{item.date.split(",")[0]}</span>
                        <span>&bull;</span>
                        <span>{item.fileSize}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm(`Remove "${item.fileName}" from history?`)) {
                        onDelete(item.id);
                      }
                    }}
                    id={`btn-delete-item-${item.id}`}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-1 opacity-0 group-hover:opacity-100 hover:text-red-500 hover:bg-red-50 rounded text-slate-400 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  
                  <ChevronRight className="w-3 h-3 text-slate-300 absolute right-1.5 top-1/2 -translate-y-1/2 group-hover:opacity-0 transition-opacity" />
                </motion.div>
              );
            })
          ) : (
            <div className="text-center py-8 text-slate-400">
              <History className="w-6 h-6 mx-auto mb-1.5 opacity-30" />
              <p className="text-xs font-semibold">No saved transcripts</p>
              <p className="text-[10px] text-slate-400 mt-0.5">Upload audio to start</p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
