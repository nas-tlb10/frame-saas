import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { Icon } from "@/components/Icon";
import { AuthForms } from "./AuthForms";

export const metadata = { title: "Connexion" };

export default async function LoginPage() {
  if (await getUser()) redirect("/app");
  const free = Number(process.env.SIGNUP_FREE_CREDITS ?? 0);
  return (
    <div className="auth-body">
      <aside className="auth-visual" aria-label="Présentation de Frame">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true"></span>
          Frame
        </span>
        <div className="auth-visual-body">
          <div className="auth-quote">
            Filmez.
            <br />
            <span className="gradient-text">On monte.</span>
          </div>
          <p className="auth-sub">
            Importez vos clips, choisissez un style, recevez le film monté. Pas de timeline : vous décrivez ce que vous voulez changer, l&apos;IA
            refait le montage.
          </p>
          <div className="auth-demo" aria-hidden="true">
            <span className="ad-tag">
              <span className="dot dot-success"></span> Style Premium
            </span>
            <div className="ad-title">
              Un mot.
              <br />
              Un film.
            </div>
          </div>
          <div className="auth-points">
            <div className="auth-point">
              <Icon name="check-circle" /> Sous-titres synchronisés au mot
            </div>
            <div className="auth-point">
              <Icon name="check-circle" /> Directeur IA guidé par des styles éditoriaux
            </div>
            <div className="auth-point">
              <Icon name="check-circle" /> Aperçu final, téléchargement direct
            </div>
          </div>
        </div>
        <div className="auth-visual-foot">
          <span>© 2026 Frame</span>
        </div>
      </aside>

      <main className="auth-panel" id="auth-panel">
        <div className="auth-card">
          <span className="brand">
            <span className="brand-mark" aria-hidden="true"></span>
            Frame
          </span>
          <div className="auth-kicker">Bienvenue sur Frame</div>
          <h1>Votre studio tient en un clic.</h1>
          <p className="auth-lead">Connectez-vous pour retrouver vos films, vos versions et vos crédits.</p>
          <AuthForms freeCredits={free} />
        </div>
      </main>
    </div>
  );
}
