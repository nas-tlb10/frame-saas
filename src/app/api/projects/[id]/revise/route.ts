import { NextResponse } from "next/server";
import { apiUser, handle, HttpError, ownedProject } from "@/lib/api";
import { debitCredits } from "@/lib/credits";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

/** "Change this…": a new full version directed from the previous one. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  if (!project.style) throw new HttpError(400, "Aucun style");
  const body = await req.json();
  const instruction = String(body.instruction ?? "").trim().slice(0, 2000);
  if (!instruction) throw new HttpError(400, "Décrivez ce que vous voulez changer");
  if (await db.job.count({ where: { projectId: project.id, status: { in: ["queued", "running"] } } })) throw new HttpError(409, "Un rendu est déjà en cours");
  const ready = await db.version.findFirst({ where: { projectId: project.id, status: "ready" }, orderBy: { number: "desc" } });
  if (!ready) throw new HttpError(409, "Aucune version prête à modifier");

  const last = await db.version.findFirst({ where: { projectId: project.id }, orderBy: { number: "desc" } });
  const cost = project.style.revisionCost;
  const version = await db.version.create({ data: { projectId: project.id, number: (last?.number ?? 0) + 1, instruction, creditsUsed: cost } });
  try {
    await debitCredits(user.id, cost, "revision", `V${version.number} · « ${project.title} »`, `rev:${version.id}`);
  } catch (err) {
    await db.version.delete({ where: { id: version.id } });
    throw err;
  }
  const job = await db.job.create({ data: { projectId: project.id, versionId: version.id, kind: "revise", credits: cost, message: "En file d'attente" } });
  return NextResponse.json({ jobId: job.id, version: version.number });
});
