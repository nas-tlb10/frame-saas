"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CreditsPopover, initials } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/Toast";

export type StudioVersion = {
  id: string;
  number: number;
  status: string;
  instruction: string;
  summary: string;
  duration: number;
  video: string | null;
  poster: string | null;
  createdAt: string;
  creditsUsed: number;
  scenes: { t: number; label: string; thumb: string | null }[];
};

type Job = { id: string; kind: string; status: string; stage: string; progress: number; message: string; error: string | null; versionId: string } | null;

type Project = { id: string; title: string; aspect: string; clips: number; styleName: string; costCredits: number; revisionCost: number };

const STAGES = [
  { id: "analyze", title: "Analyse des clips", sub: "Normalisation, cadrage, son" },
  { id: "transcribe", title: "Transcription mot à mot", sub: "Chaque mot avec son horodatage" },
  { id: "direct", title: "Direction du montage", sub: "Découpage, mots héros, scènes" },
  { id: "broll", title: "B-roll sous licence", sub: "Recherche et validation des plans" },
  { id: "render", title: "Rendu", sub: "Animations, sous-titres, étalonnage" },
  { id: "finalize", title: "Finalisation", sub: "Aperçu et vignettes" },
];

const ASPECT_RATIO: Record<string, string> = { "9:16": "9 / 16", "16:9": "16 / 9", "1:1": "1 / 1" };
const active = (j: Job) => !!j && (j.status === "queued" || j.status === "running");
const fmtTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const fmtDate = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Studio({ project, user, versions, initialJob }: { project: Project; user: { name: string; credits: number }; versions: StudioVersion[]; initialJob: Job }) {
  const router = useRouter();
  const toast = useToast();
  const [job, setJob] = useState<Job>(initialJob);
  const [credits, setCredits] = useState(user.credits);
  const ready = versions.filter((v) => v.status === "ready");
  const [selected, setSelected] = useState<number | null>(ready.at(-1)?.number ?? null);
  const current = versions.find((v) => v.number === selected) ?? ready.at(-1) ?? null;

  // Poll while a job runs; refresh server data when it ends.
  useEffect(() => {
    if (!active(job)) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/projects/${project.id}/status`);
      if (!res.ok) return;
      const body = await res.json();
      setCredits(body.credits);
      setJob(body.job);
      if (!active(body.job)) {
        if (body.job?.status === "done") {
          const v = body.versions.find((x: { id: string }) => x.id === body.job.versionId);
          if (v) setSelected(v.number);
          toast({ title: `V${v?.number ?? ""} prête`, message: "Le nouvel aperçu est affiché." });
        } else if (body.job?.status === "failed") {
          toast({ title: "Le rendu a échoué", message: "Vos crédits ont été remboursés.", tone: "warning" });
        }
        router.refresh();
      }
    }, 2000);
    return () => clearInterval(t);
  }, [job, project.id, router, toast]);

  if (!ready.length) return <Generating project={project} credits={credits} job={job} onJob={setJob} />;

  return (
    <StudioView
      project={project}
      userName={user.name}
      credits={credits}
      versions={versions}
      current={current!}
      onSelect={setSelected}
      job={job}
      onJob={(j, c) => {
        setJob(j);
        if (c !== undefined) setCredits(c);
      }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Waiting screen                                                             */
/* -------------------------------------------------------------------------- */

function Generating({ project, credits, job, onJob }: { project: Project; credits: number; job: Job; onJob: (j: Job) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const stageIndex = Math.max(0, STAGES.findIndex((s) => s.id === job?.stage));
  const failed = job?.status === "failed" || job?.status === "canceled";
  const progress = job?.progress ?? 0;

  const relaunch = async () => {
    setBusy(true);
    const res = await fetch(`/api/projects/${project.id}/generate`, { method: "POST" });
    const body = await res.json();
    setBusy(false);
    if (!res.ok) return toast({ title: "Relance impossible", message: body.error, tone: "warning" });
    onJob({ id: body.jobId, kind: "generate", status: "queued", stage: "queued", progress: 0, message: "En file d'attente", error: null, versionId: "" });
  };

  const cancel = async () => {
    setCancelOpen(false);
    await fetch(`/api/projects/${project.id}/cancel`, { method: "POST" });
    toast({ title: "Rendu annulé", message: "Vos crédits sont remboursés." });
    router.push("/app");
  };

  return (
    <div className="gen-body" style={{ minHeight: "100vh" }}>
      <header className="gen-topbar">
        <div className="left">
          <Link className="brand" href="/app" aria-label="Retour aux projets">
            <span className="brand-mark sm" aria-hidden="true"></span>
            Frame
          </Link>
          <span className="divider-v" style={{ height: 24 }}></span>
          <div className="studio-title">
            <b>{project.title}</b>
            <small>
              {project.styleName} · {project.aspect}
            </small>
          </div>
          {failed ? (
            <span className="pill pill-danger">Échec</span>
          ) : (
            <span className="pill pill-warning">
              <span className="dot dot-warning dot-live"></span> Rendu en cours
            </span>
          )}
        </div>
        <div className="right">
          <CreditsPopover credits={credits} reserved={failed ? undefined : project.costCredits} />
          {!failed && (
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setCancelOpen(true)}>
              <Icon name="x" />
              Annuler
            </button>
          )}
        </div>
      </header>

      <main id="main">
        <div className="gen-wrap">
          <div className="aurora aurora-a" aria-hidden="true"></div>
          <div className="aurora aurora-b" aria-hidden="true"></div>
          <div className="gen-layout">
            <section className="gen-main" aria-live="polite" aria-label="Progression du montage">
              {failed ? (
                <div>
                  <h1>{job?.status === "canceled" ? "Rendu annulé." : "Le montage n'a pas abouti."}</h1>
                  <p className="gen-sub">
                    {job?.error ? `Détail : ${job.error}` : "Aucun crédit n'a été conservé."} Vos {project.costCredits} crédits ont été remboursés.
                  </p>
                  <div className="gen-actions">
                    <button className="btn btn-primary" type="button" onClick={relaunch} disabled={busy}>
                      <Icon name="refresh" /> Relancer · {project.costCredits} crédits
                    </button>
                    <Link className="btn btn-ghost" href="/app">
                      Retour aux projets
                    </Link>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="gen-orb" style={{ ["--p" as string]: `${progress}%` }}>
                    <div className="gen-orb-inner">
                      <div className="gen-percent">
                        <span>{progress}</span>
                        <small>%</small>
                      </div>
                    </div>
                  </div>
                  <h1>Le directeur monte votre film.</h1>
                  <p className="gen-sub">{job?.message || "En file d'attente"} — vous pouvez fermer cet onglet, le rendu continue.</p>
                  <div className="gen-tabs" aria-label="Paramètres du rendu">
                    <span className="gen-tab">
                      {project.clips} clip{project.clips > 1 ? "s" : ""}
                    </span>
                    <span className="gen-tab">{project.styleName}</span>
                    <span className="gen-tab">{project.aspect}</span>
                    <span className="gen-tab">{project.costCredits} crédits</span>
                  </div>
                  <div className="gen-steps">
                    {STAGES.map((s, i) => (
                      <div key={s.id} className={`gen-step${i < stageIndex ? " done" : i === stageIndex && job?.status === "running" ? " active" : ""}`}>
                        <span className="gs-icon">
                          <Icon name="check" />
                        </span>
                        <span className="gs-copy">
                          <b>{s.title}</b>
                          <small>{s.sub}</small>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <aside className="gen-side" aria-label="Détails du rendu">
              <div className="gen-side-card">
                <h3>Votre film</h3>
                <p>{project.title}</p>
                <div className="row">
                  <span>Style</span>
                  <b>{project.styleName}</b>
                </div>
                <div className="row">
                  <span>Format</span>
                  <b>{project.aspect}</b>
                </div>
                <div className="row">
                  <span>Coût</span>
                  <b>{project.costCredits} crédits</b>
                </div>
              </div>
              <div className="gen-side-card">
                <h3>Et ensuite ?</h3>
                <p>Vous recevez l&apos;aperçu final. Si le résultat vous plaît, téléchargez-le. Sinon, écrivez ce que vous voulez changer : le directeur refait le montage ({project.revisionCost} crédits).</p>
              </div>
            </aside>
          </div>
        </div>
      </main>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Annuler le rendu ?"
        narrow
        footer={
          <>
            <button className="btn btn-ghost" type="button" onClick={() => setCancelOpen(false)}>
              Continuer le rendu
            </button>
            <button className="btn btn-danger" type="button" onClick={cancel}>
              Oui, annuler
            </button>
          </>
        }
      >
        <p className="meta">Le montage s&apos;arrête à la prochaine étape et vos {project.costCredits} crédits sont remboursés. Les clips restent dans le projet.</p>
      </Modal>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Studio: preview, scenes, change requests                                   */
/* -------------------------------------------------------------------------- */

function StudioView({
  project,
  userName,
  credits,
  versions,
  current,
  onSelect,
  job,
  onJob,
}: {
  project: Project;
  userName: string;
  credits: number;
  versions: StudioVersion[];
  current: StudioVersion;
  onSelect: (n: number) => void;
  job: Job;
  onJob: (j: Job, credits?: number) => void;
}) {
  const toast = useToast();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [tab, setTab] = useState<"chat" | "versions">("chat");
  const [exportOpen, setExportOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [attachments, setAttachments] = useState<{ id: string; filename: string }[]>([]);
  const [sending, setSending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const busy = active(job);
  const duration = current.duration || 1;

  useEffect(() => {
    setPlaying(false);
    setTime(0);
  }, [current.number]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [versions.length, job?.progress]);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  };

  const seek = (t: number) => {
    if (!video.current) return;
    video.current.currentTime = t;
    setTime(t);
  };

  const attach = async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`/api/projects/${project.id}/assets`, { method: "POST", body: form });
    const body = await res.json();
    if (!res.ok) return toast({ title: "Fichier refusé", message: body.error, tone: "warning" });
    setAttachments((a) => [...a, body]);
  };

  const send = useCallback(async () => {
    const text = instruction.trim();
    if (!text || busy || sending) return;
    if (credits < project.revisionCost)
      return toast({ title: "Crédits insuffisants", message: `Une modification coûte ${project.revisionCost} crédits.`, tone: "warning" });
    setSending(true);
    const withFiles = attachments.length ? `${text}\n(Fichiers joints : ${attachments.map((a) => `assetId "${a.id}" = ${a.filename}`).join(", ")})` : text;
    const res = await fetch(`/api/projects/${project.id}/revise`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instruction: withFiles }),
    });
    const body = await res.json();
    setSending(false);
    if (!res.ok) return toast({ title: "Demande refusée", message: body.error, tone: "warning" });
    setInstruction("");
    setAttachments([]);
    onJob({ id: body.jobId, kind: "revise", status: "queued", stage: "queued", progress: 0, message: "En file d'attente", error: null, versionId: "" }, credits - project.revisionCost);
  }, [instruction, busy, sending, credits, project, attachments, onJob, toast]);

  const readyVersions = versions.filter((v) => v.status === "ready");
  const activeScene = [...current.scenes].reverse().find((s) => time >= s.t - 0.05);

  return (
    <div className="app-body" style={{ minHeight: "100vh" }}>
      <header className="studio-topbar">
        <div className="left">
          <Link className="btn btn-icon" href="/app" aria-label="Retour aux projets" style={{ width: 36, height: 36 }}>
            <Icon name="arrow-left" />
          </Link>
          <Link className="brand" href="/app" style={{ fontSize: 16 }}>
            <span className="brand-mark sm" aria-hidden="true"></span>
            Frame
          </Link>
          <div className="studio-title">
            <b>{project.title}</b>
            <small>
              {project.styleName} · {project.aspect} · {Math.round(current.duration)} s
            </small>
          </div>
          <span className="pill pill-accent">V{current.number}</span>
        </div>
        <div className="right">
          {busy ? (
            <span className="pill pill-warning">
              <span className="dot dot-warning dot-live"></span> Nouvelle version {job?.progress ?? 0} %
            </span>
          ) : (
            <span className="pill pill-success">
              <span className="dot dot-success"></span> Prêt
            </span>
          )}
          <CreditsPopover credits={credits} />
          <button className="btn btn-primary btn-sm" type="button" onClick={() => setExportOpen(true)}>
            <Icon name="download" />
            <span className="label">Télécharger</span>
          </button>
          <span className="avatar a1" aria-hidden="true">
            {initials(userName)}
          </span>
        </div>
      </header>

      <div className="studio-shell">
        <main className="studio-main" id="main">
          <div className="studio-stage">
            <div className="studio-stage-head">
              <div className="left">
                <span className="pill">{project.aspect}</span>
                <span className="pill">{Math.round(current.duration)} s</span>
                <span className="pill">1080p</span>
                <span className="pill pill-accent">{project.styleName}</span>
              </div>
              <div className="right">
                <button className="icon-btn-sm" type="button" aria-label="Télécharger le film" onClick={() => setExportOpen(true)}>
                  <Icon name="download" />
                </button>
              </div>
            </div>

            <div className="video-stage">
              <div className="video-frame" style={{ aspectRatio: ASPECT_RATIO[project.aspect] ?? "9 / 16" }}>
                {current.video && (
                  <video
                    key={current.video}
                    ref={video}
                    className="studio-video-el"
                    poster={current.poster ?? undefined}
                    playsInline
                    preload="metadata"
                    muted={muted}
                    onClick={toggle}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                    onEnded={() => setPlaying(false)}
                  >
                    <source src={current.video} type="video/mp4" />
                  </video>
                )}
                <span className="video-tag">
                  <span className="dot dot-success"></span> Aperçu final · V{current.number}
                </span>
              </div>
            </div>

            <div className="video-controls">
              <button className="play-chip" type="button" aria-label={playing ? "Mettre en pause" : "Lire le film"} onClick={toggle}>
                <Icon name={playing ? "pause" : "play"} />
              </button>
              <div
                className="progress-track"
                role="slider"
                tabIndex={0}
                aria-label="Position dans le film"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((time / duration) * 100)}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  seek(((e.clientX - r.left) / r.width) * duration);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") seek(Math.min(duration, time + 2));
                  if (e.key === "ArrowLeft") seek(Math.max(0, time - 2));
                }}
              >
                <i style={{ width: `${(time / duration) * 100}%` }}></i>
              </div>
              <span className="timecode">
                {fmtTime(time)} / {fmtTime(duration)}
              </span>
              <button className="icon-btn-sm" type="button" aria-label={muted ? "Activer le son" : "Couper le son"} onClick={() => setMuted((m) => !m)}>
                <Icon name={muted ? "volume-off" : "volume"} />
              </button>
              <button className="icon-btn-sm" type="button" aria-label="Plein écran" onClick={() => video.current?.requestFullscreen?.()}>
                <Icon name="maximize" />
              </button>
            </div>
          </div>

          {current.scenes.length > 0 && (
            <section className="scene-strip" aria-label="Découpage généré">
              <div className="scene-strip-head">
                <div className="left">
                  <Icon name="layers" /> Découpage · {current.scenes.length} temps forts
                </div>
                <div className="right">Lecture seule — décrivez un changement pour modifier</div>
              </div>
              <div className="scene-strip-list">
                {current.scenes.map((s, i) => (
                  <button key={i} className={`scene-card${activeScene === s ? " active" : ""}`} type="button" onClick={() => seek(s.t)}>
                    <span className="scene-thumb">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {s.thumb && <img src={s.thumb} alt="" loading="lazy" />}
                      <span className="scene-num">{String(i + 1).padStart(2, "0")}</span>
                      <span className="scene-time">{fmtTime(s.t)}</span>
                    </span>
                    <span className="scene-body">
                      <b>{s.label}</b>
                      <small>à {fmtTime(s.t)}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="studio-notes">
            <span>
              <Icon name="sparkles" /> V{current.number} · {current.creditsUsed} crédits · {fmtDate(current.createdAt)}
            </span>
            <span>
              <Icon name="shield-check" /> Aucun montage manuel
            </span>
          </div>
        </main>

        <aside className="variant-panel" aria-label="Demander un changement">
          <div className="variant-head">
            <span className="magic-orb">
              <Icon name="sparkles" />
            </span>
            <span>
              <b>Directeur IA</b>
              <small>Style {project.styleName}</small>
            </span>
            <span className="pill pill-accent">{project.revisionCost} cr / changement</span>
          </div>

          <div className="variant-tabs" role="tablist" aria-label="Changements et versions">
            <button type="button" role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>
              Changements
            </button>
            <button type="button" role="tab" aria-selected={tab === "versions"} onClick={() => setTab("versions")}>
              Versions
            </button>
          </div>

          {tab === "chat" ? (
            <div className="variant-scroll" role="tabpanel" ref={log}>
              <div role="log" aria-live="polite" className="stack gap-12">
                {/* Failed first attempts were refunded and relaunched: not part of the conversation. */}
                {versions.filter((v) => v.instruction || v.status !== "failed").map((v) => (
                  <div key={v.id} className="stack gap-12">
                    {v.instruction && (
                      <div className="chat-msg user">
                        <div className="bubble">{v.instruction.replace(/\n\(Fichiers joints[^)]*\)$/, "")}</div>
                      </div>
                    )}
                    <div className="chat-msg">
                      <span className="chat-avatar">
                        <Icon name="sparkles" />
                      </span>
                      <div className="bubble">
                        {v.status === "ready" && (
                          <>
                            <p>{v.summary || "Votre film est prêt."}</p>
                            {v.number === readyVersions[0]?.number && (
                              <p>Décrivez ce que vous voulez changer : un moment précis (« à 0:12 »), la taille du texte, une animation, un logo… Je refais le montage.</p>
                            )}
                            <div className="bubble-meta">
                              <Icon name="check" /> V{v.number} · {Math.round(v.duration)} s{v.number === current.number ? " · affichée" : ""}
                            </div>
                            {v.number !== current.number && (
                              <div className="bubble-actions">
                                <button type="button" onClick={() => onSelect(v.number)}>
                                  Voir la V{v.number}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                        {(v.status === "queued" || v.status === "processing") && (
                          <>
                            <p>Je prépare la V{v.number}… {job?.versionId === v.id || !job?.versionId ? job?.message : ""}</p>
                            <div className="usage-track">
                              <i style={{ width: `${job?.progress ?? 0}%` }}></i>
                            </div>
                          </>
                        )}
                        {v.status === "failed" && <p>La V{v.number} n&apos;a pas pu être produite. Vos crédits ont été remboursés — reformulez ou réessayez.</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="variant-scroll" role="tabpanel">
              <div className="version-list">
                {[...readyVersions].reverse().map((v) => (
                  <div key={v.id} className={`version-row${v.number === current.number ? " current" : ""}`}>
                    <span className="version-badge">V{v.number}</span>
                    <div className="version-copy">
                      <b>{v.instruction ? v.instruction.replace(/\n\(Fichiers joints[^)]*\)$/, "").slice(0, 60) : "Premier montage"}</b>
                      <small>
                        {Math.round(v.duration)} s · {fmtDate(v.createdAt)}
                      </small>
                    </div>
                    {v.number === current.number ? (
                      <span className="pill pill-success">Affichée</span>
                    ) : (
                      <button className="btn-link" type="button" onClick={() => onSelect(v.number)}>
                        Voir
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="variant-suggestions">
            {[
              ["zap", "Plus de rythme", "Coupe plus serré et ajoute plus d'inserts visuels."],
              ["captions", "Texte plus grand", "Agrandis les sous-titres d'environ 20 %."],
              ["palette", "Moins de cartes", "Reste plus souvent sur moi, moins de cartes bleues."],
              ["image", "Mon logo", "Ajoute mon logo (fichier joint) en haut à droite pendant tout le film."],
            ].map(([icon, label, text]) => (
              <button key={label} className="suggestion" type="button" onClick={() => setInstruction(text)}>
                <Icon name={icon} /> {label}
              </button>
            ))}
          </div>

          <div className="variant-composer">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              {attachments.length > 0 && (
                <div className="chat-attach mb-8">
                  <Icon name="image" /> {attachments.map((a) => a.filename).join(", ")}
                </div>
              )}
              <div className="composer-box">
                <textarea
                  rows={2}
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
                  }}
                  placeholder={busy ? "Une version est en cours…" : "Ex. à 0:12, mets « liberté » en bleu et agrandis-le"}
                  aria-label="Décrire un changement"
                  disabled={busy}
                ></textarea>
                <button className="send-btn" type="button" aria-label="Joindre une image" onClick={() => fileInput.current?.click()} disabled={busy}>
                  <Icon name="image" />
                </button>
                <button className="send-btn" type="submit" aria-label="Envoyer la demande" disabled={busy || sending || !instruction.trim()}>
                  <Icon name="arrow-right" />
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void attach(f);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="composer-foot">
                <span className="cost">
                  <Icon name="zap" /> {project.revisionCost} crédits · nouvelle version complète
                </span>
                <span>
                  <kbd>Ctrl</kbd> <kbd>↵</kbd> pour envoyer
                </span>
              </div>
            </form>
          </div>
        </aside>
      </div>

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Télécharger le film"
        subtitle="Le fichier est prêt, sans filigrane."
        footer={
          <>
            <button className="btn btn-ghost" type="button" onClick={() => setExportOpen(false)}>
              Fermer
            </button>
            {current.video && (
              <a className="btn btn-primary" href={`${current.video}?download=1&v=${current.number}`} onClick={() => setExportOpen(false)}>
                <Icon name="download" />
                Télécharger
              </a>
            )}
          </>
        }
      >
        <div className="export-preview">
          <div className="export-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {current.poster && <img src={current.poster} alt="Aperçu du film" />}
          </div>
          <div className="export-copy">
            <b>{project.title}</b>
            <small>
              {Math.round(current.duration)} s · {project.aspect} · {project.styleName} · V{current.number}
            </small>
            <span className="pill pill-success">
              <span className="dot dot-success"></span> MP4 1080p · H.264
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
