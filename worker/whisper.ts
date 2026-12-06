// Local word-level transcription with whisper.cpp (installed on first use).
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import {
  downloadWhisperModel,
  installWhisperCpp,
  toCaptions,
  transcribe,
  type Language,
  type WhisperModel,
} from "@remotion/install-whisper-cpp";
import { storagePath } from "./paths";
import type { Word } from "../shared/plan";

// 1.5.5 is the Windows build Remotion ships; later releases change the zip layout.
const WHISPER_VERSION = "1.5.5";
const whisperDir = storagePath("tools", "whisper.cpp");
const modelDir = storagePath("tools", "whisper-models");

let ready: Promise<void> | null = null;

export function whisperModel(): WhisperModel {
  return (process.env.WHISPER_MODEL as WhisperModel) || "small";
}

export function ensureWhisper() {
  ready ??= (async () => {
    mkdirSync(modelDir, { recursive: true });
    await installWhisperCpp({ to: whisperDir, version: WHISPER_VERSION, printOutput: false });
    await downloadWhisperModel({ model: whisperModel(), folder: modelDir, printOutput: false });
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

/** Transcribes a 16 kHz mono WAV into words with clip-relative seconds. */
export async function transcribeWords(wavPath: string): Promise<{ words: Word[]; language: string }> {
  await ensureWhisper();
  if (!existsSync(wavPath)) throw new Error(`Audio introuvable : ${wavPath}`);
  const output = await transcribe({
    inputPath: path.resolve(wavPath),
    whisperPath: whisperDir,
    whisperCppVersion: WHISPER_VERSION,
    model: whisperModel(),
    modelFolder: modelDir,
    tokenLevelTimestamps: true,
    splitOnWord: true,
    printOutput: false,
    // Without -l, whisper.cpp assumes English and turns any speech into English.
    language: (process.env.WHISPER_LANGUAGE as Language) || "auto",
  });
  const { captions } = toCaptions({ whisperCppOutput: output });
  const words: Word[] = [];
  for (const c of captions) {
    const text = c.text.trim();
    if (!text || /^\[.*\]$/.test(text)) continue; // [Music], [BLANK_AUDIO]…
    words.push({ text, start: c.startMs / 1000, end: Math.max(c.endMs, c.startMs + 80) / 1000 });
  }
  return { words, language: output.result?.language ?? "auto" };
}
