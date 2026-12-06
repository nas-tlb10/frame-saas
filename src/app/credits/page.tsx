import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { PACKS } from "@/lib/credits";
import { db } from "@/lib/db";
import { fulfillCheckout } from "@/lib/fulfill";
import { shellData } from "@/lib/shell";
import { stripeEnabled } from "@/lib/stripe";
import { BuyPacks } from "./BuyPacks";

export const metadata = { title: "Crédits" };
export const dynamic = "force-dynamic";

const KIND_ICON: Record<string, string> = { generation: "film", revision: "sparkles", purchase: "zap", refund: "refresh", signup: "star", admin: "settings" };
const KIND_LABEL: Record<string, string> = { generation: "Montage", revision: "Changement", purchase: "Achat", refund: "Remboursement", signup: "Bienvenue", admin: "Ajustement" };

export default async function CreditsPage({ searchParams }: { searchParams: Promise<{ session_id?: string; demo?: string; canceled?: string }> }) {
  const sp = await searchParams;
  if (sp.session_id && stripeEnabled()) {
    await fulfillCheckout(sp.session_id).catch(() => false);
    redirect("/credits?paid=1");
  }
  const { user, projectCount, shellUser } = await shellData();
  const styles = await db.style.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  const history = await db.creditTransaction.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });

  // Running balance shown next to each row (newest first).
  let running = user.credits;
  const rows = history.map((t) => {
    const row = { ...t, balance: running };
    running -= t.amount;
    return row;
  });

  return (
    <AppShell user={shellUser} projectCount={projectCount} crumbs={[{ label: "Crédits" }]}>
      <div className="page-head">
        <div>
          <h1>Crédits</h1>
          <p>Achetez des crédits, ils sont débités au lancement d&apos;un montage et remboursés si le rendu échoue.</p>
        </div>
      </div>

      <section className="billing-hero" aria-label="Solde">
        <div className="billing-balance">
          <div className="plan-line">
            <Icon name="shield-check" />
            Paiement à l&apos;usage
            {!stripeEnabled() && <span className="pill pill-warning">Mode démo — aucun paiement réel</span>}
          </div>
          <div className="balance-number">
            <b>{user.credits}</b>
            <span>crédits disponibles</span>
          </div>
          <p>Les crédits n&apos;expirent pas.</p>
        </div>
        <div className="billing-side">
          <div className="billing-side-card">
            <div className="row">
              <span>Tarifs par style</span>
            </div>
            {styles.map((s) => (
              <div className="row" key={s.id}>
                <span>{s.name}</span>
                <b>
                  {s.costCredits} cr · changement {s.revisionCost} cr
                </b>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="plan-section-head" id="packs">
        <div>
          <h2>Recharger</h2>
          <p>Des packs sans engagement, ajoutés immédiatement à votre solde.</p>
        </div>
      </div>
      <BuyPacks packs={PACKS.map((p) => ({ ...p }))} notice={sp.demo ? "demo" : sp.canceled ? "canceled" : null} />

      <div className="table-card">
        <div className="table-head">
          <div>
            <b>Historique des crédits</b>
            <div className="meta" style={{ fontSize: 10.5, marginTop: 2 }}>
              Toutes les entrées et sorties de votre solde.
            </div>
          </div>
          <span className="pill pill-accent">Solde : {user.credits} cr</span>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Opération</th>
                <th>Détail</th>
                <th>Crédits</th>
                <th>Solde</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="t-muted">
                    Aucune opération.
                  </td>
                </tr>
              )}
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="t-muted">{t.createdAt.toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                  <td>
                    <span className="table-row-title">
                      <Icon name={KIND_ICON[t.kind] ?? "zap"} /> {KIND_LABEL[t.kind] ?? t.kind}
                    </span>
                  </td>
                  <td>{t.label}</td>
                  <td className={`${t.amount > 0 ? "t-pos" : "t-neg"} t-mono`}>
                    {t.amount > 0 ? "+" : "−"}
                    {Math.abs(t.amount)}
                  </td>
                  <td className="t-mono">{t.balance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
