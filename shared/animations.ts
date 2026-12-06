// Animation skills (animations/<name>/): self-contained HTML templates
// (GSAP or three.js) that the director can drop in as full-frame inserts.

export type AnimMeta = {
  name: string;
  label: string;
  /** When the director should use it (English, goes into the prompt) */
  use: string;
  engine: "gsap" | "three";
  /** Seconds, or "steps" for the minimalistic-graphics formula */
  duration: number | "steps";
  tone: "light" | "dark";
  /** Spec key that flips the tone (graph "dark", minimal "light") */
  invertKey?: string;
  defaults: Record<string, unknown>;
  required: string[];
};

export function animDuration(meta: AnimMeta, spec: Record<string, unknown>) {
  if (meta.duration === "steps") {
    // Same formula as minimalistic-graphics/build.py
    const n = Number(spec.steps) || 5;
    const step = Math.min(0.5, Math.max(0.3, 1.6 / (n - 1)));
    return 0.42 + step * (n - 2) + 0.58 + 1.6;
  }
  return meta.duration;
}

export function animTone(meta: AnimMeta, spec: Record<string, unknown>): "light" | "dark" {
  const flipped = meta.invertKey ? !!spec[meta.invertKey] : false;
  return flipped ? (meta.tone === "light" ? "dark" : "light") : meta.tone;
}

/** Fills defaults and checks required keys, like each skill's build.py check(). */
export function buildSpec(meta: AnimMeta, raw: unknown): { spec: Record<string, unknown> } | { error: string } {
  const given = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const spec: Record<string, unknown> = { ...meta.defaults, ...given };
  for (const key of meta.required) if (spec[key] === null || spec[key] === undefined || spec[key] === "") return { error: `"${key}" manquant` };
  if (meta.name === "graph") {
    const v = spec.values;
    if (!Array.isArray(v) || v.length < 2 || !v.every((x) => typeof x === "number" && x >= 0) || Math.max(...(v as number[])) <= 0) return { error: "values invalides" };
  }
  if (meta.name === "breakdown") {
    const l = spec.labels;
    if (!Array.isArray(l) || l.length !== 6) return { error: "labels: 6 entrées requises" };
  }
  if (meta.name === "minimalistic-graphics") {
    const n = Number(spec.steps);
    spec.steps = Number.isInteger(n) && n >= 3 && n <= 7 ? n : 5;
    if (!Array.isArray(spec.lines) || spec.lines.length < 1 || spec.lines.length > 2) return { error: "lines: 1 ou 2 lignes" };
  }
  if (meta.name === "map-route") spec.places = [...((spec.places as string[]) ?? []), "", "", "", "", ""].slice(0, 5);
  for (const key of ["accent"]) if (typeof spec[key] === "string" && !/^#[0-9a-f]{6}$/i.test(spec[key] as string)) spec[key] = meta.defaults[key];
  return { spec };
}
