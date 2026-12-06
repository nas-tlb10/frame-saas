"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/Icon";
import { login, signup } from "./actions";

function PasswordField({ id, name, autoComplete, placeholder }: { id: string; name: string; autoComplete: string; placeholder: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="auth-password-wrap">
      <input className="input" id={id} name={name} type={shown ? "text" : "password"} autoComplete={autoComplete} placeholder={placeholder} minLength={8} required />
      <button className="auth-eye" type="button" aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={() => setShown((s) => !s)}>
        <Icon name={shown ? "eye-off" : "eye"} />
      </button>
    </div>
  );
}

export function AuthForms({ freeCredits }: { freeCredits: number }) {
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [loginState, loginAction, loginPending] = useActionState(login, undefined);
  const [signupState, signupAction, signupPending] = useActionState(signup, undefined);

  return (
    <>
      <div className="auth-tabs" role="tablist" aria-label="Connexion ou inscription">
        <button type="button" role="tab" aria-selected={tab === "login"} onClick={() => setTab("login")}>
          Connexion
        </button>
        <button type="button" role="tab" aria-selected={tab === "signup"} onClick={() => setTab("signup")}>
          Inscription
        </button>
      </div>

      {tab === "login" ? (
        <section role="tabpanel">
          <form className="auth-form" action={loginAction}>
            <div className="field">
              <label className="label" htmlFor="login-email">
                Adresse e-mail
              </label>
              <input className="input" id="login-email" name="email" type="email" autoComplete="email" placeholder="vous@studio.fr" required />
            </div>
            <div className="field">
              <label className="label" htmlFor="login-password">
                Mot de passe
              </label>
              <PasswordField id="login-password" name="password" autoComplete="current-password" placeholder="••••••••••" />
            </div>
            {loginState?.error && <p className="error-text">{loginState.error}</p>}
            <button className="btn btn-primary btn-block auth-submit" type="submit" disabled={loginPending}>
              {loginPending ? "Connexion…" : "Se connecter"}
              <Icon name="arrow-right" />
            </button>
          </form>
          <p className="auth-foot">
            Pas encore de compte ?{" "}
            <a href="#auth-panel" onClick={() => setTab("signup")}>
              Créez votre studio en 30 secondes.
            </a>
          </p>
        </section>
      ) : (
        <section role="tabpanel">
          <form className="auth-form" action={signupAction}>
            <div className="field">
              <label className="label" htmlFor="signup-name">
                Nom complet
              </label>
              <input className="input" id="signup-name" name="name" type="text" autoComplete="name" placeholder="Camille Moreau" required />
            </div>
            <div className="field">
              <label className="label" htmlFor="signup-email">
                Adresse e-mail
              </label>
              <input className="input" id="signup-email" name="email" type="email" autoComplete="email" placeholder="vous@studio.fr" required />
            </div>
            <div className="field">
              <label className="label" htmlFor="signup-password">
                Mot de passe
              </label>
              <PasswordField id="signup-password" name="password" autoComplete="new-password" placeholder="8 caractères minimum" />
            </div>
            {signupState?.error && <p className="error-text">{signupState.error}</p>}
            <button className="btn btn-primary btn-block auth-submit" type="submit" disabled={signupPending}>
              {signupPending ? "Création…" : "Créer mon compte"}
              <Icon name="sparkles" />
            </button>
          </form>
          {freeCredits > 0 && (
            <div className="auth-offer">
              <Icon name="sparkles" />
              {freeCredits} crédits offerts à l&apos;inscription, sans carte bancaire.
            </div>
          )}
          <p className="auth-foot">
            Vous avez déjà un compte ?{" "}
            <a href="#auth-panel" onClick={() => setTab("login")}>
              Connectez-vous.
            </a>
          </p>
        </section>
      )}
    </>
  );
}
