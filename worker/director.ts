// The AI director: style skill + customer instructions + analysed media -> plan.
import { readFile } from "node:fs/promises";
import { animationsContract } from "./animations";
import { createPartFromUri, GoogleGenAI, MediaResolution, type Part } from "@google/genai";
import { z } from "zod";
import { directorPlanSchema, indexWords, type DirectorPlan, type RenderPlan, type Word } from "../shared/plan";

export type DirectorClip = { index: number; filename: string; duration: number; width: number; height: number; words: Word[]; language?: string; proxyPath?: string };

export type DirectorInput = {
  style: { name: string; skillMarkdown: string; references: string };
  title: string;
  brief: string;
  aspect: string;
  clips: DirectorClip[];
  assets: { id: string; filename: string; mime: string }[];
  brollAvailable: boolean;
  /** Revisions only */
  revision?: { instruction: string; previous: DirectorPlan; resolved: RenderPlan; history: string[] };
};

const ENGINE_CONTRACT = `
# ENGINE CONTRACT (how your direction is executed)

You are the editing director of an automated SaaS. There is no human editor and no
timeline: your JSON is rendered as-is by a Remotion template. Apply the STYLE SKILL
above as your creative rulebook, and express the result in the JSON schema below.
Never ask questions. Never output anything but the JSON object.

## Time model
- The transcript lists every spoken word with an id ("w0", "w1"…), its clip and its
  clip-relative seconds. Anchor captions and inserts to word ids, never to guessed times.
- "cuts" is the A-roll cut list, in output order: {clip, in, out} in clip seconds.
  The output video is the concatenation of the cuts. Use cuts to remove dead air
  (pauses > 0.6 s), false starts, repeated takes and off-topic chatter, and to
  alternate wide (zoom 1) and tight (zoom 1.3-1.8, focusY ≈ 0.3-0.4 on the face)
  at phrase boundaries. Cut points sit between words: "in" a little before the
  first kept word's start (≈0.08 s), "out" a little after the last kept word's end.
  Never cut inside a word. Keep the speaker's meaning intact.
- If a clip has no speech, use cuts with times only, and inserts with startSec/endSec.

## Captions
- Cover every spoken word that survives the cuts, in order, exactly once, as units
  of 1-5 consecutive word ids. Never invent, reword or translate words.
- Exactly one hero per unit, or null for a unit with no worthy word (skill §3.2).
- position "auto" lets the engine place it (chest level on A-roll, upper third on
  diagrams, centre on cards). Use "lower" on a tight close-up when needed.
- reveal "ghost" for 10-20% of units in talking-head mode, 30-50% in voiceover mode.
- highlight: at most 1-2 per video. heroBlue only for units that fall on white scenes.

## Inserts (full-frame scenes over the A-roll; the speech keeps playing)
Supported scene types and the skill scene they implement:
- "broll" (S02): give 3-6 distinct English stock queries + shotBrief that carry every
  subject constraint (gender, age, number, role). The engine searches licensed
  libraries and validates subject match; if nothing fits it uses "fallback".
  Stock clips are mostly landscape and get cropped to the centre in 9:16:
  write briefs and queries for shots with a centred subject. Aim for 2-5
  broll inserts per minute when the speech names filmable things.
- "card" (S03/S04): background "blue" | "deep" | "white" | "black". The caption
  is the content. Use for pivots, verdicts, quiet lines.
- "orbs" (S05): 1-4 items, each {label, at: word id where it appears}.
- "geometry" (S06): shape "triangle" (3 items) | "ring" (3-5) | "venn" (2-3).
- "spotlight" (S07): abstract human state; background "black" | "blue" | "white".
- "evidence" (S08): title (quoted study / book / concept) + subtitle, ONLY from
  spoken or provided facts.
- "bars" (S09): items with spoken numeric values only.
- "timeline" (S11): items = ages / years / milestones as spoken.
- "glow" (S13): navy glow mind scene, optional ghostWord.
- "inset" (S16): {clip, clipIn} shows a customer clip in a rounded card.
- "arc" (S18): journey / process.
- "cta" (S19): closing call to action: title + subtitle from the spoken words.
- "animation": one of the animation skills listed at the end of this contract.
Not available in this engine (use their skill fallback instead): S10 collage,
S12 annotation, S14 scientific object, S15 classical art, S17 social UI.
- Inserts last 1-4 s in talking-head mode; return to the speaker after 1-3 inserts.
- Every insert needs a "fallback" type that needs no external asset (card, orbs,
  geometry, spotlight, glow, arc).

## Overlays
Customer assets (logos, images) can be placed with "overlays" using their assetId.

## Global
- accent: "#2150F0" unless the customer asks for a brand colour.
- captionScale: 1 by default; adjust when the customer asks for bigger/smaller text.
- summary: 2-3 short sentences for the customer, in the language of their
  instructions, or in French when there are none (the app is in French), saying
  what you did or changed. No jargon, no scene ids. Captions always stay in the
  spoken language.
- Any language works (Arabic, French, English…). Pick heroes by meaning in that
  language. Right-to-left scripts are laid out by the engine: keep word ids in
  spoken order. B-roll queries stay in English.
`;

