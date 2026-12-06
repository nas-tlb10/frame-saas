import { rm } from "node:fs/promises";
import { NextResponse } from "next/server";
import { apiUser, handle, HttpError, ownedProject } from "@/lib/api";
import { db } from "@/lib/db";
import { storagePath } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  const body = await req.json();
  const data: { title?: string; brief?: string; styleId?: string; aspect?: string } = {};
  if (typeof body.title === "string") data.title = body.title.slice(0, 120) || "Sans titre";
  if (typeof body.brief === "string") data.brief = body.brief.slice(0, 4000);
  if (typeof body.styleId === "string") {
    const style = await db.style.findFirst({ where: { id: body.styleId, active: true } });
    if (!style) throw new HttpError(400, "Style inconnu");
    data.styleId = style.id;
    if (!style.aspects.split(",").includes(project.aspect)) data.aspect = style.aspects.split(",")[0];
  }
  if (typeof body.aspect === "string") data.aspect = body.aspect;
  await db.project.update({ where: { id: project.id }, data });
  return NextResponse.json({ ok: true });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  const running = await db.job.count({ where: { projectId: project.id, status: { in: ["queued", "running"] } } });
  if (running) throw new HttpError(409, "Un rendu est en cours sur ce projet");
  await db.project.delete({ where: { id: project.id } });
  await rm(storagePath(`projects/${project.id}`), { recursive: true, force: true });
  return NextResponse.json({ ok: true });
});
