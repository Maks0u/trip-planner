# Trip Planner

Application web statique permettant de rédiger un document de voyage dans un éditeur TipTap (tranche initiale : édition d'un paragraphe dans un document vierge).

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

## Déploiement statique

Le résultat de `npm run build` dans le dossier `dist/` est autonome et peut être servi par n'importe quel hébergeur statique, sans compte ni serveur applicatif dédié.

## Service de recherche de lieux (Nominatim)

La recherche de POI interroge par défaut le service public OpenStreetMap Nominatim (`https://nominatim.openstreetmap.org/search`). L'URL est modifiable à l'exécution depuis **Paramètres du service de recherche** dans le formulaire de POI.

Point de vigilance concernant la politique d'identification Nominatim : depuis une application web statique, le navigateur ne permet pas de définir librement les en-têtes `User-Agent` ou `Referer`. L'identification effective transmise dépend donc de la politique de référent (`Referrer-Policy`) du navigateur et de l'hébergement réel. Ce point doit être vérifié sur l'environnement de déploiement cible et ne peut pas être garanti par des tests automatisés simulés.
