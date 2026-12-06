import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { db } from "@/lib/db";
import { shellData } from "@/lib/shell";
import { Wizard } from "./Wizard";

export const metadata = { title: "Nouveau film" };
export const dynamic = "force-dynamic";

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const { user, projectCount, shellUser } = await shellData();
  const { project: projectId } = await searchParams;
  const styles = await db.style.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });

  let draft = null;
  if (projectId) {
    const p = await db.project.findFirst({ where: { id: projectId, userId: user.id }, include: { clips: { orderBy: { position: "asc" } } } });
    if (p && p.status !== "draft") redirect(`/projects/${p.id}`);
    if (p)
      draft = {
        id: p.id,
        title: p.title,
        styleId: p.styleId,
        aspect: p.aspect,
        brief: p.brief,
        clips: p.clips.map((c) => ({ id: c.id, filename: c.filename, duration: c.duration, sizeBytes: c.sizeBytes, width: c.width, height: c.height })),
      };
  }

  return (
    <AppShell user={shellUser} projectCount={projectCount} crumbs={[{ label: "Projets", href: "/app" }, { label: "Nouveau film" }]}>
      <Wizard
        credits={user.credits}
        draft={draft}
        styles={styles.map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          tagline: s.tagline,
          description: s.description,
          costCredits: s.costCredits,
          revisionCost: s.revisionCost,
          aspects: s.aspects.split(","),
          swatch: s.swatch,
        }))}
      />
    </AppShell>
  );
}
