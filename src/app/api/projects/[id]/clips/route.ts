// Streaming upload: the browser sends the raw file body (XHR, for progress).
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextResponse } from "next/server";
import { apiUser, handle, HttpError, ownedProject, probeDuration } from "@/lib/api";
import { db } from "@/lib/db";
import { safeName, storagePath } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

const MAX_BYTES = 4 * 1024 ** 3;
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv|avi|hevc|mts)$/i;

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  const filename = safeName(decodeURIComponent(req.headers.get("x-filename") ?? "clip.mp4"));
  const size = Number(req.headers.get("content-length") ?? 0);
  if (!VIDEO_EXT.test(filename)) throw new HttpError(400, "Format non pris en charge");
  if (size > MAX_BYTES) throw new HttpError(413, "Fichier trop lourd (4 Go max)");
  if (!req.body) throw new HttpError(400, "Fichier vide");

  const count = await db.clip.count({ where: { projectId: project.id } });
  const clip = await db.clip.create({
    data: { projectId: project.id, position: count, filename, path: "", sizeBytes: size },
  });
  const rel = path.join("projects", project.id, "clips", `${clip.id}${path.extname(filename).toLowerCase()}`);
  const abs = storagePath(rel);
  try {
    await mkdir(path.dirname(abs), { recursive: true });
    await pipeline(Readable.fromWeb(req.body as never), createWriteStream(abs));
  } catch (err) {
    await db.clip.delete({ where: { id: clip.id } });
    await rm(abs, { force: true });
    throw err;
  }
  const meta = await probeDuration(abs);
  if (!meta.duration) {
    await db.clip.delete({ where: { id: clip.id } });
    await rm(abs, { force: true });
    throw new HttpError(400, "Vidéo illisible");
  }
  const saved = await db.clip.update({
    where: { id: clip.id },
    data: { path: rel, duration: meta.duration, width: meta.width, height: meta.height },
  });
  await db.project.update({ where: { id: project.id }, data: { updatedAt: new Date() } });
  return NextResponse.json({ id: saved.id, filename: saved.filename, duration: saved.duration, sizeBytes: saved.sizeBytes, width: saved.width, height: saved.height });
});
