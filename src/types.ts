export interface Chapter {
  title: string;
  time: string;
  summary: string;
}

export interface TranscriptionResult {
  id: string;
  fileName: string;
  fileSize: string;
  duration?: string;
  date: string;
  transcript: string;
  summary: string;
  keyTakeaways: string[];
  actionItems: string[];
  chapters: Chapter[];
  keywords: string[];
  speakerInfo: string;
}
