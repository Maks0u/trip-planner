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
