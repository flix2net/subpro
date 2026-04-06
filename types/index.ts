// Core types for SubPro

export interface SubtitleEntry {
  index: number;
  startTime: number; // in milliseconds
  endTime: number; // in milliseconds
  text: string;
  originalText?: string; // for bilingual display
}

export interface SubtitleFile {
  entries: SubtitleEntry[];
  format: SubtitleFormat;
  name: string;
}

export type SubtitleFormat = "srt" | "ass" | "vtt" | "lrc";

export interface TranslationResult {
  entries: SubtitleEntry[];
  sourceLanguage: string;
  targetLanguage: string;
  service: string;
  timestamp: number;
}

export interface TranslationCacheEntry {
  key: string;
  sourceText: string;
  targetText: string;
  sourceLang: string;
  targetLang: string;
  service: string;
  timestamp: number;
}

export interface TranslationMemoryEntry {
  sourceText: string;
  targetText: string;
  sourceLang: string;
  targetLang: string;
  usageCount: number;
  lastUsed: number;
}

export interface GlossaryEntry {
  source: string;
  target: string;
  sourceLang: string;
  targetLang: string;
  caseSensitive: boolean;
}

export interface ApiConfig {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  systemPrompt: string;
}

export interface TranslationSettings {
  apiConfig: ApiConfig;
  batchSize: number;
  contextWindow: number;
  enableCache: boolean;
  cacheTTL: number; // in milliseconds
  retryCount: number;
  retryDelay: number;
  enableThinking: boolean;
  useGlossary: boolean;
  useTranslationMemory: boolean;
}

export interface QualityCheckResult {
  warnings: QualityWarning[];
  errors: QualityError[];
  score: number; // 0-100
}

export interface QualityWarning {
  type: string;
  message: string;
  entryIndex: number;
  severity: "low" | "medium" | "high";
}

export interface QualityError {
  type: string;
  message: string;
  entryIndex: number;
}

export type LanguageCode = string;

export interface Language {
  code: LanguageCode;
  name: string;
  nativeName: string;
  direction?: "ltr" | "rtl";
}

export interface TranslationProgress {
  current: number;
  total: number;
  status: "idle" | "translating" | "completed" | "error" | "cancelled";
  error?: string;
}

export interface VideoSyncConfig {
  offsetMs: number;
  videoUrl?: string;
}
