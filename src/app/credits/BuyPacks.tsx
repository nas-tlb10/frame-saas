"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";

type Pack = { id: string; credits: number; price: number; label: string; note: string };

const euros = (cents: number) => (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export function BuyPacks({ packs, notice }: { packs: Pack[]; notice: "demo" | "canceled" | null }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (notice === "demo") toast({ title: "Crédits ajoutés", message: "Mode démo : aucun paiement n'a été effectué." });
    if (notice === "canceled") toast({ title: "Paiement annulé", message: "Aucun montant n'a été débité.", tone: "info" });
    if (notice) router.replace("/credits");
  }, [notice, router, toast]);

  const buy = async (pack: Pack) => {
    setBusy(pack.id);
    const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ packId: pack.id }) });
    const body = await res.json();
    if (!res.ok) {
      setBusy(null);
      return toast({ title: "Achat impossible", message: body.error, tone: "warning" });
    }
    window.location.href = body.url;
  };

  return (
    <div className="packs">
      {packs.map((p) => (
        <button key={p.id} className="pack" type="button" onClick={() => buy(p)} disabled={!!busy}>
          <span className="pack-icon">
            <Icon name="zap" />
          </span>
          <span>
            <b>
              {p.credits} crédits · {p.label}
            </b>
            <small>{busy === p.id ? "Redirection vers le paiement…" : `≈ ${p.note}`}</small>
          </span>
          <span className="price">{euros(p.price)}</span>
        </button>
      ))}
    </div>
  );
}