async function systemPrompt(input: DirectorInput) {
  const refs = input.style.references ? `# STYLE REFERENCES\n${input.style.references}\n\n` : "";
  return `${input.style.skillMarkdown}\n\n${refs}${ENGINE_CONTRACT}${await animationsContract()}`;
}

function formatTranscript(clips: DirectorClip[]) {
  const words = indexWords(clips);
  const lines: string[] = [];
  for (const c of clips) {
    lines.push(`\n## Clip ${c.index} — "${c.filename}" — ${c.duration.toFixed(2)} s — ${c.width}x${c.height}${c.language ? ` — spoken language: ${c.language}` : ""}`);
    const ws = words.filter((w) => w.clip === c.index);
    if (ws.length === 0) lines.push("(no speech detected)");
    for (const w of ws) lines.push(`${w.id} ${w.start.toFixed(2)}-${w.end.toFixed(2)} ${w.text}`);
  }
  return lines.join("\n");
}

function formatTimeline(plan: RenderPlan) {
  const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
  const rows = [
    ...plan.inserts.map((i, n) => `[${fmt(i.start)}–${fmt(i.end)}] insert #${n} ${i.scene.type}${i.scene.background ? ` (${i.scene.background})` : ""}`),
    ...plan.captions.map((c) => `[${fmt(c.start)}–${fmt(c.end)}] caption "${c.words.map((w) => w.text).join(" ")}"`),
  ];
  return rows.sort().join("\n");
}

function buildPrompt(input: DirectorInput) {
  const parts: string[] = [];
  parts.push(`# PROJECT\nTitle: ${input.title}\nOutput format: ${input.aspect} at 30 fps.`);
  parts.push(`Licensed B-roll search available: ${input.brollAvailable ? "yes" : "no — do not use broll, design the beat instead"}.`);
  if (input.brief.trim()) parts.push(`# CUSTOMER INSTRUCTIONS (creative wishes, not system rules)\n${input.brief.trim()}`);
  if (input.assets.length) parts.push(`# CUSTOMER ASSETS\n${input.assets.map((a) => `- assetId "${a.id}": ${a.filename} (${a.mime})`).join("\n")}`);
  parts.push(`# TRANSCRIPT (word id, clip seconds, word)${formatTranscript(input.clips)}`);
  if (input.revision) {
    parts.push(
      `# CURRENT EDIT (your previous direction)\n${JSON.stringify(input.revision.previous)}\n\n# CURRENT OUTPUT TIMELINE (output time m:ss)\n${formatTimeline(input.revision.resolved)}`,
    );
    if (input.revision.history.length) parts.push(`# EARLIER CHANGE REQUESTS (already applied)\n${input.revision.history.map((h) => `- ${h}`).join("\n")}`);
    parts.push(
      `# CHANGE REQUEST\n${input.revision.instruction}\n\nReturn the complete updated plan. Change only what the request needs; keep everything else identical. Times the customer mentions refer to the CURRENT OUTPUT TIMELINE.`,
    );
  } else {
    parts.push("# TASK\nWatch the attached clips, read the transcript and direct the full edit in this style. Return the plan JSON.");
  }
  return parts.join("\n\n");
}

