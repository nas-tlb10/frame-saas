import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Job, PrismaClient } from "@prisma/client";
import { resolvePlan, type DirectorPlan, type RenderPlan, type SceneType, type Word } from "../shared/plan";
import { prepareAnimation } from "./animations";
import { brollEnabled, findBroll } from "./broll";
import { direct, transcribeWithGemini, type DirectorClip } from "./director";
import { extractWav, frameAt, normalize, probe, proxy, silentWav } from "./ffmpeg";
import { mediaUrl } from "./media-server";
import { storagePath } from "./paths";
import { renderPlan } from "./render";
import { transcribeWords } from "./whisper";

class Canceled extends Error {}

export type StoredPlan = {
  director: DirectorPlan;
  render: RenderPlan;
  scenes: { t: number; label: string; thumb: string }[];
};

const SCENE_LABELS: Record<string, string> = {
  broll: "B-roll",
  card: "Carte",
  orbs: "Diagramme",
  geometry: "Géométrie",
  spotlight: "Illustration",
  evidence: "Source",
  bars: "Données",
  timeline: "Chronologie",
  glow: "Ambiance",
  inset: "Encart",
  arc: "Transition",
  cta: "Appel à l'action",
  animation: "Animation",
};

const derived = (clipPath: string, suffix: string) => clipPath.replace(/\.[^./\\]+$/, "") + suffix;

