"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";

export type ProjectCard = {
  id: string;
  title: string;
  style: string;
  clips: number;
  aspect: string;
  status: "ready" | "rendering" | "draft" | "failed";
  progress: number;
  stage: string;
  poster: string | null;
  duration: number;
  updatedAt: string;
};

const FILTERS = [
  { id: "all", label: "Tous" },
  { id: "ready", label: "Prêts" },
  { id: "rendering", label: "En cours" },
  { id: "draft", label: "Brouillons" },
] as const;

const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function relative(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "à l'instant";
  if (mins < 60) return `il y a ${mins} min`;
  if (mins < 60 * 24) return `il y a ${Math.round(mins / 60)} h`;
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function ProjectGrid({ projects }: { projects: ProjectCard[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const shown = projects.filter((p) => filter === "all" || p.status === filter || (filter === "draft" && p.status === "failed"));
  const count = (id: string) => (id === "all" ? projects.length : projects.filter((p) => p.status === id || (id === "draft" && p.status === "failed")).length);

  return (
    <section aria-label="Mes projets">
      <div className="filter-row">
        <div className="tabs" role="tablist" aria-label="Filtrer les projets">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label} <span className="count">{count(f.id)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="project-grid">
        {shown.map((p) => {
          const href = p.status === "draft" ? `/create?project=${p.id}` : `/projects/${p.id}`;
          return (
            <article className="project-card" key={p.id}>
              <div className="project-thumb">
                {p.poster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.poster} alt={`Aperçu de ${p.title}`} loading="lazy" />
                ) : (
                  <div className="thumb-fallback g2">
                    <b>{p.title}</b>
                  </div>
                )}
                <span className="project-status">
                  {p.status === "ready" && (
                    <span className="pill pill-success">
                      <span className="dot dot-success"></span> Prêt
                    </span>
                  )}
                  {p.status === "rendering" && (
                    <span className="pill pill-warning">
                      <span className="dot dot-warning"></span> Rendu
                    </span>
                  )}
                  {p.status === "draft" && <span className="pill">Brouillon</span>}
                  {p.status === "failed" && <span className="pill pill-danger">Échec</span>}
                </span>
                <span className="project-duration">{fmtDur(p.duration)}</span>
                <span className="project-format">{p.aspect}</span>
                <Link className="project-open" href={href}>
                  <span>
                    <Icon name={p.status === "rendering" ? "loader" : p.status === "draft" ? "arrow-right" : "play"} />
                    {p.status === "rendering" ? " Suivre le rendu" : p.status === "draft" ? " Reprendre" : " Ouvrir le studio"}
                  </span>
                </Link>
              </div>
              <div className="project-body">
                <div className="project-title-row">
                  <Link className="project-title" href={href}>
                    {p.title}
                  </Link>
                </div>
                <div className="project-meta">
                  <span>{p.style}</span>
                  <span className="sep">·</span>
                  <span>
                    {p.clips} clip{p.clips > 1 ? "s" : ""}
                  </span>
                  <span className="sep">·</span>
                  <span>{relative(p.updatedAt)}</span>
                </div>
                {p.status === "rendering" && (
                  <div className="project-progress">
                    <div className="row">
                      <span>{p.stage || "En file d'attente"}</span>
                      <span>{p.progress} %</span>
                    </div>
                    <div className="usage-track">
                      <i style={{ width: `${p.progress}%` }}></i>
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })}

        <Link className="new-project-card" href="/create">
          <span className="plus">
            <Icon name="plus" />
          </span>
          <b>Nouveau film</b>
          <small>Importez vos clips et choisissez un style</small>
        </Link>
      </div>
    </section>
  );
}