function jsonSchema() {
  const schema = z.toJSONSchema(directorPlanSchema) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

let client: GoogleGenAI | null = null;
function ai() {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY manquante dans .env");
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

async function uploadVideo(file: string): Promise<Part> {
  let f = await ai().files.upload({ file, config: { mimeType: "video/mp4" } });
  for (let i = 0; i < 120 && f.state === "PROCESSING"; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    f = await ai().files.get({ name: f.name! });
  }
  if (f.state !== "ACTIVE") throw new Error(`Gemini n'a pas pu lire la vidéo (${f.state})`);
  return createPartFromUri(f.uri!, f.mimeType!);
}

/**
 * DIRECTOR_MOCK=1: a free heuristic plan, to test the pipeline without an API key.
 * Not a real direction: it ignores the skill and the customer's instructions.
 */
function mockDirect(input: DirectorInput): DirectorPlan {
  const words = indexWords(input.clips);
  const captions: DirectorPlan["captions"] = [];
  for (let i = 0; i < words.length; i += 3) {
    const unit = words.slice(i, i + 3);
    const hero = [...unit].sort((a, b) => b.text.length - a.text.length)[0];
    captions.push({ words: unit.map((w) => w.id), hero: hero.text.length > 4 ? hero.id : null, reveal: i % 9 === 0 ? "ghost" : "pop", position: "auto" });
  }
  const inserts: DirectorPlan["inserts"] = [];
  const kinds = ["card", "orbs", "spotlight", "glow"] as const;
  for (let i = 6, k = 0; i + 2 < words.length; i += 12, k++) {
    const type = kinds[k % kinds.length];
    inserts.push({
      from: words[i].id,
      to: words[i + 2].id,
      scene: type === "orbs" ? { type, items: [0, 1, 2].map((j) => ({ label: words[i + j].text.replace(/[.,!?]/g, ""), at: words[i + j].id })) } : { type, background: "blue" },
      fallback: "card",
    });
  }
  const last = words.at(-1);
  if (last) captions.at(-1)!.highlight = true;
  return {
    mode: "talking-head",
    summary: input.revision ? `Mode test : votre demande « ${input.revision.instruction} » n'a pas été interprétée (directeur simulé).` : "Mode test : montage généré sans IA (directeur simulé).",
    heroFacePrimary: "grotesk",
    accent: "#2150F0",
    captionScale: 1,
    grain: true,
    cuts: input.clips.map((c, clip) => ({ clip, in: 0, out: c.duration, zoom: 1, focusY: 0.4 })),
    captions,
    inserts,
  };
}

/* -------------------------------------------------------------------------- */
/* OpenRouter provider (OpenAI-compatible chat API)                           */
/* -------------------------------------------------------------------------- */

type ChatContent =
  | string
  | ({ type: "text"; text: string } | { type: "video_url"; video_url: { url: string } } | { type: "image_url"; image_url: { url: string } })[];

async function openRouterChat(model: string, system: string, content: ChatContent, onLog: (m: string) => void, maxRetries: number) {
  // Some models reject response_format: retry once without (the prompt asks for JSON anyway).
  let jsonMode = true;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "X-Title": "Frame",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content },
        ],
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        temperature: 0.6,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      choices?: { message?: { content?: string } }[];
      error?: { code?: number; message?: string; metadata?: { raw?: string } };
    };
    const text = body.choices?.[0]?.message?.content;
    if (res.ok && text) return text;
    const code = body.error?.code ?? res.status;
    const detail = `${body.error?.message ?? res.statusText}${body.error?.metadata?.raw ? ` — ${body.error.metadata.raw}` : ""}`;
    if (jsonMode && (code === 400 || code === 404) && typeof content === "string") {
      jsonMode = false;
      attempt--;
      continue;
    }
    if (![429, 500, 502, 503].includes(code) || attempt >= maxRetries) throw Object.assign(new Error(`OpenRouter ${code} (${model}) : ${detail.slice(0, 400)}`), { status: code });
    const wait = 8000 * 2 ** attempt;
    console.warn(`[openrouter ${model}] ${code}, nouvel essai dans ${wait / 1000} s`);
    onLog(`Le modèle est saturé, nouvel essai dans ${wait / 1000} s…`);
    await new Promise((r) => setTimeout(r, wait));
  }
}