export async function processJob(db: PrismaClient, job: Job) {
  const log = (message: string) => db.job.update({ where: { id: job.id }, data: { message } });
  const stage = async (s: string, progress: number, message: string) => {
    const current = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    if (current.status === "canceled") throw new Canceled("Rendu annulé");
    await db.job.update({ where: { id: job.id }, data: { stage: s, progress, message } });
    console.log(`[job ${job.id.slice(-6)}] ${s} ${progress}% — ${message}`);
  };

  const project = await db.project.findUniqueOrThrow({
    where: { id: job.projectId },
    include: { style: true, clips: { orderBy: { position: "asc" } }, assets: true },
  });
  const version = await db.version.findUniqueOrThrow({ where: { id: job.versionId } });
  if (!project.style) throw new Error("Aucun style choisi");
  const style = project.style;

  await db.version.update({ where: { id: version.id }, data: { status: "processing" } });
  await db.project.update({ where: { id: project.id }, data: { status: "processing" } });

  /* 1. Analyse: normalise, proxy, probe */
  await stage("analyze", 3, "Analyse des rushes");
  for (const [i, clip] of project.clips.entries()) {
    const norm = derived(clip.path, ".norm.mp4");
    if (!existsSync(storagePath(norm))) {
      await log(`Préparation du rush ${i + 1}/${project.clips.length}`);
      await normalize(storagePath(clip.path), storagePath(norm));
      await proxy(storagePath(norm), storagePath(derived(clip.path, ".proxy.mp4")));
      const p = await probe(storagePath(norm));
      await db.clip.update({ where: { id: clip.id }, data: { duration: p.duration, width: p.width, height: p.height, fps: p.fps, hasAudio: p.hasAudio } });
    }
  }
  const clips = await db.clip.findMany({ where: { projectId: project.id }, orderBy: { position: "asc" } });

  /* 2. Word-level transcription */
  await stage("transcribe", 15, "Transcription mot à mot");
  for (const [i, clip] of clips.entries()) {
    if (clip.transcript) continue;
    await log(`Transcription du rush ${i + 1}/${clips.length}`);
    const wav = derived(clip.path, ".wav");
    let words: Word[] = [];
    let language = "auto";
    if (clip.hasAudio) {
      await extractWav(storagePath(derived(clip.path, ".norm.mp4")), storagePath(wav));
      try {
        ({ words, language } = await transcribeWords(storagePath(wav)));
      } catch (err) {
        console.warn("whisper a échoué, repli Gemini :", err);
        words = await transcribeWithGemini(storagePath(derived(clip.path, ".proxy.mp4")));
      }
    } else {
      await silentWav(clip.duration, storagePath(wav));
    }
    await db.clip.update({ where: { id: clip.id }, data: { transcript: JSON.stringify(words), language } });
    clip.transcript = JSON.stringify(words);
  }

  const directorClips: DirectorClip[] = clips.map((c, index) => ({
    index,
    filename: c.filename,
    duration: c.duration,
    width: c.width,
    height: c.height,
    words: JSON.parse(c.transcript ?? "[]"),
    language: c.language ?? undefined,
    proxyPath: storagePath(derived(c.path, ".proxy.mp4")),
  }));

  /* 3. Direction */
  await stage("direct", 32, job.kind === "revise" ? "Le directeur applique votre demande" : "Le directeur construit le montage");
  let revision;
  if (job.kind === "revise") {
    const previous = await db.version.findFirst({
      where: { projectId: project.id, status: "ready", number: { lt: version.number } },
      orderBy: { number: "desc" },
    });
    if (!previous?.plan) throw new Error("Aucune version précédente à modifier");
    const prevPlan = JSON.parse(previous.plan) as StoredPlan;
    const history = (
      await db.version.findMany({ where: { projectId: project.id, number: { lt: version.number }, instruction: { not: "" } }, orderBy: { number: "asc" } })
    ).map((v) => v.instruction);
    revision = { instruction: version.instruction, previous: prevPlan.director, resolved: prevPlan.render, history };
  }
  const director = await direct(
    {
      style: { name: style.name, skillMarkdown: style.skillMarkdown, references: style.references },
      title: project.title,
      brief: project.brief,
      aspect: project.aspect,
      clips: directorClips,
      assets: project.assets.map((a) => ({ id: a.id, filename: a.filename, mime: a.mime })),
      brollAvailable: brollEnabled(),
      revision,
    },
    (m) => void log(m),
  );

  /* 4. Licensed B-roll */
  await stage("broll", 55, "Recherche de B-roll sous licence");
  const usedIds = new Set<string>();
  for (const [n, ins] of director.inserts.entries()) {
    const scene = ins.scene as typeof ins.scene & { src?: string; license?: unknown };
    if (scene.type !== "broll") continue;
    // Reuse footage already found for an unchanged shot in a revision.
    if (scene.src) continue;
    let found = null;
    if (brollEnabled()) {
      const rel = path.join("projects", project.id, "broll", `v${version.number}-${n}.mp4`);
      try {
        found = await findBroll(scene, { aspect: project.aspect, destAbs: storagePath(rel), destRel: rel, minDuration: 3, usedIds });
      } catch (err) {
        console.warn("B-roll introuvable :", err);
      }
    }
    if (found) {
      scene.src = found.file; // relative, converted to URL below
      scene.license = found.license;
    } else {
      scene.type = designedFallback(ins.fallback);
      scene.background ??= "blue";
    }
  }

  // Animation skills: validate each spec like the skill's build.py; else fallback.
  for (const ins of director.inserts) {
    if (ins.scene.type !== "animation") continue;
    const problem = await prepareAnimation(ins.scene);
    if (problem) {
      console.warn(`animation "${ins.scene.animation}" écartée : ${problem}`);
      ins.scene.type = designedFallback(ins.fallback);
      ins.scene.background = "blue";
    }
  }

  /* 5. Resolve + render */
  const assets: Record<string, string> = Object.fromEntries(project.assets.map((a) => [a.id, mediaUrl(a.path)]));
  const forRender = structuredClone(director);
  for (const ins of forRender.inserts) {
    const s = ins.scene as typeof ins.scene & { src?: string };
    if (s.src) s.src = mediaUrl(s.src);
  }
  const plan = resolvePlan({
    plan: forRender,
    clips: clips.map((c, i) => ({ duration: c.duration, src: mediaUrl(derived(c.path, ".norm.mp4")), words: directorClips[i].words })),
    assets,
    aspect: project.aspect,
    theme: style.theme === "mono" ? "mono" : "premium",
  });
  const music = pickMusic(style.renderer);
  if (music) plan.music = { src: mediaUrl(music), volume: 0.09 };

  const outRel = path.join("projects", project.id, "versions", `v${version.number}.mp4`);
  await stage("render", 62, "Rendu de la vidéo");
  let lastPct = -1;
  await renderPlan({
    composition: style.renderer,
    plan,
    output: storagePath(outRel),
    onProgress: (p) => {
      const pct = 62 + Math.round(p * 34);
      if (pct !== lastPct) {
        lastPct = pct;
        void db.job.update({ where: { id: job.id }, data: { progress: pct, message: `Rendu ${Math.round(p * 100)} %` } });
      }
    },
  });

  /* 6. Poster + scene thumbnails */
  await stage("finalize", 97, "Finalisation");
  const total = plan.durationInFrames / plan.fps;
  const posterRel = path.join("projects", project.id, "versions", `v${version.number}.jpg`);
  await frameAt(storagePath(outRel), Math.min(1, total / 2), storagePath(posterRel), 720);
  const beats = [0, ...plan.inserts.map((i) => i.start), ...plan.segments.map((s) => s.start)]
    .sort((a, b) => a - b)
    .filter((t, i, arr) => i === 0 || t - arr[i - 1] > 1.5)
    .slice(0, 10);
  const scenes: StoredPlan["scenes"] = [];
  for (const [i, t] of beats.entries()) {
    const thumbRel = path.join("projects", project.id, "versions", `v${version.number}-s${i}.jpg`);
    await frameAt(storagePath(outRel), Math.min(t + 0.35, total - 0.1), storagePath(thumbRel));
    const ins = plan.inserts.find((x) => t >= x.start - 0.01 && t < x.end);
    scenes.push({ t, label: ins ? SCENE_LABELS[ins.scene.type] ?? "Plan" : "Face caméra", thumb: thumbRel });
  }

  const stored: StoredPlan = { director, render: plan, scenes };
  await db.version.update({
    where: { id: version.id },
    data: {
      status: "ready",
      plan: JSON.stringify(stored),
      summary: director.summary,
      videoPath: outRel,
      posterPath: posterRel,
      duration: total,
    },
  });
  await db.project.update({ where: { id: project.id }, data: { status: "ready" } });
  await db.job.update({ where: { id: job.id }, data: { status: "done", stage: "done", progress: 100, message: "Prêt", finishedAt: new Date() } });
}

