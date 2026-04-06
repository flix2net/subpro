"use client";

import { useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseSubtitleFile, exportSubtitleFile } from "@/lib/subtitle-parser";
import { translateSubtitle, testApiConnection } from "@/lib/translation-engine";
import { formatTime, readFileAsText } from "@/lib/utils";
import type { SubtitleFile, ApiConfig, TranslationSettings, TranslationProgress, SubtitleEntry } from "@/types";
import { Upload, Play, Download, Settings, Languages, CheckCircle, AlertCircle, Loader2, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "ar", name: "Arabic" },
  { code: "fr", name: "French" },
  { code: "es", name: "Spanish" },
  { code: "de", name: "German" },
  { code: "zh", name: "Chinese" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "pt", name: "Portuguese" },
  { code: "ru", name: "Russian" },
  { code: "tr", name: "Turkish" },
  { code: "hi", name: "Hindi" },
  { code: "it", name: "Italian" },
  { code: "nl", name: "Dutch" },
  { code: "pl", name: "Polish" },
  { code: "sv", name: "Swedish" },
];

const PROVIDERS = [
  { value: "nvidia", label: "NVIDIA NIM" },
  { value: "openai", label: "OpenAI" },
  { value: "mistral", label: "Mistral AI" },
  { value: "cohere", label: "Cohere" },
  { value: "xai", label: "xAI Grok" },
  { value: "custom", label: "Custom LLM" },
];

const defaultApiConfig: ApiConfig = {
  id: "default",
  name: "Default",
  provider: "nvidia",
  baseUrl: "https://integrate.api.nvidia.com/v1/chat/completions",
  apiKey: "",
  model: "meta/llama-3.3-70b-instruct",
  temperature: 0.2,
  systemPrompt: "",
};

const defaultSettings: TranslationSettings = {
  apiConfig: defaultApiConfig,
  batchSize: 20,
  contextWindow: 10,
  enableCache: true,
  cacheTTL: 86400000, // 24 hours
  retryCount: 3,
  retryDelay: 1000,
  enableThinking: false,
  useGlossary: false,
  useTranslationMemory: true,
};

