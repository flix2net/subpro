// Translation engine with multiple API providers
import pLimit from "p-limit";
import pRetry from "p-retry";
import type { SubtitleEntry, ApiConfig, TranslationSettings, TranslationProgress } from "@/types";

const PROVIDERS = {
  nvidia: {
    url: "https://integrate.api.nvidia.com/v1/chat/completions",
    defaultModel: "meta/llama-3.3-70b-instruct",
  },
  openai: {
    url: "https://api.openai.com/v1/chat/completions",
    defaultModel: "gpt-4o-mini",
  },
  mistral: {
    url: "https://api.mistral.ai/v1/chat/completions",
    defaultModel: "mistral-large-latest",
  },
  cohere: {
    url: "https://api.cohere.ai/v2/chat",
    defaultModel: "command-r-plus",
  },
  xai: {
    url: "https://api.x.ai/v1/chat/completions",
    defaultModel: "grok-3-latest",
  },
  custom: {
    url: "",
    defaultModel: "",
  },
} as const;

type ProviderKey = keyof typeof PROVIDERS;

const SYSTEM_PROMPT = `You are a professional subtitle translator. Your task is to translate subtitles accurately while:
1. Preserving the original meaning and tone
2. Maintaining natural phrasing in the target language
3. Keeping the same line breaks and formatting
4. Not adding any explanations, notes, or extra text
5. Only outputting the translated text

Respond ONLY with the translated text, nothing else.`;

function buildTranslationPrompt(text: string, targetLanguage: string, sourceLanguage: string, context?: string): string {
  let prompt = `Translate the following ${sourceLanguage} text to ${targetLanguage}:\n\n---\n${text}\n---\n\nTranslation:`;
  
  if (context) {
    prompt = `Context: ${context}\n\n` + prompt;
  }
  
  return prompt;
}

function extractTranslation(response: string): string {
  // Remove any markdown formatting or extra text
  let clean = response.trim();
  
  // Remove code blocks if present
  clean = clean.replace(/^```[\s\S]*?\n([\s\S]*?)\n```$/, "$1").trim();
  
  // Remove common AI preamble
  const preambles = [
    /^Here's? the translation:\s*/i,
    /^Here is the translation:\s*/i,
    /^Translation:\s*/i,
    /^Translated text:\s*/i,
  ];
  
  for (const preamble of preambles) {
    clean = clean.replace(preamble, "").trim();
  }
  
  return clean;
}

async function callAPI(
  config: ApiConfig,
  messages: { role: string; content: string }[],
  signal?: AbortSignal
): Promise<string> {
  const isCohere = config.provider === "cohere";
  const url = config.baseUrl || (config.provider === "custom" ? "" : PROVIDERS[config.provider as ProviderKey]?.url || "");
  
  if (!url) {
    throw new Error("API URL is not configured");
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }

  const body = isCohere
    ? {
        model: config.model,
        messages,
        temperature: config.temperature,
      }
    : {
        model: config.model,
        messages,
        temperature: config.temperature,
        stream: false,
      };

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    let errorMsg = `API Error: ${response.status} ${response.statusText}`;
    
    try {
      const errorData = JSON.parse(errorText);
      errorMsg = errorData.error?.message || errorData.detail || errorMsg;
    } catch {
      // Use default error message
    }
    
    throw new Error(errorMsg);
  }

  const data = await response.json();
  
  if (isCohere) {
    return data.message?.content || "";
  }
  
  return data.choices?.[0]?.message?.content || "";
}

async function translateBatch(
  entries: SubtitleEntry[],
  config: ApiConfig,
  targetLanguage: string,
  sourceLanguage: string,
  contextWindow: number,
  signal?: AbortSignal
): Promise<SubtitleEntry[]> {
  // Build text with context
  const texts = entries.map((e) => e.text);
  const fullText = texts.join("\n---\n");
  
  // Get surrounding context
  const firstIndex = entries[0].index;
  const contextEntries = entries.slice(
    Math.max(0, firstIndex - contextWindow),
    Math.min(entries[entries.length - 1].index + contextWindow, entries.length)
  );
  const contextText = contextEntries.map((e) => e.text).join("\n");

  const userMessage = buildTranslationPrompt(fullText, targetLanguage, sourceLanguage, contextText);
  
  const messages = [
    { role: "system", content: config.systemPrompt || SYSTEM_PROMPT },
    { role: "user", content: userMessage },
  ];

  const response = await callAPI(config, messages, signal);
  const translation = extractTranslation(response);
  
  // Split response back into individual entries
  const translatedTexts = translation.split("\n---\n");
  
  return entries.map((entry, i) => ({
    ...entry,
    originalText: entry.text,
    text: translatedTexts[i]?.trim() || entry.text,
  }));
}

export async function translateSubtitle(
  entries: SubtitleEntry[],
  settings: TranslationSettings,
  targetLanguage: string,
  sourceLanguage: string,
  onProgress?: (progress: TranslationProgress) => void,
  signal?: AbortSignal
): Promise<SubtitleEntry[]> {
  const { batchSize, contextWindow } = settings;
  const total = entries.length;
  const result: SubtitleEntry[] = new Array(total);

  // Create batches
  const batches: SubtitleEntry[][] = [];
  for (let i = 0; i < total; i += batchSize) {
    batches.push(entries.slice(i, i + batchSize));
  }

  let translated = 0;
  const limit = pLimit(2); // Max 2 concurrent requests

  const tasks = batches.map((batch) =>
    limit(async () => {
      if (signal?.aborted) {
        throw new Error("Translation cancelled");
      }

      const translatedBatch = await pRetry(
        () => translateBatch(batch, settings.apiConfig, targetLanguage, sourceLanguage, contextWindow, signal),
        {
          retries: settings.retryCount,
          minTimeout: settings.retryDelay,
          onFailedAttempt: (error) => {
            console.warn(`Translation attempt failed: ${error.message}`);
          },
        }
      );

      // Place results in correct positions
      for (const entry of translatedBatch) {
        result[entry.index - 1] = entry;
      }

      translated += batch.length;
      onProgress?.({
        current: translated,
        total,
        status: "translating",
      });

      return translatedBatch;
    })
  );

  await Promise.all(tasks);

  onProgress?.({
    current: total,
    total,
    status: "completed",
  });

  return result;
}

export async function testApiConnection(config: ApiConfig): Promise<{ success: boolean; error?: string }> {
  try {
    await callAPI(
      config,
      [
        { role: "user", content: "Say 'OK' in one word." },
      ],
      new AbortController().signal
    );
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