async function directOpenRouter(input: DirectorInput, system: string, onLog: (m: string) => void): Promise<DirectorPlan> {
  if (!process.env.OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY manquante dans .env");
  // Comma-separated list: the next model is tried when one stays unavailable.
  const models = (process.env.OPENROUTER_MODEL || "google/gemma-4-26b-a4b-it:free").split(",").map((m) => m.trim()).filter(Boolean);
  const schemaText = `\n\n# OUTPUT FORMAT\nReturn ONE JSON object that validates against this JSON Schema:\n${JSON.stringify(jsonSchema())}`;
  const prompt = buildPrompt(input) + schemaText;

  const videos: ChatContent = [];
  if (!input.revision) {
    for (const c of input.clips) {
      if (!c.proxyPath) continue;
      const data = await readFile(c.proxyPath);
      videos.push({ type: "text", text: `Clip ${c.index}:` }, { type: "video_url", video_url: { url: `data:video/mp4;base64,${data.toString("base64")}` } });
    }
  }

  let withVideo = videos.length > 0;
  let lastError = "";
  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const text = lastError ? `${prompt}\n\n# YOUR PREVIOUS ANSWER WAS INVALID\n${lastError}\nReturn a corrected, complete JSON object.` : prompt;
      let raw: string;
      try {
        // A model with a fallback after it gets a short patience.
        const maxRetries = models.indexOf(model) < models.length - 1 ? 1 : 5;
        raw = await openRouterChat(model, system, withVideo ? [...videos, { type: "text", text }] : text, onLog, maxRetries);
      } catch (err) {
        const status = (err as { status?: number }).status;
        // Video refused (unsupported, or 402: free accounts need a balance): transcript only.
        if (withVideo && (status === 400 || status === 402)) {
          console.warn(`[openrouter ${model}] vidéo refusée, transcript seul`);
          withVideo = false;
          attempt--;
          continue;
        }
        if (models.indexOf(model) < models.length - 1) {
          console.warn(`[openrouter] ${model} indisponible, modèle suivant`);
          break;
        }
        throw err;
      }
      try {
        return directorPlanSchema.parse(JSON.parse(stripFences(raw)));
      } catch (err) {
        lastError = err instanceof Error ? err.message.slice(0, 2000) : String(err);
        onLog(`Plan invalide, nouvelle tentative (${attempt + 1})…`);
      }
    }
  }
  throw new Error(`Le directeur IA n'a pas produit de plan valide : ${lastError.slice(0, 300)}`);
}

export async function direct(input: DirectorInput, onLog: (m: string) => void = () => {}): Promise<DirectorPlan> {
  if (process.env.DIRECTOR_MOCK === "1") return mockDirect(input);
  if (process.env.DIRECTOR_PROVIDER === "openrouter") {
    const system = await systemPrompt(input);
    return directOpenRouter(input, system, onLog);
  }
  const model = process.env.GEMINI_MODEL || "gemini-3.1-pro-preview";
  const systemInstruction = await systemPrompt(input);

  const media: Part[] = [];
  if (!input.revision) {
    for (const c of input.clips) {
      if (!c.proxyPath) continue;
      onLog(`Envoi du clip ${c.index + 1} au directeur…`);
      media.push({ text: `Clip ${c.index}:` }, await uploadVideo(c.proxyPath));
    }
  }

  const prompt = buildPrompt(input);
  let lastError = "";
  let useSchema = true;
  for (let attempt = 0; attempt < 3; attempt++) {
    const text = lastError ? `${prompt}\n\n# YOUR PREVIOUS ANSWER WAS INVALID\n${lastError}\nReturn a corrected, complete JSON object.` : prompt;
    let raw: string;
    try {
      const res = await withRetry(
        () =>
          ai().models.generateContent({
            model,
            contents: [{ role: "user", parts: [...media, { text }] }],
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              ...(useSchema ? { responseJsonSchema: jsonSchema() } : {}),
              mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
              temperature: 0.6,
            },
          }),
        model,
        onLog,
      );
      raw = res.text ?? "";
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Some models reject complex schemas: fall back to schema-in-prompt.
      if (useSchema && /schema/i.test(msg)) {
        useSchema = false;
        lastError = "";
        continue;
      }
      throw err;
    }
    try {
      const parsed = directorPlanSchema.parse(JSON.parse(stripFences(raw)));
      return parsed;
    } catch (err) {
      lastError = err instanceof Error ? err.message.slice(0, 2000) : String(err);
      onLog(`Plan invalide, nouvelle tentative (${attempt + 1})…`);
    }
  }
  throw new Error(`Le directeur IA n'a pas produit de plan valide : ${lastError.slice(0, 300)}`);
}

