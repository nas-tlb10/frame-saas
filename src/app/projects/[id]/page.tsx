import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { mediaHref } from "@/lib/storage";
import { Studio, type StudioVersion } from "./Studio";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const p = await db.project.findUnique({ where: { id: (await params).id }, select: { title: true } });
  return { title: p?.title ?? "Studio" };
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const project = await db.project.findFirst({
    where: { id: (await params).id, userId: user.id },
    include: { style: true, versions: { orderBy: { number: "asc" } }, _count: { select: { clips: true } } },
  });
  if (!project) notFound();
  const job = await db.job.findFirst({ where: { projectId: project.id }, orderBy: { createdAt: "desc" } });

  const versions: StudioVersion[] = project.versions.map((v) => {
    let scenes: { t: number; label: string; thumb: string | null }[] = [];
    if (v.plan) {
      const plan = JSON.parse(v.plan) as { scenes?: { t: number; label: string; thumb: string }[] };
      scenes = (plan.scenes ?? []).map((s) => ({ ...s, thumb: mediaHref(s.thumb) }));
    }
    return {
      id: v.id,
      number: v.number,
      status: v.status,
      instruction: v.instruction,
      summary: v.summary,
      duration: v.duration,
      video: mediaHref(v.videoPath),
      poster: mediaHref(v.posterPath),
      createdAt: v.createdAt.toISOString(),
      creditsUsed: v.creditsUsed,
      scenes,
    };
  });

  return (
    <Studio
      project={{
        id: project.id,
        title: project.title,
        aspect: project.aspect,
        clips: project._count.clips,
        styleName: project.style?.name ?? "—",
        costCredits: project.style?.costCredits ?? 0,
        revisionCost: project.style?.revisionCost ?? 0,
      }}
      user={{ name: user.name, credits: user.credits }}
      versions={versions}
      initialJob={
        job && { id: job.id, kind: job.kind, status: job.status, stage: job.stage, progress: job.progress, message: job.message, error: job.error, versionId: job.versionId }
      }
    />
  );
}
