import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { db } from "@/lib/db";
import { shellData } from "@/lib/shell";
import { mediaHref } from "@/lib/storage";
import { ProjectGrid, type ProjectCard } from "./ProjectGrid";

export const metadata = { title: "Projets" };
export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const { user, projectCount, shellUser } = await shellData();
  const projects = await db.project.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      style: true,
      _count: { select: { clips: true } },
      versions: { where: { status: "ready" }, orderBy: { number: "desc" }, take: 1 },
      jobs: { where: { status: { in: ["queued", "running"] } }, take: 1 },
    },
  });
  const recent = await db.creditTransaction.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5 });

  const cards: ProjectCard[] = projects.map((p) => ({
    id: p.id,
    title: p.title,
    style: p.style?.name ?? "—",
    clips: p._count.clips,
    aspect: p.aspect,
    status: p.jobs.length ? "rendering" : p.versions.length ? "ready" : p.status === "failed" ? "failed" : "draft",
    progress: p.jobs[0]?.progress ?? 0,
    stage: p.jobs[0]?.message ?? "",
    poster: mediaHref(p.versions[0]?.posterPath),
    duration: p.versions[0]?.duration ?? 0,
    updatedAt: p.updatedAt.toISOString(),
  }));

  const ready = cards.filter((c) => c.status === "ready").length;
  const rendering = cards.filter((c) => c.status === "rendering").length;
  const firstName = user.name.split(" ")[0];

  return (
    <AppShell user={shellUser} projectCount={projectCount} crumbs={[{ label: "Projets" }]}>
      <div className="page-head">
        <div>
          <h1>Bonjour, {firstName}.</h1>
          <p>
            {cards.length === 0
              ? "Importez vos premiers clips : le montage se fait tout seul."
              : `${ready} film${ready > 1 ? "s" : ""} prêt${ready > 1 ? "s" : ""}${rendering ? `, ${rendering} rendu${rendering > 1 ? "s" : ""} en cours` : ""}.`}
          </p>
        </div>
        <div className="page-head-actions">
          <Link className="btn btn-primary" href="/create">
            <Icon name="sparkles" />
            Nouveau film
          </Link>
        </div>
      </div>

      <div className="dash-grid">
        <ProjectGrid projects={cards} />

        <aside className="dash-rail" aria-label="Solde et activité">
          <div className="rail-card rail-plan">
            <div className="rail-head">
              <span className="plan-name">
                <Icon name="zap" /> Crédits
              </span>
              <Link className="btn-link" href="/credits">
                Historique
              </Link>
            </div>
            <div className="balance">
              <b>{user.credits}</b>
              <span>crédits restants</span>
            </div>
            <div className="rail-meta">
              <span>≈ {Math.floor(user.credits / 30)} film(s) Premium</span>
            </div>
            <Link className="btn btn-primary btn-block" href="/credits">
              Recharger des crédits
            </Link>
          </div>

          <div className="rail-card">
            <div className="rail-head">
              <b>Activité récente</b>
              <Icon name="history" />
            </div>
            <div className="activity-list">
              {recent.length === 0 && <p className="meta">Aucune activité pour l&apos;instant.</p>}
              {recent.map((t) => (
                <div className="activity-item" key={t.id}>
                  <span className={`activity-dot${t.amount > 0 ? " ok" : ""}`}>
                    <Icon name={t.amount > 0 ? "zap" : "sparkles"} />
                  </span>
                  <div className="activity-body">
                    <p>
                      {t.label} · <b>{t.amount > 0 ? "+" : "−"}{Math.abs(t.amount)} cr</b>
                    </p>
                    <time>{t.createdAt.toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
