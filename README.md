# Frame — SaaS de montage IA

Le client importe ses clips, choisit un style, et reçoit directement l'aperçu final. S'il aime, il télécharge. Sinon, il écrit ce qu'il veut changer et le directeur IA refait le montage. Tout consomme des crédits.

## Démarrer en local

Prérequis : Node 24, `ffmpeg` et `ffprobe` dans le PATH.

```bash
npm install
```

```bash
npm run setup
```

Puis dans `.env` : collez votre clé `GEMINI_API_KEY` (Google AI Studio), et optionnellement `PEXELS_API_KEY` pour le B-roll.

```bash
npm run dev
```

`npm run dev` lance **deux processus** : le site Next.js (http://localhost:3000) et le **worker** qui fabrique les vidéos. Les deux doivent tourner.

- Sans clé Stripe, l'achat de crédits est en **mode démo** (crédits ajoutés sans paiement).
- `DIRECTOR_MOCK=1` remplace Gemini par un plan simulé gratuit, pour tester le pipeline.
- `npm run credits:grant -- email@exemple.com 100` ajoute des crédits à un compte.
- `npm run gemini:models` liste les modèles disponibles pour votre clé.
- `npm run remotion:studio` ouvre le Studio Remotion sur un plan d'exemple pour régler le rendu visuel du style.

## Pipeline d'une génération

```
upload ─► worker : analyse (ffmpeg : normalisation 30 fps, proxy basse déf.)
              ─► transcription mot à mot (whisper.cpp local, repli Gemini)
              ─► DIRECTEUR (Gemini) : skill du style + consignes client + transcript + vidéo
                    → plan JSON (coupes, sous-titres par mot, scènes, overlays)
              ─► B-roll sous licence (Pexels + validation visuelle Gemini Flash)
              ─► résolution des temps (shared/plan.ts) ─► rendu Remotion ─► MP4 1080p
```

Le directeur ne calcule jamais de timecodes : il référence des **identifiants de mots** (`w12`) issus de la transcription. `resolvePlan()` convertit tout en secondes exactes, ce qui garantit des sous-titres et des coupes calés au mot.

Une **révision** renvoie au directeur le plan précédent, la timeline actuelle (pour comprendre « à 0:12 ») et la demande ; il renvoie le plan complet modifié, qui est re-rendu.

## Crédits

- Le prix est débité **au lancement** (transaction atomique), puis **remboursé automatiquement** si le rendu échoue ou est annulé.
- Le style Premium coûte **30 crédits**, chaque changement **10 crédits** (`styles/premium/style.json`).
- Les packs et leurs prix sont dans `src/lib/credits.ts`.
- Paiement : Stripe Checkout. Les crédits sont ajoutés par le webhook `/api/stripe/webhook` et, en secours, au retour sur `/credits`. Chaque paiement n'est crédité qu'une fois.

## Ajouter un style

Un style est un dossier dans `styles/` :

```
styles/<slug>/
  style.json       nom, prix, prix d'un changement, formats, renderer
  SKILL.md         les règles du directeur (découpage, design, animation)
  references/*.md  références optionnelles ajoutées au contexte
```

Puis :

```bash
npm run styles:sync
```

Le champ `renderer` désigne la composition Remotion qui sait dessiner ce style (`remotion/premium/` pour Premium). Un nouveau style visuellement différent demande sa propre composition ; un style qui réutilise le même vocabulaire visuel peut pointer sur `premium` avec un autre `SKILL.md`.

## Animations (skills d'animation)

`animations/<nom>/` contient des skills d'animation autonomes : `template.html` (GSAP ou three.js, protocole HyperFrames), `SKILL.md` et `anim.json` (moteur, durée, valeurs par défaut, champs requis, tonalité). Le directeur de **tous les styles** peut les insérer comme scène plein écran (`type: "animation"`) quand le discours s'y prête ; leurs sections « Spec » et « Taste » lui sont transmises.

Actuellement : `graph` (courbe + compteur), `map-route` (trajet sur ville 3D), `breakdown` (téléphone en vue éclatée 3D), `minimalistic-graphics` (marches en line-art).

Pour en ajouter une : déposez le dossier (template + SKILL.md), écrivez son `anim.json` sur le modèle des autres, puis `npm run styles:sync` (publie les templates et leur kit — gsap, three.js, polices — dans `public/anim-kit/`). Remotion charge le template d'origine et le cale image par image ; le rendu WebGL passe par `gl: "angle"`.

## Langues

La langue parlée est détectée automatiquement par whisper (`WHISPER_LANGUAGE` vide) ; on peut la forcer (`ar`, `fr`…). Les sous-titres restent dans la langue parlée. Les écritures de droite à gauche (arabe, hébreu) inversent la mise en page des sous-titres et utilisent Cairo / Amiri. Pour l'arabe, `WHISPER_MODEL="medium"` ou `"large-v3-turbo"` transcrit nettement mieux que `small` (plus lent, téléchargement plus lourd).

## Thèmes

`style.json` → `"theme"` : `premium` (bleu / blanc cassé) ou `mono` (noir et blanc strict : polices Poppins en minuscules, fonds normalisés en noir/blanc, orbes en anneaux fins). Le style **Minimal** utilise le moteur Premium avec le thème `mono`.

## Ce que le moteur Premium sait rendre

Sous-titres empilés (mot héros + petites amorces, révélation au mot, mode « ghost », highlight box), A-roll avec coupes et punch-in, cartes (S03/S04), orbes (S05), géométrie (S06), silhouette spotlight (S07), source/étude (S08), barres (S09), chronologie (S11), scène glow (S13), encart (S16), arc (S18), CTA (S19), B-roll Pexels étalonné (S02), logos/images du client en overlay.

Non disponibles pour l'instant (le directeur utilise le repli prévu par le skill) : collage photo (S10), annotation dessinée (S12), objet scientifique (S14), art classique (S15), interface sociale (S17), musique et SFX (déposez des pistes sous licence dans `storage/library/music/premium/` pour activer la musique).

## Avant d'héberger

- Base : passer `provider` à `postgresql` dans `prisma/schema.prisma`.
- Stockage : `storage/` est local ; le remplacer par un stockage objet (S3/R2).
- Worker : une machine avec CPU/GPU dédiée (le rendu Remotion est gourmand), ou Remotion Lambda.
- **Licence Remotion** : gratuite pour les individus et les entreprises de 3 personnes maximum ; au-delà, une licence entreprise est requise.
- Vérifiez vous-même les conditions de chaque banque de B-roll pour un usage SaaS commercial.
