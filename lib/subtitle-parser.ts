// Subtitle format parsers
import type { SubtitleEntry, SubtitleFile, SubtitleFormat } from "@/types";
import { parseTimestampSRT, parseTimestampVTT, parseTimestampLRC } from "@/lib/utils";

function detectFormat(content: string): SubtitleFormat {
  const trimmed = content.trim();
  
  if (trimmed.startsWith("WEBVTT")) return "vtt";
  if (trimmed.startsWith("[Script Info]")) return "ass";
  if (trimmed.includes("-->")) return "srt";
  if (/\[\d{2}:\d{2}[,.]\d{2}\]/.test(trimmed)) return "lrc";
  
  // Default to SRT
  return "srt";
}

function detectFormatFromExtension(filename: string): SubtitleFormat | null {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "srt") return "srt";
  if (ext === "ass") return "ass";
  if (ext === "ssa") return "ass";
  if (ext === "vtt") return "vtt";
  if (ext === "lrc") return "lrc";
  return null;
}

function parseSRT(content: string): SubtitleEntry[] {
  const entries: SubtitleEntry[] = [];
  const blocks = content.trim().split(/\n\s*\n/);

  for (const block of blocks) {
    const lines = block.trim().split("\n");
    if (lines.length < 2) continue;

    // Skip index line if present
    let startLine = 0;
    if (/^\d+$/.test(lines[0].trim())) {
      startLine = 1;
    }

    if (startLine >= lines.length) continue;

    // Parse timestamp line
    const timestampMatch = lines[startLine].match(
      /(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/
    );
    if (!timestampMatch) continue;

    const startTime = parseTimestampSRT(timestampMatch[1]);
    const endTime = parseTimestampSRT(timestampMatch[2]);

    // Text is everything after timestamp
    const text = lines.slice(startLine + 1).join("\n").trim();
    if (!text) continue;

    entries.push({
      index: entries.length + 1,
      startTime,
      endTime,
      text,
    });
  }

  return entries;
}

function parseVTT(content: string): SubtitleEntry[] {
  // Remove WEBVTT header
  const body = content.replace(/^WEBVTT[^\n]*\n\n?/, "");
  return parseSRT(body);
}

function parseASS(content: string): SubtitleEntry[] {
  const entries: SubtitleEntry[] = [];
  const lines = content.split("\n");
  let inEvents = false;

  for (const line of lines) {
    if (line.trim() === "[Events]") {
      inEvents = true;
      continue;
    }
    if (line.trim().startsWith("[")) {
      inEvents = false;
      continue;
    }
    if (!inEvents || !line.trim().startsWith("Dialogue:")) continue;

    // Parse ASS dialogue line
    const match = line.match(
      /Dialogue:\s*\d+,\s*(\d+:\d{2}:\d{2}\.\d{2}),\s*(\d+:\d{2}:\d{2}\.\d{2}),[^,]*,[^,]*,[^,]*,[^,]*,[^,]*,[^,]*,(.*)/
    );
    if (!match) continue;

    // Convert ASS timestamp to milliseconds (ASS uses H:MM:SS.cc format)
    const parseASSTime = (ts: string): number => {
      const parts = ts.split(":");
      const hours = parseInt(parts[0]);
      const minutes = parseInt(parts[1]);
      const secParts = parts[2].split(".");
      const seconds = parseInt(secParts[0]);
      const centiseconds = parseInt(secParts[1]);
      return hours * 3600000 + minutes * 60000 + seconds * 1000 + centiseconds * 10;
    };

    const startTime = parseASSTime(match[1]);
    const endTime = parseASSTime(match[2]);

    // Clean ASS override tags for display
    const rawText = match[3];
    const text = rawText
      .replace(/\{[^}]*\}/g, "") // Remove override tags
      .replace(/\\N/g, "\n") // Convert line breaks
      .trim();

    if (!text) continue;

    entries.push({
      index: entries.length + 1,
      startTime,
      endTime,
      text,
    });
  }

  return entries;
}

function parseLRC(content: string): SubtitleEntry[] {
  const entries: SubtitleEntry[] = [];
  const lines = content.split("\n");

  for (const line of lines) {
    const match = line.match(/\[(\d{2}:\d{2}[,.]\d{2,3})\](.*)/);
    if (!match) continue;

    const startTime = parseTimestampLRC(match[1]);
    const text = match[2].trim();
    if (!text) continue;

    // Estimate end time (next timestamp or +3 seconds)
    entries.push({
      index: entries.length + 1,
      startTime,
      endTime: startTime + 3000,
      text,
    });
  }

  // Update end times based on next entry's start time
  for (let i = 0; i < entries.length - 1; i++) {
    entries[i].endTime = entries[i + 1].startTime;
  }

  return entries;
}

export function parseSubtitleFile(content: string, filename?: string): SubtitleFile {
  const format = filename
    ? detectFormatFromExtension(filename) || detectFormat(content)
    : detectFormat(content);

  let entries: SubtitleEntry[];

  switch (format) {
    case "srt":
      entries = parseSRT(content);
      break;
    case "vtt":
      entries = parseVTT(content);
      break;
    case "ass":
      entries = parseASS(content);
      break;
    case "lrc":
      entries = parseLRC(content);
      break;
    default:
      entries = parseSRT(content);
  }

  return {
    entries,
    format,
    name: filename || "subtitle",
  };
}

// Exporters
function toSRT(entries: SubtitleEntry[]): string {
  return entries
    .map(
      (entry, i) =>
        `${i + 1}\n${formatTimestampSRT(entry.startTime)} --> ${formatTimestampSRT(entry.endTime)}\n${entry.text}`
    )
    .join("\n\n");
}

function formatTimestampSRT(ms: number): string {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const milliseconds = ms % 1000;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(milliseconds).padStart(3, "0")}`;
}

function toVTT(entries: SubtitleEntry[]): string {
  const srtContent = toSRT(entries);
  return `WEBVTT\n\n${srtContent.replace(/,/g, ".")}`;
}

function toLRC(entries: SubtitleEntry[]): string {
  return entries
    .map((entry) => {
      const minutes = Math.floor(entry.startTime / 60000);
      const seconds = Math.floor((entry.startTime % 60000) / 1000);
      const centiseconds = Math.floor((entry.startTime % 1000) / 10);
      return `[${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}]${entry.text}`;
    })
    .join("\n");
}

export function exportSubtitleFile(file: SubtitleFile, format?: SubtitleFormat): string {
  const targetFormat = format || file.format;

  switch (targetFormat) {
    case "srt":
      return toSRT(file.entries);
    case "vtt":
      return toVTT(file.entries);
    case "lrc":
      return toLRC(file.entries);
    case "ass":
      // For now, export as SRT (ASS export is complex)
      return toSRT(file.entries);
    default:
      return toSRT(file.entries);
  }
}