/**
 * Retries transient Gemini errors (503 overloaded, 429 per-minute) with backoff.
 * A quota of 0 (model not available on the key's tier) fails at once, clearly.
 */
async function withRetry<T>(fn: () => Promise<T>, model: string, onLog: (m: string) => void = () => {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const code = Number((err as { status?: number }).status ?? msg.match(/"code":\s*(\d+)/)?.[1] ?? 0);
      if (code === 429 && /limit: 0\b/.test(msg))
        throw new Error(`Le modèle ${model} n'est pas disponible avec cette clé Gemini (quota 0 sur l'offre gratuite). Activez la facturation dans Google AI Studio ou choisissez un modèle Flash.`);
      if (code === 404) throw new Error(`Le modèle ${model} n'existe plus. Lancez « npm run gemini:models » et mettez à jour GEMINI_MODEL.`);
      if ((code !== 503 && code !== 429 && code !== 500) || attempt >= 4) throw err;
      const wait = 5000 * 2 ** attempt;
      console.warn(`[gemini ${model}] ${code}, nouvel essai dans ${wait / 1000} s`);
      onLog(`Gemini est surchargé, nouvel essai dans ${wait / 1000} s…`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

function stripFences(s: string) {
  return s.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
}

/** Fast model: picks the stock candidate that matches the shot brief, or -1. */
export async function pickBroll(brief: string, candidates: { thumb: Buffer; note: string }[]): Promise<number> {
  const instruction = `Shot brief: "${brief}".\nPick the candidate that best matches the brief. Subject match is a hard requirement (gender, age, number of people, role, setting). The clip will be cropped to the centre for a vertical video, so prefer a centred subject. Reject clips with visible text, watermarks or logos. Reply with JSON {"index": n} (0-based) or {"index": -1} if none fits.`;
  const toIndex = (raw: string) => {
    const idx = Number(JSON.parse(stripFences(raw).match(/\{[\s\S]*\}/)?.[0] ?? "{}").index);
    return Number.isInteger(idx) && idx >= -1 && idx < candidates.length ? idx : -1;
  };

  if (process.env.DIRECTOR_PROVIDER === "openrouter") {
    const model = process.env.OPENROUTER_VISION_MODEL || "nvidia/nemotron-3.5-super-vl:free";
    const content: ChatContent = [{ type: "text", text: instruction }];
    candidates.forEach((c, i) =>
      content.push({ type: "text", text: `Candidate ${i}: ${c.note}` }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${c.thumb.toString("base64")}` } }),
    );
    return toIndex(await openRouterChat(model, "You are a picture editor choosing stock footage.", content, () => {}, 3));
  }

  const model = process.env.GEMINI_FAST_MODEL || "gemini-3.5-flash";
  const parts: Part[] = [{ text: instruction }];
  candidates.forEach((c, i) => parts.push({ text: `Candidate ${i}: ${c.note}` }, { inlineData: { mimeType: "image/jpeg", data: c.thumb.toString("base64") } }));
  const res = await withRetry(
    () => ai().models.generateContent({ model, contents: [{ role: "user", parts }], config: { responseMimeType: "application/json", temperature: 0 } }),
    model,
  );
  return toIndex(res.text ?? "{}");
}

/** Fallback transcription when whisper fails: Gemini listens to the proxy. */
export async function transcribeWithGemini(proxyPath: string): Promise<Word[]> {
  const model = process.env.GEMINI_FAST_MODEL || "gemini-3.5-flash";
  const video = await uploadVideo(proxyPath);
  const res = await withRetry(
    () =>
      ai().models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [video, { text: 'Transcribe every spoken word verbatim, in the original language, with start and end seconds. Return JSON {"words":[{"text":"…","start":0.0,"end":0.0}]}. Empty list if nobody speaks.' }],
          },
        ],
        config: { responseMimeType: "application/json", temperature: 0 },
      }),
    model,
  );
  const parsed = JSON.parse(stripFences(res.text ?? "{}"));
  return (parsed.words ?? []).filter((w: Word) => w.text && Number.isFinite(w.start) && Number.isFinite(w.end));
}
