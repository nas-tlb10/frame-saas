import { NextResponse } from "next/server";
import { apiUser, handle, HttpError, ownedProject } from "@/lib/api";
import { debitCredits } from "@/lib/credits";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

/** Launches the first edit: debits the style price, queues a job. */
export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  if (!project.style) throw new HttpError(400, "Choisissez un style");
  if ((await db.clip.count({ where: { projectId: project.id } })) === 0) throw new HttpError(400, "Ajoutez au moins un clip");
  // A failed first attempt (already refunded) can be relaunched.
  if (await db.version.count({ where: { projectId: project.id, status: { not: "failed" } } })) throw new HttpError(409, "Ce film a déjà été lancé");

  const cost = project.style.costCredits;
  const last = await db.version.findFirst({ where: { projectId: project.id }, orderBy: { number: "desc" } });
  const version = await db.version.create({ data: { projectId: project.id, number: (last?.number ?? 0) + 1, creditsUsed: cost } });
  try {
    await debitCredits(user.id, cost, "generation", `Film « ${project.title} » · ${project.style.name}`, `gen:${version.id}`);
  } catch (err) {
    await db.version.delete({ where: { id: version.id } });
    throw err;
  }
  const job = await db.job.create({ data: { projectId: project.id, versionId: version.id, kind: "generate", credits: cost, message: "En file d'attente" } });
  await db.project.update({ where: { id: project.id }, data: { status: "queued" } });
  return NextResponse.json({ jobId: job.id });
});
