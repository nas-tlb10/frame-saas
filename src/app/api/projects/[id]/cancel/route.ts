import { NextResponse } from "next/server";
import { apiUser, handle, HttpError, ownedProject } from "@/lib/api";
import { grantCredits } from "@/lib/credits";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  const job = await db.job.findFirst({ where: { projectId: project.id, status: { in: ["queued", "running"] } } });
  if (!job) throw new HttpError(404, "Aucun rendu en cours");

  if (job.status === "queued") {
    // Not picked up yet: cancel and refund here.
    const claimed = await db.job.updateMany({ where: { id: job.id, status: "queued" }, data: { status: "canceled", finishedAt: new Date() } });
    if (claimed.count) {
      await db.version.update({ where: { id: job.versionId }, data: { status: "failed" } });
      try {
        await grantCredits(user.id, job.credits, "refund", "Rendu annulé — remboursement", `refund:${job.id}`);
      } catch {
        /* already refunded */
      }
      const ready = await db.version.count({ where: { projectId: project.id, status: "ready" } });
      await db.project.update({ where: { id: project.id }, data: { status: ready ? "ready" : "draft" } });
      return NextResponse.json({ ok: true });
    }
  }
  // Running: the worker stops at the next stage and refunds.
  await db.job.update({ where: { id: job.id }, data: { status: "canceled" } });
  return NextResponse.json({ ok: true });
});
