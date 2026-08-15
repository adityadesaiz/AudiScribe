import { useState } from "react";
import { 
  FileText, BookOpen, Clock, CheckSquare, Copy, Check, Download, Search, Sparkles, Tag, Info, List
} from "lucide-react";
import { TranscriptionResult } from "../types";
import { motion } from "motion/react";

interface TranscriptViewerProps {
  result: TranscriptionResult;
}

type TabType = "transcript" | "summary" | "chapters" | "actions";

export default function TranscriptViewer({ result }: TranscriptViewerProps) {
  const [activeTab, setActiveTab] = useState<TabType>("transcript");
  const [copied, setCopied] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [completedActions, setCompletedActions] = useState<Record<number, boolean>>({});

  const handleCopy = () => {
    navigator.clipboard.writeText(result.transcript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleAction = (index: number) => {
    setCompletedActions(prev => ({
      ...prev,
      [index]: !prev[index]
    }));
  };

  const handleExport = (format: "txt" | "md" | "json") => {
    let content = "";
    let mimeType = "text/plain";
    let extension = "txt";

    if (format === "txt") {
      content = `FILE: ${result.fileName}\nDATE: ${result.date}\n\nSUMMARY:\n${result.summary}\n\nKEY TAKEAWAYS:\n${result.keyTakeaways.map(t => `- ${t}`).join("\n")}\n\nTRANSCRIPT:\n${result.transcript}`;
    } else if (format === "md") {
      content = `# Transcription and Summary: ${result.fileName}\n\n*Generated on ${result.date}*\n\n## Overview Summary\n${result.summary}\n\n## Key Takeaways\n${result.keyTakeaways.map(t => `* ${t}`).join("\n")}\n\n## Action Items\n${result.actionItems.map(a => `* [ ] ${a}`).join("\n")}\n\n## Chapter Breakdown\n${result.chapters.map(c => `### ${c.time} - ${c.title}\n${c.summary}`).join("\n\n")}\n\n## Full Transcript\n${result.transcript}`;
      mimeType = "text/markdown";
      extension = "md";
    } else if (format === "json") {
      content = JSON.stringify(result, null, 2);
      mimeType = "application/json";
      extension = "json";
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result.fileName.replace(/\.[^/.]+$/, "")}_transcript.${extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Helper function to highlight text matching search term
  const highlightText = (text: string, search: string) => {
    if (!search.trim()) return <p className="whitespace-pre-line text-gray-700 leading-relaxed text-sm">{text}</p>;
    
    const regex = new RegExp(`(${escapeRegExp(search)})`, "gi");
    const parts = text.split(regex);
    
    return (
      <p className="whitespace-pre-line text-gray-700 leading-relaxed text-sm">
        {parts.map((part, i) => 
          regex.test(part) ? (
            <mark key={i} className="bg-yellow-200 text-yellow-900 rounded-xs px-0.5 font-medium">
              {part}
            </mark>
          ) : (
            part
          )
        )}
      </p>
    );
  };

  const escapeRegExp = (string: string) => {
    return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden flex flex-col h-full min-h-[500px]">
      {/* Header Info Banner */}
      <div className="p-5 border-b border-slate-200 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center space-x-1.5 text-[10px] font-bold text-indigo-600 uppercase tracking-widest mb-1">
            <Sparkles className="w-3 h-3" />
            <span>Analysis Complete</span>
          </div>
          <h2 className="text-base font-bold text-slate-800 truncate" title={result.fileName}>
            {result.fileName}
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-slate-500 font-semibold uppercase tracking-wider">
            <span>{result.date}</span>
            <span>&bull;</span>
            <span>Size: {result.fileSize}</span>
            <span>&bull;</span>
            <span className="text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded flex items-center">
              <Info className="w-3 h-3 mr-1" />
              {result.speakerInfo}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={handleCopy}
            id="btn-copy-transcript"
            className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-white border border-slate-200 text-slate-600 hover:text-slate-800 text-xs font-semibold rounded hover:bg-slate-50 transition-colors shadow-xs cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-green-500" />
                <span className="text-green-600">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Text</span>
              </>
            )}
          </button>

          {/* Export Dropdown options */}
          <div className="relative group">
            <button
              id="btn-export-options"
              className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <div className="absolute right-0 mt-1 w-36 bg-white border border-slate-200 rounded shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10 p-1">
              <button
                onClick={() => handleExport("txt")}
                id="btn-export-txt"
                className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded transition-colors cursor-pointer"
              >
                Plain Text (.txt)
              </button>
              <button
                onClick={() => handleExport("md")}
                id="btn-export-md"
                className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded transition-colors cursor-pointer"
              >
                Markdown (.md)
              </button>
              <button
                onClick={() => handleExport("json")}
                id="btn-export-json"
                className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded transition-colors cursor-pointer"
              >
                Raw Data (.json)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 px-4 bg-white">
        <button
          onClick={() => setActiveTab("transcript")}
          id="tab-transcript"
          className={`flex items-center space-x-1.5 px-3 py-3 text-xs font-bold border-b-2 transition-all relative cursor-pointer uppercase tracking-wider ${
            activeTab === "transcript"
              ? "border-indigo-600 text-indigo-600 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Transcript</span>
        </button>

        <button
          onClick={() => setActiveTab("summary")}
          id="tab-summary"
          className={`flex items-center space-x-1.5 px-3 py-3 text-xs font-bold border-b-2 transition-all relative cursor-pointer uppercase tracking-wider ${
            activeTab === "summary"
              ? "border-indigo-600 text-indigo-600 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Summary & Insights</span>
        </button>

        <button
          onClick={() => setActiveTab("chapters")}
          id="tab-chapters"
          className={`flex items-center space-x-1.5 px-3 py-3 text-xs font-bold border-b-2 transition-all relative cursor-pointer uppercase tracking-wider ${
            activeTab === "chapters"
              ? "border-indigo-600 text-indigo-600 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Chapters</span>
        </button>

        <button
          onClick={() => setActiveTab("actions")}
          id="tab-actions"
          className={`flex items-center space-x-1.5 px-3 py-3 text-xs font-bold border-b-2 transition-all relative cursor-pointer uppercase tracking-wider ${
            activeTab === "actions"
              ? "border-indigo-600 text-indigo-600 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          <CheckSquare className="w-3.5 h-3.5" />
          <span>Action Items</span>
          {result.actionItems.length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 text-[9px] font-bold bg-indigo-100 text-indigo-700 rounded">
              {result.actionItems.length}
            </span>
          )}
        </button>
      </div>

      {/* Tab Panels */}
      <div className="flex-1 p-5 overflow-y-auto max-h-[500px]">
        {/* TAB 1: TRANSCRIPT */}
        {activeTab === "transcript" && (
          <div className="space-y-3">
            {/* Search filter inside transcript */}
            <div className="relative mb-3">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search inside transcript..."
                className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded text-xs focus:outline-hidden focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
              />
            </div>

            <div className="bg-slate-50/50 border border-slate-100 rounded p-4 text-slate-700 leading-relaxed text-xs">
              {highlightText(result.transcript, searchTerm)}
            </div>
          </div>
        )}

        {/* TAB 2: SUMMARY & INSIGHTS */}
        {activeTab === "summary" && (
          <div className="space-y-5">
            <div className="bg-indigo-50/30 border border-indigo-100/30 rounded p-4">
              <h3 className="text-xs font-bold text-slate-800 mb-2 flex items-center uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500 mr-1.5" />
                Executive Summary
              </h3>
              <p className="text-slate-700 text-xs leading-relaxed whitespace-pre-line">
                {result.summary}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-bold text-slate-800 mb-2.5 flex items-center uppercase tracking-wider">
                <List className="w-3.5 h-3.5 text-slate-500 mr-1.5" />
                Key Takeaways
              </h3>
              <ul className="space-y-2">
                {result.keyTakeaways.map((takeaway, i) => (
                  <motion.li 
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    key={i} 
                    className="flex items-start text-xs text-slate-600"
                  >
                    <span className="text-indigo-500 font-bold mr-2">&bull;</span>
                    <span className="leading-relaxed">{takeaway}</span>
                  </motion.li>
                ))}
              </ul>
            </div>

            {/* Keyword tags */}
            {result.keywords.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-slate-800 mb-2.5 flex items-center uppercase tracking-wider">
                  <Tag className="w-3.5 h-3.5 text-slate-400 mr-1.5" />
                  Key Topics & Keywords
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {result.keywords.map((word, i) => (
                    <span 
                      key={i} 
                      className="px-2 py-0.5 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded text-[10px] font-bold cursor-default transition-colors uppercase tracking-wider"
                    >
                      #{word}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CHAPTER BREAKDOWN */}
        {activeTab === "chapters" && (
          <div className="space-y-3">
            {result.chapters.length > 0 ? (
              result.chapters.map((chapter, i) => (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  key={i}
                  className="p-3 border border-slate-100 hover:border-indigo-100 rounded hover:bg-indigo-50/5 transition-all flex items-start space-x-3 group"
                >
                  <span className="shrink-0 px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[10px] font-mono font-bold">
                    {chapter.time}
                  </span>
                  <div>
                    <h4 className="text-xs font-bold text-slate-800 mb-0.5 group-hover:text-indigo-600 transition-colors">
                      {chapter.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {chapter.summary}
                    </p>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="text-center py-6 text-slate-400 text-xs font-semibold">
                No chapters generated for this audio length.
              </div>
            )}
          </div>
        )}

        {/* TAB 4: ACTION ITEMS */}
        {activeTab === "actions" && (
          <div className="space-y-2">
            {result.actionItems.length > 0 ? (
              result.actionItems.map((action, i) => (
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  key={i}
                  onClick={() => toggleAction(i)}
                  className={`p-2.5 border rounded flex items-start space-x-2.5 cursor-pointer select-none transition-all ${
                    completedActions[i]
                      ? "bg-slate-50/50 border-slate-200 opacity-60 text-slate-400 line-through"
                      : "bg-white border-slate-100 hover:border-indigo-100 hover:shadow-xs text-slate-700"
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {completedActions[i] ? (
                      <div className="w-3.5 h-3.5 bg-indigo-600 rounded-sm flex items-center justify-center text-white">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    ) : (
                      <div className="w-3.5 h-3.5 border border-slate-300 hover:border-indigo-500 rounded-sm bg-white" />
                    )}
                  </div>
                  <span className="text-xs font-medium leading-relaxed text-slate-700">{action}</span>
                </motion.div>
              ))
            ) : (
              <div className="text-center py-6 text-slate-400 text-xs font-semibold">
                No action items detected in this discussion.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
