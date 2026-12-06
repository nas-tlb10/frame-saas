// The contract between the director (LLM), the worker and the Remotion renderer.
//
// The director never does arithmetic on timestamps: it anchors captions and
// inserts to word ids ("w12") from the transcript and keeps clip ranges for the
// A-roll cut list. resolvePlan() turns that into absolute output seconds.
import { z } from "zod";

export type Word = { text: string; start: number; end: number };

/* -------------------------------------------------------------------------- */
/* Director output                                                            */
/* -------------------------------------------------------------------------- */

export const SCENE_TYPES = [
  "broll", // S02 licensed stock footage
  "card", // S03/S04 statement card (blue, deep, white, black)
  "orbs", // S05 orb / node diagram
  "geometry", // S06 triangle, ring or venn
  "spotlight", // S07 figure under a spotlight, concentric rings
  "evidence", // S08 paper / study title
  "bars", // S09 data bars (spoken numbers only)
  "timeline", // S11 milestones
  "glow", // S13 navy glow mind scene
  "inset", // S16 a clip inside a rounded card on black
  "arc", // S18 thick blue arc stroke
  "cta", // S19 end card
  "animation", // animation skill (animations/<name>/template.html)
] as const;
export type SceneType = (typeof SCENE_TYPES)[number];

const wordId = z.string().describe('Word id from the transcript, e.g. "w12"');

export const sceneSchema = z.object({
  type: z.enum(SCENE_TYPES),
  background: z.enum(["blue", "deep", "white", "black", "navy"]).optional(),
  shape: z.enum(["triangle", "ring", "venn"]).optional().describe("geometry only"),
  items: z
    .array(
      z.object({
        label: z.string().describe("Short label, taken from the spoken words"),
        at: wordId.optional().describe("Word on which this item appears"),
        value: z.number().optional().describe("bars only: spoken number"),
      }),
    )
    .optional(),
  queries: z.array(z.string()).optional().describe("broll only: 3-6 distinct English stock search queries"),
  shotBrief: z.string().optional().describe("broll only: subject + action + setting + mood + framing"),
  title: z.string().optional().describe("evidence / cta title"),
  subtitle: z.string().optional(),
  ghostWord: z.string().optional().describe("glow only: huge ghosted serif word behind"),
  clip: z.number().int().optional().describe("inset only: clip index"),
  clipIn: z.number().optional().describe("inset only: start second inside the clip"),
  animation: z.string().optional().describe("animation only: animation skill name"),
  specJson: z.string().optional().describe("animation only: the skill's spec as a JSON string"),
});
export type SceneSpec = z.infer<typeof sceneSchema>;

export const directorPlanSchema = z.object({
  mode: z.enum(["talking-head", "voiceover-essay", "montage"]),
  summary: z
    .string()
    .describe("2-3 sentences for the customer, in the customer's language, describing the edit or what changed"),
  heroFacePrimary: z.enum(["grotesk", "serif-roman", "serif-italic"]),
  accent: z.string().describe('Hex of the primary blue, default "#2150F0"'),
  captionScale: z.number().describe("1 = skill default. 1.2 = 20% larger captions"),
  grain: z.boolean(),
  cuts: z
    .array(
      z.object({
        clip: z.number().int().describe("Clip index"),
        in: z.number().describe("Start second inside the clip"),
        out: z.number().describe("End second inside the clip"),
        zoom: z.number().describe("1 = wide, 1.3-1.8 = punch-in"),
        focusY: z.number().optional().describe("0-1, vertical focus of the punch-in (0.35 = face)"),
      }),
    )
    .describe("A-roll cut list in output order"),
  captions: z.array(
    z.object({
      words: z.array(wordId).describe("1-5 consecutive word ids"),
      hero: wordId.nullable().describe("The one hero word id, or null"),
      heroFace: z.enum(["grotesk", "serif-roman", "serif-italic"]).optional(),
      heroBlue: z.boolean().optional().describe("Hero in blue (only on white backgrounds)"),
      highlight: z.boolean().optional().describe("Blue highlight box, max 1-2 per video"),
      reveal: z.enum(["pop", "ghost"]),
      position: z.enum(["auto", "upper", "center", "lower"]),
    }),
  ),
  inserts: z.array(
    z.object({
      from: wordId.optional().describe("Insert starts on this word's onset"),
      to: wordId.optional().describe("Insert ends after this word"),
      startSec: z.number().optional().describe("Output seconds, only when no words exist"),
      endSec: z.number().optional(),
      scene: sceneSchema,
      fallback: z.enum(SCENE_TYPES).describe("Scene type to use if the asset cannot be found"),
    }),
  ),
  overlays: z
    .array(
      z.object({
        type: z.enum(["logo", "image"]),
        assetId: z.string(),
        position: z.enum(["top-left", "top-right", "bottom-left", "bottom-right", "center"]),
        size: z.number().describe("Fraction of frame width, 0.1-0.5"),
        startSec: z.number().optional(),
        endSec: z.number().optional(),
      }),
    )
    .optional(),
  notes: z.array(z.string()).optional(),
});
export type DirectorPlan = z.infer<typeof directorPlanSchema>;

