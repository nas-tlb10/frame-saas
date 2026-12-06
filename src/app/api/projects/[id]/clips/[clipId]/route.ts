import { rm } from "node:fs/promises";
import { NextResponse } from "next/server";
import { apiUser, handle, HttpError, ownedProject } from "@/lib/api";
import { db } from "@/lib/db";
import { storagePath } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string; clipId: string }> };

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { id, clipId } = await params;
  const user = await apiUser();
  const project = await ownedProject(id, user.id);
  if (project.status !== "draft") throw new HttpError(409, "Les clips d'un film déjà lancé ne peuvent plus être retirés");
  const clip = await db.clip.findFirst({ where: { id: clipId, projectId: project.id } });
  if (!clip) throw new HttpError(404, "Clip introuvable");
  await db.clip.delete({ where: { id: clip.id } });
  if (clip.path) await rm(storagePath(clip.path), { force: true });
  // Keep positions contiguous.
  const rest = await db.clip.findMany({ where: { projectId: project.id }, orderBy: { position: "asc" } });
  await Promise.all(rest.map((c, i) => db.clip.update({ where: { id: c.id }, data: { position: i } })));
  return NextResponse.json({ ok: true });
});
