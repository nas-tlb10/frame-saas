"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

export type ShellUser = { name: string; email: string; credits: number; isAdmin: boolean };

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function AppShell({
  user,
  projectCount,
  crumbs,
  children,
}: {
  user: ShellUser;
  projectCount: number;
  crumbs: { label: string; href?: string }[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const link = (href: string, icon: string, label: string, extra?: React.ReactNode) => {
    const active = href === "/app" ? pathname === "/app" : pathname.startsWith(href);
    return (
      <Link className={`side-link${active ? " active" : ""}`} href={href} aria-current={active ? "page" : undefined}>
        <Icon name={icon} /> {label}
        {extra}
      </Link>
    );
  };

  return (
    <div className="app-body" style={{ minHeight: "100vh" }}>
      <a className="skip-link" href="#main">
        Aller au contenu
      </a>
      <div className="app-shell">
        <aside className={`sidebar${open ? " open" : ""}`} id="sidebar" aria-label="Navigation principale">
          <Link className="sidebar-brand" href="/app">
            <span className="brand-mark sm" aria-hidden="true"></span>
            Frame
          </Link>

          <nav className="side-nav">
            <span className="side-label">Espace de travail</span>
            {link("/app", "folder", "Projets", <span className="count">{projectCount}</span>)}
            {link("/create", "sparkles", "Nouveau film")}

            <span className="side-label">Compte</span>
            {link("/credits", "wallet", "Crédits & achats", <span className="count">{user.credits}</span>)}
            {link("/settings", "settings", "Paramètres")}
          </nav>

          <div className="sidebar-spacer"></div>

          <div className="plan-mini">
            <div className="plan-mini-top">
              <b>Solde</b>
              <span className="pill pill-accent" style={{ minHeight: 18, fontSize: 9, padding: "0 6px" }}>
                {user.credits} cr
              </span>
            </div>
            <div className="usage-meta">
              <span>Premium = 30 cr / film</span>
            </div>
            <Link className="btn btn-subtle btn-block" href="/credits">
              Recharger
            </Link>
          </div>

          <Link className="side-user" href="/settings">
            <span className="avatar a1">{initials(user.name)}</span>
            <span>
              <b>{user.name}</b>
              <small>{user.email}</small>
            </span>
            <Icon name="chevron-right" />
          </Link>
        </aside>

        <div className={`sidebar-scrim${open ? " open" : ""}`} onClick={() => setOpen(false)}></div>

        <div className="app-main">
          <header className="topbar">
            <div className="topbar-left">
              <button
                className="icon-btn-sm app-menu-btn"
                type="button"
                aria-label="Ouvrir la navigation"
                aria-expanded={open}
                aria-controls="sidebar"
                onClick={() => setOpen((o) => !o)}
              >
                <Icon name="menu" />
              </button>
              <nav className="breadcrumb" aria-label="Fil d'Ariane">
                {crumbs.map((c, i) => (
                  <span key={i} style={{ display: "contents" }}>
                    {i > 0 && <Icon name="chevron-right" />}
                    {c.href ? <Link href={c.href}>{c.label}</Link> : <span className="current">{c.label}</span>}
                  </span>
                ))}
              </nav>
            </div>

            <div className="topbar-right">
              <CreditsPopover credits={user.credits} />
              <Link className="avatar a1" href="/settings" aria-label="Ouvrir mon profil">
                {initials(user.name)}
              </Link>
            </div>
          </header>

          <main className="page" id="main">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

export function CreditsPopover({ credits, reserved }: { credits: number; reserved?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="credits-wrap" ref={ref}>
      <button className="credits-btn" type="button" aria-expanded={open} aria-controls="credits-pop" onClick={() => setOpen((o) => !o)}>
        <Icon name="zap" /> {credits} cr
      </button>
      <div className="popover" id="credits-pop" hidden={!open}>
        <div className="pop-head">
          <b>Votre solde</b>
        </div>
        <div className="pop-balance">
          <b>{credits}</b>
          <span>crédits</span>
        </div>
        {reserved ? (
          <div className="pop-row">
            <span>Réservés pour ce rendu</span>
            <b>{reserved} crédits</b>
          </div>
        ) : null}
        <div className="pop-row">
          <span>Style Premium</span>
          <b>30 cr / film</b>
        </div>
        <Link className="btn btn-primary btn-sm btn-block" href="/credits">
          Recharger des crédits
        </Link>
        <Link className="pop-link" href="/credits">
          Voir l&apos;historique <Icon name="arrow-right" className="icon icon-sm" />
        </Link>
      </div>
    </div>
  );
}