/* -------------------------------------------------------------------------- */
/* Render plan (what Remotion consumes)                                       */
/* -------------------------------------------------------------------------- */

export type Tone = "video" | "light" | "dark";
export type HeroFace = "grotesk" | "serif-roman" | "serif-italic";

export type ResolvedScene = Omit<SceneSpec, "items"> & {
  items?: { label: string; value?: number; t: number }[];
  /** broll / inset media URL */
  src?: string;
  srcFrom?: number;
  license?: BrollLicense;
  /** animation scenes, filled by the worker from the skill's anim.json */
  anim?: { name: string; engine: "gsap" | "three"; spec: Record<string, unknown>; duration: number };
};

export type Theme = "premium" | "mono";

export type BrollLicense = {
  source: string;
  query: string;
  shotBrief: string;
  assetPageUrl: string;
  licenseName: string;
  licenseUrl: string;
  attribution: string | null;
  retrievedAt: string;
  commercialUseVerified: boolean;
  saasOutputUseVerified: boolean;
  file: string;
};

export type RenderPlan = {
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  accent: string;
  heroFacePrimary: HeroFace;
  captionScale: number;
  grain: boolean;
  theme: Theme;
  segments: { src: string; from: number; to: number; start: number; end: number; zoom: number; focusY: number }[];
  inserts: { start: number; end: number; scene: ResolvedScene }[];
  captions: {
    start: number;
    end: number;
    position: "upper" | "center" | "lower" | "mid" | "bottom";
    reveal: "pop" | "ghost";
    heroFace: HeroFace;
    heroBlue: boolean;
    highlight: boolean;
    tone: Tone;
    words: { text: string; t: number; role: "lead" | "hero" | "trail" | "small" }[];
  }[];
  overlays: { src: string; position: string; size: number; start: number; end: number }[];
  music?: { src: string; volume: number };
};

export const FORMATS: Record<string, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1080, height: 1080 },
};

/* -------------------------------------------------------------------------- */
/* Resolver                                                                   */
/* -------------------------------------------------------------------------- */

export type ResolveInput = {
  plan: DirectorPlan;
  clips: { duration: number; src: string; words: Word[] }[];
  /** word id -> { clip, index } is derived from clips order */
  assets: Record<string, string>;
  aspect: string;
  fps?: number;
  theme?: Theme;
};

export type IndexedWord = Word & { id: string; clip: number };

export function indexWords(clips: { words: Word[] }[]): IndexedWord[] {
  const out: IndexedWord[] = [];
  clips.forEach((c, clip) => c.words.forEach((w) => out.push({ ...w, id: `w${out.length}`, clip })));
  return out;
}

const LIGHT_SCENES: SceneType[] = ["orbs", "geometry", "evidence", "bars", "timeline", "arc"];