export function HomePage() {
  const { theme, setTheme } = useTheme();
  const [subtitleFile, setSubtitleFile] = useState<SubtitleFile | null>(null);
  const [sourceLang, setSourceLang] = useState("en");
  const [targetLang, setTargetLang] = useState("ar");
  const [apiConfig, setApiConfig] = useState<ApiConfig>(defaultApiConfig);
  const [progress, setProgress] = useState<TranslationProgress>({ current: 0, total: 0, status: "idle" });
  const [translatedEntries, setTranslatedEntries] = useState<SubtitleEntry[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; error?: string } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleFileUpload = useCallback(async (file: File) => {
    try {
      const content = await readFileAsText(file);
      const parsed = parseSubtitleFile(content, file.name);
      setSubtitleFile(parsed);
      setTranslatedEntries([]);
      setProgress({ current: 0, total: 0, status: "idle" });
    } catch (error) {
      console.error("Failed to parse subtitle file:", error);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFileUpload(file);
    },
    [handleFileUpload]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleTranslate = useCallback(async () => {
    if (!subtitleFile || !apiConfig.apiKey) return;

    abortRef.current = new AbortController();
    const settings: TranslationSettings = {
      ...defaultSettings,
      apiConfig,
    };

    setProgress({ current: 0, total: subtitleFile.entries.length, status: "translating" });

    try {
      const translated = await translateSubtitle(
        subtitleFile.entries,
        settings,
        targetLang,
        sourceLang,
        setProgress,
        abortRef.current.signal
      );
      setTranslatedEntries(translated);
    } catch (error) {
      if (error instanceof Error && error.message !== "Translation cancelled") {
        setProgress({
          current: 0,
          total: subtitleFile.entries.length,
          status: "error",
          error: error.message,
        });
      }
    }
  }, [subtitleFile, apiConfig, targetLang, sourceLang]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const handleExport = useCallback(
    (format?: string) => {
      if (!subtitleFile || translatedEntries.length === 0) return;

      const exportFile = {
        ...subtitleFile,
        entries: translatedEntries,
      };

      const content = exportSubtitleFile(exportFile, format as any);
      const blob = new Blob([content], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${subtitleFile.name.replace(/\.[^.]+$/, "")}_${targetLang}.${format || subtitleFile.format}`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [subtitleFile, translatedEntries, targetLang]
  );

  const handleTestApi = useCallback(async () => {
    setTestResult(null);
    const result = await testApiConnection(apiConfig);
    setTestResult(result);
  }, [apiConfig]);

  const currentEntries = translatedEntries.length > 0 ? translatedEntries : subtitleFile?.entries || [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card/50 backdrop-blur supports-[backdrop-filter]:bg-card/50 sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Languages className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">SubPro</h1>
              <p className="text-xs text-muted-foreground">Professional Subtitle Studio</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowSettings(!showSettings)}>
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Panel - Upload & Config */}
          <div className="lg:col-span-1 space-y-4">
            {/* Upload Zone */}
            <div
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50"
              }`}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".srt,.ass,.vtt,.lrc"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                }}
              />
              <Upload className="w-10 h-10 mx-auto mb-4 text-muted-foreground" />
              <p className="font-medium mb-1">Drop subtitle file here</p>
              <p className="text-sm text-muted-foreground">or click to browse</p>
              <p className="text-xs text-muted-foreground mt-2">Supports SRT, ASS, VTT, LRC</p>
            </div>

            {/* File Info */}
            {subtitleFile && (
              <div className="bg-card rounded-xl p-4 border">
                <h3 className="font-medium mb-2 truncate" title={subtitleFile.name}>
                  {subtitleFile.name}
                </h3>
                <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
                  <span>Format: <span className="text-foreground uppercase">{subtitleFile.format}</span></span>
                  <span>Lines: <span className="text-foreground">{subtitleFile.entries.length}</span></span>
                </div>
              </div>
            )}

            {/* Translation Settings */}
            {showSettings && (
              <div className="bg-card rounded-xl p-4 border space-y-4">
                <h3 className="font-medium">API Configuration</h3>
                
                <div>
                  <label className="text-sm text-muted-foreground mb-1 block">Provider</label>
                  <select
                    className="w-full rounded-md border border-input bg-transparent px-3 py-1.5 text-sm"
                    value={apiConfig.provider}
                    onChange={(e) => {
                      const provider = e.target.value;
                      setApiConfig((prev) => ({
                        ...prev,
                        provider,
                        baseUrl: provider === "custom" ? "" : PROVIDERS.find((p) => p.value === provider)
                          ? "https://integrate.api.nvidia.com/v1/chat/completions"
                          : prev.baseUrl,
                      }));
                    }}
                  >
                    {PROVIDERS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                {apiConfig.provider === "custom" && (
                  <div>
                    <label className="text-sm text-muted-foreground mb-1 block">API URL</label>
                    <Input
                      placeholder="https://api.example.com/v1/chat/completions"
                      value={apiConfig.baseUrl}
                      onChange={(e) => setApiConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
                    />
                  </div>
                )}

                <div>
                  <label className="text-sm text-muted-foreground mb-1 block">API Key</label>
                  <Input
                    type="password"
                    placeholder="Enter your API key"
                    value={apiConfig.apiKey}
                    onChange={(e) => setApiConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="text-sm text-muted-foreground mb-1 block">Model</label>
                  <Input
                    placeholder={apiConfig.provider === "nvidia" ? "meta/llama-3.3-70b-instruct" : "Model name"}
                    value={apiConfig.model}
                    onChange={(e) => setApiConfig((prev) => ({ ...prev, model: e.target.value }))}
                  />
                </div>

                <div className="flex gap-2">
                  <Button size="sm" onClick={handleTestApi} disabled={!apiConfig.apiKey}>
                    {testResult ? (
                      testResult.success ? (
                        <><CheckCircle className="w-4 h-4 mr-1 text-green-500" /> OK</>
                      ) : (
                        <><AlertCircle className="w-4 h-4 mr-1 text-red-500" /> Failed</>
                      )
                    ) : (
                      "Test API"
                    )}
                  </Button>
                </div>
                {testResult?.error && (
                  <p className="text-xs text-red-500">{testResult.error}</p>
                )}
              </div>
            )}

            {/* Language Selection */}
            {subtitleFile && (
              <div className="bg-card rounded-xl p-4 border space-y-4">
                <h3 className="font-medium">Languages</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm text-muted-foreground mb-1 block">From</label>
                    <select
                      className="w-full rounded-md border border-input bg-transparent px-3 py-1.5 text-sm"
                      value={sourceLang}
                      onChange={(e) => setSourceLang(e.target.value)}
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground mb-1 block">To</label>
                    <select
                      className="w-full rounded-md border border-input bg-transparent px-3 py-1.5 text-sm"
                      value={targetLang}
                      onChange={(e) => setTargetLang(e.target.value)}
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Translate Button */}
                {progress.status !== "translating" ? (
                  <Button className="w-full" onClick={handleTranslate} disabled={!apiConfig.apiKey}>
                    <Play className="w-4 h-4 mr-2" />
                    Translate
                  </Button>
                ) : (
                  <Button className="w-full" variant="destructive" onClick={handleCancel}>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Cancel
                  </Button>
                )}

                {/* Progress */}
                {progress.total > 0 && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Progress</span>
                      <span>
                        {progress.current}/{progress.total}
                      </span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          progress.status === "error" ? "bg-destructive" : "bg-primary"
                        }`}
                        style={{ width: `${(progress.current / progress.total) * 100}%` }}
                      />
                    </div>
                    {progress.status === "error" && (
                      <p className="text-xs text-red-500">{progress.error}</p>
                    )}
                    {progress.status === "completed" && (
                      <p className="text-xs text-green-500">Translation complete!</p>
                    )}
                  </div>
                )}

                {/* Export Buttons */}
                {translatedEntries.length > 0 && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => handleExport()}>
                      <Download className="w-4 h-4 mr-2" />
                      {subtitleFile.format.toUpperCase()}
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => handleExport("srt")}>
                      <Download className="w-4 h-4 mr-2" />
                      SRT
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => handleExport("vtt")}>
                      <Download className="w-4 h-4 mr-2" />
                      VTT
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Panel - Subtitle Editor */}
          <div className="lg:col-span-2">
            {currentEntries.length > 0 ? (
              <div className="bg-card rounded-xl border overflow-hidden">
                <div className="px-4 py-3 border-b flex items-center justify-between">
                  <h3 className="font-medium">Subtitle Editor</h3>
                  <span className="text-sm text-muted-foreground">
                    {currentEntries.length} entries
                  </span>
                </div>
                <div className="subtitle-scroll overflow-y-auto max-h-[70vh]">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card border-b">
                      <tr className="text-muted-foreground">
                        <th className="px-4 py-2 text-left w-16">#</th>
                        <th className="px-4 py-2 text-left w-40">Time</th>
                        <th className="px-4 py-2 text-left">Text</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentEntries.map((entry) => (
                        <tr key={entry.index} className="border-b hover:bg-muted/50 transition-colors">
                          <td className="px-4 py-2 text-muted-foreground">{entry.index}</td>
                          <td className="px-4 py-2 font-mono text-xs">
                            {formatTime(entry.startTime)}<br />
                            {formatTime(entry.endTime)}
                          </td>
                          <td className="px-4 py-2 whitespace-pre-wrap">
                            {entry.originalText && (
                              <div className="text-muted-foreground text-xs mb-1">{entry.originalText}</div>
                            )}
                            <div>{entry.text}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-card rounded-xl border p-12 text-center">
                <Languages className="w-16 h-16 mx-auto mb-4 text-muted-foreground/50" />
                <h3 className="text-lg font-medium mb-2">No subtitles loaded</h3>
                <p className="text-muted-foreground">
                  Upload a subtitle file to get started with translation
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t mt-auto">
        <div className="container mx-auto px-4 py-4 text-center text-sm text-muted-foreground">
          SubPro - Professional Subtitle Studio • AI-powered translation with video preview
        </div>
      </footer>
    </div>
  );
}
