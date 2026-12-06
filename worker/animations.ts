// Loads the animation skills (animations/<name>/) for the director and the
// render: anim.json for the engine, SKILL.md "Spec" and "Taste" for the prompt.
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { animDuration, animTone, buildSpec, type AnimMeta } from "../shared/animations";
import type { DirectorPlan, ResolvedScene } from "../shared/plan";

type Animation = { meta: AnimMeta; spec: string; taste: string };

const dir = path.resolve("animations");
let cache: Promise<Animation[]> | null = null;

function section(md: string, title: string) {
  const m = md.match(new RegExp(`^## ${title}\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, "m"));
  return m ? m[1].trim() : "";
}

export function loadAnimations() {
  cache ??= (async () => {
    const out: Animation[] = [];
    for (const name of await readdir(dir).catch(() => [] as string[])) {
      if (!(await stat(path.join(dir, name))).isDirectory()) continue;
      const meta = JSON.parse(await readFile(path.join(dir, name, "anim.json"), "utf8")) as AnimMeta;
      const md = await readFile(path.join(dir, name, "SKILL.md"), "utf8");
      out.push({ meta, spec: section(md, "Spec"), taste: section(md, "Taste") });
    }
    return out;
  })();
  return cache;
}

/** Prompt section describing every animation skill to the director. */
export async function animationsContract() {
  const list = await loadAnimations();
  if (!list.length) return "";
  const parts = list.map(
    (a) => `### "${a.meta.name}" — ${a.meta.label}, about ${typeof a.meta.duration === "number" ? a.meta.duration : 4} s
Use when: ${a.meta.use}
${a.spec}
${a.taste ? `Taste:\n${a.taste}` : ""}`,
  );
  return `
## Animation skills (scene type "animation")
Ready-made full-frame motion graphics. Set "type": "animation", "animation": the
name, and "specJson": the spec below as a JSON STRING. Ignore "hold", "out" and
"template" keys. Rules:
- Use one only when the speech clearly matches its "Use when"; 0-2 per video.
- Anchor from/to on words spanning about the animation's length (it plays up
  to 1.6x faster when shorter). Captions move below it automatically.
- Never invent data: numbers, names and minutes come from the speech or the
  customer instructions. When a required value is missing, choose another scene.
- Text inside the spec is in the spoken language.
- Always give a "fallback" scene.

${parts.join("\n\n")}
`;
}

/** Validates an animation insert and attaches what the renderer needs. */
export async function prepareAnimation(scene: DirectorPlan["inserts"][number]["scene"] & { anim?: ResolvedScene["anim"] }) {
  const list = await loadAnimations();
  const found = list.find((a) => a.meta.name === scene.animation);
  if (!found) return `animation inconnue "${scene.animation}"`;
  let raw: unknown = {};
  try {
    raw = scene.specJson ? JSON.parse(scene.specJson) : {};
  } catch {
    return "specJson illisible";
  }
  const built = buildSpec(found.meta, raw);
  if ("error" in built) return built.error;
  scene.anim = { name: found.meta.name, engine: found.meta.engine, spec: built.spec, duration: animDuration(found.meta, built.spec) };
  scene.background = animTone(found.meta, built.spec) === "light" ? "white" : "black";
  return null;
}