export function sceneTone(scene: ResolvedScene | undefined): Tone {
  if (!scene) return "video";
  if (scene.type === "broll" || scene.type === "inset") return "video";
  if (scene.type === "card" || scene.type === "spotlight" || scene.type === "cta" || scene.type === "animation")
    return scene.background === "white" ? "light" : "dark";
  if (scene.type === "glow") return "dark";
  if (LIGHT_SCENES.includes(scene.type)) return scene.background && scene.background !== "white" ? "dark" : "light";
  return "video";
}

/** Mono theme: only black and white, so coloured backgrounds become black. */
function monoScene(scene: ResolvedScene): ResolvedScene {
  if (scene.type === "animation" || scene.type === "broll" || scene.type === "inset") return scene;
  // The glow scene is built around a blue light: use the white spotlight instead.
  if (scene.type === "glow") return { ...scene, type: "spotlight", background: "black" };
  // These scenes only exist on white; their accent becomes ink.
  if (["bars", "timeline", "evidence", "arc"].includes(scene.type)) return { ...scene, background: "white" };
  const background = scene.background === "white" ? "white" : "black";
  return { ...scene, background };
}

export function resolvePlan({ plan, clips, assets, aspect, fps = 30, theme = "premium" }: ResolveInput): RenderPlan {
  const { width, height } = FORMATS[aspect] ?? FORMATS["9:16"];
  const words = indexWords(clips);
  const byId = new Map(words.map((w) => [w.id, w]));
  const frame = 1 / fps;

  // 1. A-roll cut list -> output segments
  let cuts = plan.cuts
    .filter((c) => clips[c.clip])
    .map((c) => ({
      ...c,
      in: clamp(c.in, 0, clips[c.clip].duration),
      out: clamp(c.out, 0, clips[c.clip].duration),
    }))
    .filter((c) => c.out - c.in >= 0.2);
  if (cuts.length === 0) cuts = clips.map((c, clip) => ({ clip, in: 0, out: c.duration, zoom: 1, focusY: 0.4 }));

  let cursor = 0;
  const segments = cuts.map((c) => {
    const seg = {
      src: clips[c.clip].src,
      clip: c.clip,
      from: c.in,
      to: c.out,
      start: cursor,
      end: cursor + (c.out - c.in),
      zoom: clamp(c.zoom || 1, 1, 2),
      focusY: clamp(c.focusY ?? 0.4, 0, 1),
    };
    cursor = seg.end;
    return seg;
  });
  const total = Math.max(cursor, 1);

  const mapTime = (clip: number, t: number): number | null => {
    for (const s of segments) if (s.clip === clip && t >= s.from - 0.05 && t <= s.to + 0.05) return clamp(s.start + (t - s.from), s.start, s.end);
    return null;
  };
  const wordOnset = (id?: string) => {
    const w = id ? byId.get(id) : undefined;
    return w ? mapTime(w.clip, w.start) : null;
  };
  const wordEnd = (id?: string) => {
    const w = id ? byId.get(id) : undefined;
    return w ? mapTime(w.clip, w.end) : null;
  };

  // 2. Inserts (full-frame scenes over the A-roll, audio keeps running)
  type Draft = { start: number; end: number; scene: ResolvedScene };
  const drafts: Draft[] = [];
  for (const ins of plan.inserts) {
    // Cut may lead its word by up to 2 frames, never lag it.
    const start = ins.from ? wordOnset(ins.from) : ins.startSec ?? null;
    if (start === null || start === undefined) continue;
    let end = ins.to ? wordEnd(ins.to) : ins.endSec ?? null;
    if (end === null || end === undefined || end <= start) end = start + 1.5;
    const items = ins.scene.items?.map((it, i) => ({
      label: it.label,
      value: it.value,
      t: Math.max(0, (it.at ? wordOnset(it.at) : null) ?? start + 0.25 + i * 0.5),
    }));
    // The worker attaches src/license to broll scenes before resolving.
    const media = ins.scene as SceneSpec & { src?: string; srcFrom?: number; license?: BrollLicense; anim?: ResolvedScene["anim"] };
    const scene: ResolvedScene = { ...ins.scene, items, srcFrom: media.srcFrom ?? ins.scene.clipIn ?? 0, src: media.src, license: media.license, anim: media.anim };
    drafts.push({
      start: Math.max(0, start - 2 * frame),
      end: Math.min(total, end + 0.12),
      scene: theme === "mono" ? monoScene(scene) : scene,
    });
  }
  drafts.sort((a, b) => a.start - b.start);
  const inserts: Draft[] = [];
  for (const d of drafts) {
    const prev = inserts[inserts.length - 1];
    if (prev && d.start < prev.end) prev.end = d.start;
    if (prev && prev.end - prev.start < 0.3) inserts.pop();
    if (d.end - d.start >= 0.3) inserts.push(d);
  }
  for (const ins of inserts) {
    if (ins.scene.type === "inset" && ins.scene.clip !== undefined && clips[ins.scene.clip]) ins.scene.src = clips[ins.scene.clip].src;
  }
  const sceneAt = (t: number) => inserts.find((i) => t >= i.start && t < i.end)?.scene;

  // 3. Captions: each word at its exact onset, hard cut at next unit
  type CapDraft = RenderPlan["captions"][number];
  const caps: CapDraft[] = [];
  for (const c of plan.captions) {
    const mapped = c.words
      .map((id) => ({ id, w: byId.get(id), t: wordOnset(id) }))
      .filter((x): x is { id: string; w: IndexedWord; t: number } => !!x.w && x.t !== null);
    if (mapped.length === 0) continue;
    const heroIdx = c.hero ? mapped.findIndex((m) => m.id === c.hero) : -1;
    const start = mapped[0].t;
    const last = mapped[mapped.length - 1];
    const tone = sceneTone(sceneAt(start + 0.01));
    caps.push({
      start,
      end: (wordEnd(last.id) ?? last.t + 0.3) + 0.6,
      reveal: c.reveal,
      heroFace: c.heroFace ?? plan.heroFacePrimary,
      heroBlue: !!c.heroBlue && tone === "light" && theme !== "mono",
      highlight: !!c.highlight,
      tone,
      position: c.position === "auto" ? autoPosition(sceneAt(start + 0.01)) : c.position,
      words: mapped.map((m, i) => ({
        text: m.w.text,
        t: m.t,
        role: heroIdx < 0 ? "small" : i < heroIdx ? "lead" : i === heroIdx ? "hero" : "trail",
      })),
    });
  }
  caps.sort((a, b) => a.start - b.start);
  for (let i = 0; i < caps.length; i++) {
    const next = caps[i + 1];
    // No blank gap unless the speaker pauses > 0.6 s.
    if (next && next.start - caps[i].end < 0.6) caps[i].end = next.start;
    if (next && caps[i].end > next.start) caps[i].end = next.start;
    caps[i].end = Math.min(caps[i].end, total);
  }

  // 4. Overlays (customer logos / images)
  const overlays = (plan.overlays ?? [])
    .filter((o) => assets[o.assetId])
    .map((o) => ({
      src: assets[o.assetId],
      position: o.position,
      size: clamp(o.size || 0.18, 0.05, 0.6),
      start: clamp(o.startSec ?? 0, 0, total),
      end: clamp(o.endSec ?? total, 0, total),
    }));

  return {
    fps,
    width,
    height,
    durationInFrames: Math.max(1, Math.round(total * fps)),
    accent: theme === "mono" ? "#FFFFFF" : /^#[0-9a-f]{6}$/i.test(plan.accent) ? plan.accent : "#2150F0",
    theme,
    heroFacePrimary: plan.heroFacePrimary,
    captionScale: clamp(plan.captionScale || 1, 0.6, 1.8),
    grain: plan.grain,
    segments: segments.map(({ clip: _clip, ...s }) => s),
    inserts,
    captions: caps.filter((c) => c.end - c.start > 0.05),
    overlays,
  };
}

function autoPosition(scene: ResolvedScene | undefined): RenderPlan["captions"][number]["position"] {
  if (!scene) return "mid";
  // Animations carry their own text: captions move below them.
  if (scene.type === "animation") return "bottom";
  if (scene.type === "card" || scene.type === "cta" || scene.type === "glow") return "center";
  if (scene.type === "broll" || scene.type === "inset") return "center";
  return "upper";
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}
