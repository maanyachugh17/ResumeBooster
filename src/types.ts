export type SupportedExtension = ".pdf" | ".docx" | ".txt";

export interface ResumeSignals {
  wordCount: number;
  bulletCount: number;
  quantifiedBulletRatio: number;
  actionVerbRatio: number;
  detectedSections: string[];
}

export interface ProcessedResume {
  id: string;
  sourceName: string;
  sourceExtension: SupportedExtension;
  text: string;
  searchText: string;
  signals: ResumeSignals;
  processedAt: string;
}

export interface CorpusManifest {
  schemaVersion: 1;
  generatedAt: string;
  archiveName: string;
  totalEntries: number;
  processed: number;
  skipped: number;
  failed: number;
  failures: Array<{ sourceName: string; reason: string }>;
}

export interface SearchResult {
  score: number;
  resume: ProcessedResume;
  matchedTerms: string[];
}
