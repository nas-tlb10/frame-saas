"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";

type StyleOption = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  costCredits: number;
  revisionCost: number;
  aspects: string[];
  swatch: string;
};

type ClipRow = { key: string; id?: string; filename: string; duration: number; sizeBytes: number; width?: number; height?: number; progress: number; error?: string };

type Draft = {
  id: string;
  title: string;
  styleId: string | null;
  aspect: string;
  brief: string;
  clips: { id: string; filename: string; duration: number; sizeBytes: number; width: number; height: number }[];
} | null;

const ASPECT_LABEL: Record<string, string> = { "9:16": "9:16 — vertical", "16:9": "16:9 — paysage", "1:1": "1:1 — carré" };
const SUGGESTIONS = ["Coupe les silences et les hésitations", "Sous-titres plus grands", "Garde un rythme posé", "Termine sur un appel à commenter"];

const fmtSize = (b: number) => (b > 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} Go` : `${Math.round(b / 1024 ** 2)} Mo`);
const fmtDur = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const fmtTotal = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);

export function Wizard({ styles, credits, draft }: { styles: StyleOption[]; credits: number; draft: Draft }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [projectId, setProjectId] = useState<string | null>(draft?.id ?? null);
  const [title, setTitle] = useState(draft?.title ?? "");
  const [clips, setClips] = useState<ClipRow[]>(draft?.clips.map((c) => ({ ...c, key: c.id, progress: 100 })) ?? []);
  const [styleId, setStyleId] = useState(draft?.styleId ?? styles[0]?.id ?? "");
  const [aspect, setAspect] = useState(draft?.aspect ?? styles[0]?.aspects[0] ?? "9:16");
  const [brief, setBrief] = useState(draft?.brief ?? "");
  const [dragOver, setDragOver] = useState(false);
  const [launching, setLaunching] = useState(false);
  const creating = useRef<Promise<string> | null>(null);

  const style = styles.find((s) => s.id === styleId);
  const uploading = clips.some((c) => c.progress < 100 && !c.error);
  const ready = clips.filter((c) => c.id && !c.error);
  const totalDur = ready.reduce((a, c) => a + c.duration, 0);
  const cost = style?.costCredits ?? 0;
  const enough = credits >= cost;

  const ensureProject = () => {
    if (projectId) return Promise.resolve(projectId);
    creating.current ??= fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title || "Nouveau film" }),
    })
      .then((r) => r.json())
      .then((j) => {
        setProjectId(j.id);
        window.history.replaceState(null, "", `/create?project=${j.id}`);
        return j.id as string;
      });
    return creating.current;
  };

  const save = async (data: Record<string, unknown>) => {
    const id = await ensureProject();
    await fetch(`/api/projects/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  };

  const upload = async (fileList: FileList | File[]) => {
    // Copy first: the input's live FileList is cleared right after this call.
    const files = Array.from(fileList);
    const id = await ensureProject();
    for (const file of files) {
      const key = `${file.name}-${Date.now()}-${Math.random()}`;
      setClips((all) => [...all, { key, filename: file.name, duration: 0, sizeBytes: file.size, progress: 0 }]);
      await new Promise<void>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `/api/projects/${id}/clips`);
        xhr.setRequestHeader("x-filename", encodeURIComponent(file.name));
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setClips((all) => all.map((c) => (c.key === key ? { ...c, progress: Math.min(99, Math.round((e.loaded / e.total) * 100)) } : c)));
        };
        xhr.onload = () => {
          let body: { error?: string; id?: string; duration?: number; width?: number; height?: number } = {};
          try {
            body = JSON.parse(xhr.responseText);
          } catch {}
          setClips((all) =>
            all.map((c) => (c.key === key ? (xhr.status < 300 ? { ...c, ...body, progress: 100 } : { ...c, progress: 100, error: body.error ?? "Échec de l'envoi" }) : c)),
          );
          resolve();
        };
        xhr.onerror = () => {
          setClips((all) => all.map((c) => (c.key === key ? { ...c, progress: 100, error: "Connexion interrompue" } : c)));
          resolve();
        };
        xhr.send(file);
      });
    }
  };

  const remove = async (row: ClipRow) => {
    setClips((all) => all.filter((c) => c.key !== row.key));
    if (row.id && projectId) await fetch(`/api/projects/${projectId}/clips/${row.id}`, { method: "DELETE" });
  };

  const goStep2 = async () => {
    if (!ready.length) return toast({ title: "Aucun clip", message: "Ajoutez au moins un clip pour continuer.", tone: "warning" });
    await save({ title: title || "Nouveau film" });
    setStep(2);
  };

  const goStep3 = async () => {
    await save({ styleId, aspect, brief });
    setStep(3);
  };

  const launch = async () => {
    if (!projectId) return;
    setLaunching(true);
    await save({ styleId, aspect, brief, title: title || "Nouveau film" });
    const res = await fetch(`/api/projects/${projectId}/generate`, { method: "POST" });
    const body = await res.json();
    if (!res.ok) {
      setLaunching(false);
      return toast({ title: "Lancement impossible", message: body.error, tone: "warning" });
    }
    router.push(`/projects/${projectId}`);
  };

  return (
    <>
      <div className="wizard-head">
        <div className="left">
          <Link className="btn btn-icon" href="/app" aria-label="Retour aux projets">
            <Icon name="arrow-left" />
          </Link>
          <div>
            <h1>Nouveau film</h1>
            <p>Trois étapes. Aucune timeline. Vous recevez directement le film monté.</p>
          </div>
        </div>
        <div className="wizard-steps" aria-label="Progression">
          {["Clips", "Style", "Lancement"].map((label, i) => (
            <span key={label} style={{ display: "contents" }}>
              {i > 0 && <span className="wizard-sep"></span>}
              <span className={`wizard-step${step === i + 1 ? " active" : step > i + 1 ? " done" : ""}`}>
                <span className="num">{i + 1}</span> {label}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="wizard-layout">
        <section className="wizard-panel" aria-label="Création du film">
          {step === 1 && (
            <div className="step-panel">
              <div className="wizard-panel-head">
                <span className="eyebrow">Étape 01</span>
                <h2>Importez vos clips.</h2>
                <p>Un ou plusieurs clips, dans l&apos;ordre souhaité. Le directeur IA écoute, regarde et coupe pour vous.</p>
              </div>
              <div className="wizard-panel-body">
                <div className="field mb-16">
                  <label className="label" htmlFor="project-title">
                    Nom du projet
                  </label>
                  <input className="input" id="project-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex. Pourquoi on procrastine" />
                </div>

                <label
                  className={`dropzone${dragOver ? " is-dragover" : ""}`}
                  htmlFor="file-input"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    if (e.dataTransfer.files.length) void upload(e.dataTransfer.files);
                  }}
                >
                  <span className="dz-icon">
                    <Icon name="cloud-upload" />
                  </span>
                  <b>Glissez vos clips ici</b>
                  <p>MP4, MOV, WebM · jusqu&apos;à 4 Go par fichier</p>
                  <span className="btn btn-ghost btn-sm">
                    <Icon name="folder" /> Parcourir les fichiers
                  </span>
                  <input
                    id="file-input"
                    type="file"
                    accept="video/*,.mov,.mp4,.m4v"
                    multiple
                    onChange={(e) => {
                      if (e.target.files?.length) void upload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>

                <div className="file-list">
                  {clips.map((c, i) => (
                    <div className="file-row" key={c.key}>
                      <span className={`file-thumb v${(i % 3) + 1}`}>
                        <Icon name="file-video" />
                      </span>
                      <div className="file-body">
                        <span className="file-name">{c.filename}</span>
                        <span className="file-meta">
                          {c.error ? <span className="error-text">{c.error}</span> : `${c.duration ? fmtDur(c.duration) : "--:--"} · ${fmtSize(c.sizeBytes)}${c.height ? ` · ${c.width}×${c.height}` : ""}`}
                        </span>
                      </div>
                      <div className="file-progress">
                        <div className="usage-track">
                          <i style={{ width: `${c.progress}%` }}></i>
                        </div>
                        <small>{c.progress} %</small>
                      </div>
                      {c.progress === 100 && !c.error && (
                        <span className="file-done">
                          <Icon name="check-circle" />
                        </span>
                      )}
                      <button className="file-remove" type="button" aria-label={`Retirer ${c.filename}`} onClick={() => remove(c)} disabled={c.progress < 100}>
                        <Icon name="x" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="upload-help">
                  <Icon name="shield-check" />
                  <span>Vos fichiers restent privés : ils servent uniquement à monter votre film et peuvent être supprimés à tout moment.</span>
                </div>
              </div>
              <div className="wizard-panel-foot">
                <span className="meta">
                  {ready.length} clip{ready.length > 1 ? "s" : ""} · {fmtTotal(totalDur)} de matière
                </span>
                <button className="btn btn-primary" type="button" onClick={goStep2} disabled={uploading || !ready.length}>
                  {uploading ? "Envoi en cours…" : "Continuer"}
                  <Icon name="arrow-right" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="step-panel">
              <div className="wizard-panel-head">
                <span className="eyebrow">Étape 02</span>
                <h2>Choisissez un style.</h2>
                <p>Chaque style est un directeur avec ses propres règles de découpage, de typographie et d&apos;animation.</p>
              </div>
              <div className="wizard-panel-body">
                <div className="preset-choice-grid" role="radiogroup" aria-label="Style de montage">
                  {styles.map((s) => (
                    <label className="preset-choice" key={s.id}>
                      <input
                        type="radio"
                        name="style"
                        value={s.id}
                        checked={styleId === s.id}
                        onChange={() => {
                          setStyleId(s.id);
                          if (!s.aspects.includes(aspect)) setAspect(s.aspects[0]);
                        }}
                      />
                      <span className="preset-swatch" style={{ background: s.swatch || undefined }}></span>
                      <span>
                        <b>
                          {s.name} · {s.costCredits} cr
                        </b>
                        <small>{s.tagline}</small>
                      </span>
                      <span className="choice-check">
                        <Icon name="check" />
                      </span>
                    </label>
                  ))}
                </div>
                {style && <p className="meta mt-12">{style.description}</p>}

                <div className="option-grid mt-20">
                  <div className="field">
                    <label className="label" htmlFor="format-select">
                      Format
                    </label>
                    <select className="select" id="format-select" value={aspect} onChange={(e) => setAspect(e.target.value)}>
                      {(style?.aspects ?? ["9:16"]).map((a) => (
                        <option key={a} value={a}>
                          {ASPECT_LABEL[a] ?? a}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <span className="label">Modifications</span>
                    <p className="meta" style={{ marginTop: 10 }}>
                      Après l&apos;aperçu, chaque demande de changement coûte {style?.revisionCost ?? 0} crédits.
                    </p>
                  </div>
                </div>

                <div className="field mt-20">
                  <label className="label" htmlFor="creative-brief">
                    Consignes pour le directeur <span className="hint">optionnel</span>
                  </label>
                  <textarea
                    className="textarea"
                    id="creative-brief"
                    rows={3}
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    placeholder="Ex. Mets mon logo en haut à droite, garde les pauses dramatiques, termine sur « abonnez-vous »…"
                  ></textarea>
                  <div className="suggestion-chips">
                    {SUGGESTIONS.map((s) => (
                      <button key={s} type="button" onClick={() => setBrief((b) => (b ? `${b.trim()} ${s}.` : `${s}.`))}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="wizard-panel-foot">
                <button className="btn btn-ghost" type="button" onClick={() => setStep(1)}>
                  <Icon name="arrow-left" />
                  Retour
                </button>
                <button className="btn btn-primary" type="button" onClick={goStep3}>
                  Vérifier et lancer
                  <Icon name="arrow-right" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="step-panel">
              <div className="wizard-panel-head">
                <span className="eyebrow">Étape 03</span>
                <h2>Tout est prêt.</h2>
                <p>Le directeur IA construit le montage puis le rend. Vous pouvez fermer cet onglet pendant le rendu.</p>
              </div>
              <div className="wizard-panel-body">
                <div className="review-block">
                  <div className="review-row">
                    <span className="review-icon">
                      <Icon name="folder" />
                    </span>
                    <div>
                      <b>{title || "Nouveau film"}</b>
                      <small>
                        {ready.length} clip{ready.length > 1 ? "s" : ""} · {fmtTotal(totalDur)} de matière
                      </small>
                    </div>
                    <span className="meta">Clips</span>
                  </div>
                  <div className="review-row">
                    <span className="review-icon">
                      <Icon name="palette" />
                    </span>
                    <div>
                      <b>Style {style?.name}</b>
                      <small>{style?.tagline}</small>
                    </div>
                    <span className="meta">Style</span>
                  </div>
                  <div className="review-row">
                    <span className="review-icon">
                      <Icon name="smartphone" />
                    </span>
                    <div>
                      <b>{ASPECT_LABEL[aspect] ?? aspect}</b>
                      <small>Durée décidée par le directeur selon votre contenu</small>
                    </div>
                    <span className="meta">{aspect}</span>
                  </div>
                  <div className="review-row">
                    <span className="review-icon">
                      <Icon name="wand" />
                    </span>
                    <div>
                      <b>Consignes</b>
                      <small>{brief.trim() || "Aucune consigne — le style décide de tout."}</small>
                    </div>
                    <span className="meta">Optionnel</span>
                  </div>
                </div>

                {!enough && (
                  <div className="banner warning mt-20">
                    <Icon name="alert-triangle" />
                    <span>
                      Il vous faut <b>{cost} crédits</b>, vous en avez {credits}.{" "}
                      <Link className="btn-link" href="/credits">
                        Recharger
                      </Link>
                    </span>
                  </div>
                )}

                <div className="banner mt-20">
                  <Icon name="sparkles" />
                  <span>
                    <b>Aucun montage manuel.</b> Transcription mot à mot, découpage, sous-titres, animations et B-roll sont décidés par le directeur.
                    En cas d&apos;échec du rendu, vos crédits sont remboursés automatiquement.
                  </span>
                </div>
              </div>
              <div className="wizard-panel-foot">
                <button className="btn btn-ghost" type="button" onClick={() => setStep(2)}>
                  <Icon name="arrow-left" />
                  Retour
                </button>
                <button className="btn btn-primary btn-lg" type="button" onClick={launch} disabled={!enough || launching}>
                  <Icon name="wand" />
                  {launching ? "Lancement…" : `Lancer le montage · ${cost} crédits`}
                </button>
              </div>
            </div>
          )}
        </section>

        <aside className="summary-card" aria-label="Récapitulatif du film">
          <div className="summary-head">
            <b>Votre film</b>
          </div>
          <div className="summary-preview reel">
            <span className="sp-format">{aspect}</span>
            <span className="sp-title">{title || "Nouveau film"}</span>
          </div>
          <div className="summary-list" aria-live="polite">
            <div className="summary-line">
              <span>Clips</span>
              <b>{ready.length}</b>
            </div>
            <div className="summary-line">
              <span>Matière</span>
              <b>{fmtTotal(totalDur)}</b>
            </div>
            <div className="summary-line">
              <span>Style</span>
              <b>{style?.name ?? "—"}</b>
            </div>
            <div className="summary-line">
              <span>Format</span>
              <b>{aspect}</b>
            </div>
            <div className="summary-line">
              <span>Votre solde</span>
              <b>{credits} cr</b>
            </div>
          </div>
          <div className="summary-total">
            <span>Coût</span>
            <b>{cost} crédits</b>
          </div>
          <div className="summary-foot">
            <p className="summary-note">
              <Icon name="info-circle" /> Débit au lancement, remboursé si le rendu échoue.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
