# Trip Planner

Application web statique permettant de préparer un voyage dans un document enrichi de POIs et d’itinéraires affichés sur une carte.

## Fonctionnalités

- Rédaction riche avec TipTap : titres, gras, italique, listes à puces, annuler et rétablir.
- Insertion et modification de POIs avec un libellé et des coordonnées, affichés sur la carte avec regroupement en clusters et consultation en lecture seule.
- Tracé des itinéraires sur la carte à partir des POIs organisés en listes à puces.
- Import et export du document au format JSON.
- Sauvegarde automatique dans le stockage local du navigateur et restauration après rechargement.
- Recherche de lieux avec Nominatim pour renseigner les POIs dans le formulaire.

## Fond de carte

Par défaut, MapLibre utilise le style OpenFreeMap Liberty (`https://tiles.openfreemap.org/styles/liberty`), défini par `DEFAULT_MAP_STYLE_URL` dans `src/map-view.ts`.

Pour changer le fond de carte sans refonte, définissez `VITE_MAP_STYLE_URL` avec l’URL d’un style compatible MapLibre. Par exemple, dans `.env.production` :

```dotenv
VITE_MAP_STYLE_URL=https://example.com/styles/mon-style.json
```

Vous pouvez également fournir cette variable d’environnement au moment du build :

```bash
VITE_MAP_STYLE_URL=https://example.com/styles/mon-style.json npm run build
```

Comme les variables `VITE_*` sont incorporées par Vite au moment du build, toute modification de cette variable nécessite un nouveau build puis un redéploiement de `dist/`. Il n’existe pas de réglage d’interface permettant de changer le fond de carte à l’exécution dans un build déjà publié.

## Prérequis

- Node.js (vérifié avec Node v26.12.1)
- npm (vérifié avec npm 11.20.0)

## Installation

```bash
npm install
```

## Commandes

| Commande | Description |
| --- | --- |
| `npm run dev` | Lance le serveur de développement Vite |
| `npm run typecheck` | Vérifie les types TypeScript (`tsc --noEmit`) |
| `npm test` | Exécute les tests automatisés (`vitest run`) |
| `npm run build` | Produit le build statique dans `dist/` (`vite build`) |
| `npm run preview` | Sert localement le build de production produit dans `dist/` |
| `npm run test:e2e` | Construit le site puis exécute les tests Playwright hermétiques sous `/trip-planner/` |
| `npm run test:e2e:pages` | Exécute le smoke test réel sur le site GitHub Pages publié |
| `npm run serve:e2e` | Sert le build `dist/` sous `/trip-planner/` pour l’inspecter ou cibler manuellement le smoke test |

## Tests de bout en bout (Playwright)

Installer Chromium et ses dépendances système une fois sur le poste :

```bash
npx playwright install --with-deps chromium
```

La suite locale `npm run test:e2e` sert le build de production sous `/trip-planner/` avec un style de carte minimal local et une recherche Nominatim simulée. Elle couvre la visibilité des POIs sur la carte, le rechargement local, l'import/export JSON, la recherche simulée, les itinéraires, les clusters et l'échec visible du fond de carte. Les captures d'écran ne concernent que le canvas local déterministe pour les itinéraires et clusters.

Le smoke test `npm run test:e2e:pages` cible par défaut `https://maks0u.github.io/trip-planner/` (surchargeable avec `PAGES_URL`) et utilise réellement OpenFreeMap. Il s'exécute après le déploiement : un échec signale une publication défaillante mais n'annule pas automatiquement la version en ligne.

En cas d'échec, les captures, traces, vidéos et rapports JUnit/HTML sont conservés dans `test-results/` et `playwright-report/`, puis publiés comme artefacts GitHub Actions pendant 30 jours.

## Déploiement statique

Le résultat de `npm run build` dans le dossier `dist/` est autonome et peut être servi par n'importe quel hébergeur statique, sans compte ni serveur applicatif dédié.

### GitHub Pages

Le workflow `.github/workflows/deploy-pages.yml` exécute les vérifications sur les pull requests et les pushes vers `develop` ou `main`. Sur `main` (ou sur déclenchement manuel via *Actions → workflow_dispatch*), il déploie le site sur GitHub Pages après passage de `npm run typecheck`, `npm test`, des tests Playwright locaux et de `npm run build`, puis lance le smoke test réel du site publié.

Configuration unique à effectuer côté GitHub : *Settings → Pages → Build and deployment → Source: GitHub Actions*.

## Service de recherche de lieux (Nominatim)

La recherche de POI interroge par défaut le service public OpenStreetMap Nominatim (`https://nominatim.openstreetmap.org/search`). L'URL est modifiable à l'exécution depuis **Paramètres du service de recherche** dans le formulaire de POI.

Point de vigilance concernant la politique d'identification Nominatim : depuis une application web statique, le navigateur ne permet pas de définir librement les en-têtes `User-Agent` ou `Referer`. L'identification effective transmise dépend donc de la politique de référent (`Referrer-Policy`) du navigateur et de l'hébergement réel. Ce point doit être vérifié sur l'environnement de déploiement cible et ne peut pas être garanti par des tests automatisés simulés.
