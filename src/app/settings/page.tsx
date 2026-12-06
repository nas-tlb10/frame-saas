import { AppShell } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { shellData } from "@/lib/shell";
import { logout } from "../login/actions";

export const metadata = { title: "Paramètres" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { user, projectCount, shellUser } = await shellData();
  return (
    <AppShell user={shellUser} projectCount={projectCount} crumbs={[{ label: "Paramètres" }]}>
      <div className="page-head">
        <div>
          <h1>Paramètres</h1>
          <p>Votre profil et votre session.</p>
        </div>
      </div>
      <div className="table-card" style={{ padding: 24, maxWidth: 560 }}>
        <div className="field">
          <span className="label">Nom</span>
          <input className="input" value={user.name} readOnly />
        </div>
        <div className="field mt-16">
          <span className="label">E-mail</span>
          <input className="input" value={user.email} readOnly />
        </div>
        <p className="meta mt-16">Membre depuis le {user.createdAt.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}.</p>
        <form action={logout} className="mt-20">
          <button className="btn btn-ghost" type="submit">
            <Icon name="log-out" /> Se déconnecter
          </button>
        </form>
      </div>
    </AppShell>
  );
}
