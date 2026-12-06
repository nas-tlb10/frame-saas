import { NextResponse } from "next/server";
import { apiUser, handle, ownedProject } from "@/lib/api";
import { db } from "@/lib/db";
import { mediaHref } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const user = await apiUser();
  const project = await ownedProject((await params).id, user.id);
  const job = await db.job.findFirst({ where: { projectId: project.id }, orderBy: { createdAt: "desc" } });
  const versions = await db.version.findMany({ where: { projectId: project.id }, orderBy: { number: "desc" } });
  const fresh = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  return NextResponse.json({
    credits: fresh.credits,
    job: job && {
      id: job.id,
      kind: job.kind,
      status: job.status,
      stage: job.stage,
      progress: job.progress,
      message: job.message,
      error: job.error,
      versionId: job.versionId,
      startedAt: job.startedAt,
    },
    versions: versions.map((v) => ({
      id: v.id,
      number: v.number,
      status: v.status,
      instruction: v.instruction,
      summary: v.summary,
      duration: v.duration,
      video: mediaHref(v.videoPath),
      poster: mediaHref(v.posterPath),
      createdAt: v.createdAt,
    })),
  });
});