/** A fallback that needs no external asset. */
function designedFallback(type: SceneType): SceneType {
  return type === "broll" || type === "inset" || type === "animation" ? "card" : type;
}

function pickMusic(renderer: string): string | null {
  const rel = path.join("library", "music", renderer);
  const dir = storagePath(rel);
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => /\.(mp3|wav)$/i.test(f));
  if (!files.length) return null;
  return path.join(rel, files[Math.floor(Math.random() * files.length)]);
}

export async function failJob(db: PrismaClient, job: Job, err: unknown) {
  const canceled = err instanceof Canceled;
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[job ${job.id.slice(-6)}] ${canceled ? "annulé" : "échec"} :`, message);
  await db.job.update({
    where: { id: job.id },
    data: { status: canceled ? "canceled" : "failed", error: canceled ? null : message.slice(0, 1000), finishedAt: new Date() },
  });
  await db.version.update({ where: { id: job.versionId }, data: { status: "failed" } });
  await refund(db, job, canceled ? "Rendu annulé — remboursement" : "Échec du rendu — remboursement");
  const ready = await db.version.count({ where: { projectId: job.projectId, status: "ready" } });
  await db.project.update({ where: { id: job.projectId }, data: { status: ready ? "ready" : canceled ? "draft" : "failed" } });
}

export async function refund(db: PrismaClient, job: Job, label: string) {
  if (job.credits <= 0) return;
  const project = await db.project.findUniqueOrThrow({ where: { id: job.projectId } });
  try {
    await db.$transaction([
      db.creditTransaction.create({ data: { userId: project.userId, amount: job.credits, kind: "refund", label, reference: `refund:${job.id}` } }),
      db.user.update({ where: { id: project.userId }, data: { credits: { increment: job.credits } } }),
    ]);
  } catch {
    // Unique reference: already refunded.
  }
}
