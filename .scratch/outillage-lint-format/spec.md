# Spec : Outillage ESLint et Prettier

Status: ready-for-agent

## Problem Statement

Le dépôt mélange aujourd'hui deux styles de code : les fichiers applicatifs récents (points-virgules, apostrophes simples) et les fichiers copiés depuis le template TipTap (sans point-virgule, guillemets doubles), sans script de lint ni de formatage dans `package.json`. Cette dérive rend les diffs bruyants, laisse passer des imports inutilisés ou du code mort (comme ceux identifiés dans la revue de code) et ne dispose d'aucun garde-fou automatisé en intégration continue au-delà du typecheck, des tests et du build.

## Solution

Mettre en place **ESLint** (configuration flat moderne, adaptée à TypeScript, React et aux hooks React) et **Prettier** pour le formatage, avec des scripts npm explicites de vérification et de correction, une configuration `.gitignore`/ignores cohérente, l'intégration au workflow CI existant et un commit de reformatage purement mécanique séparé de toute modification fonctionnelle. ESLint gère les règles de qualité de code (imports inutilisés, hooks, erreurs de logique courantes) et Prettier le formatage, sans chevauchement de règles conflictuelles.

## User Stories

1. En tant que développeur ou agent contribuant au projet, je veux disposer d'une commande `npm run lint` qui vérifie statiquement le code TypeScript/React, afin de détecter rapidement imports inutilisés, variables mortes et mauvais usages des hooks React.
2. En tant que développeur, je veux disposer d'une commande `npm run lint:fix` (ou `npm run lint -- --fix` documentée) qui corrige automatiquement les problèmes sûrs, afin de gagner du temps lors des refactorisations.
3. En tant que développeur, je veux qu'une commande `npm run format` applique un formatage uniforme à tout le code source et de test, afin de ne plus voir se mélanger deux styles dans les fichiers.
4. En tant que développeur, je veux qu'une commande `npm run format:check` vérifie que le formatage est conforme sans modifier les fichiers, afin de l'utiliser dans un contrôle automatisé.
5. En tant que mainteneur du dépôt, je veux que Prettier et ESLint ne se battent pas sur les règles de style (points-virgules, guillemets, largeur de ligne), afin que `lint` et `format` puissent passer ensemble sans corrections contradictoires.
6. En tant que mainteneur du dépôt, je veux que la CI (workflow GitHub Actions existant) exécute `npm run lint` et `npm run format:check` avant les tests et le build, afin d'empêcher toute nouvelle régression de style ou d'imports morts sur la branche principale.
7. En tant que développeur, je veux que les fichiers générés ou produits par les outils (`node_modules`, `dist`, rapports Playwright, résultats de tests, lockfile) soient ignorés par ESLint et Prettier, afin de ne pas recevoir d'erreurs sur des artefacts non maintenus à la main.
8. En tant que développeur, je veux que les tests Vitest (globals ou imports explicites selon le code actuel), les fichiers Playwright E2E et les fichiers de configuration Vite/TypeScript soient correctement couverts sans faux positifs de variables indéfinies (`process`, `console`, globales navigateur vs Node).
9. En tant que relecteur de code, je veux que l'introduction initiale des outils soit isolée de tout changement de comportement fonctionnel (reformatage mécanique d'un côté, corrections de règles de lint strictement sûres et vérifiées de l'autre), afin de pouvoir relire la PR facilement et faire confiance à `npm test` et aux tests E2E.
10. En tant que développeur utilisant l'IDE, je veux pouvoir utiliser les extensions VS Code ESLint et Prettier standards avec la configuration flat du projet sans configuration supplémentaire obscure, afin d'avoir des diagnostics immédiats dans l'éditeur.

## Implementation Decisions

- **Choix des outils et versions** : ESLint 9+ avec configuration plate (`eslint.config.js` ou `eslint.config.mjs`, le projet étant en `"type": "module"`), `typescript-eslint` (config flat `recommended` — sans imposer `recommendedTypeChecked` au premier jet si le coût en corrections est trop élevé ou la compatibilité avec TypeScript `^7.1.2` pose problème ; décider selon le test réel d'installation et le documenter), `@eslint/js`, `eslint-plugin-react-hooks` (règles `rules-of-hooks` en erreur et `exhaustive-deps` en avertissement ou erreur selon le volume constaté — viser zéro erreur sur le code existant après corrections sûres) et `eslint-config-prettier` pour désactiver les règles de formatage d'ESLint.
- **Points de vigilance compatibilité TypeScript 7** : le projet utilise `typescript: ^7.1.2` (et `typecheck` via `tsc --noEmit && tsc -p tsconfig.e2e.json --noEmit`). Vérifier que la version installée de `typescript-eslint` fonctionne avec cette version de TypeScript ; si un parser bug sur TS 7, épingler une version compatible ou configurer les projets lintés explicitement dans `languageOptions.parserOptions` (sans faire échouer `npm run typecheck` qui doit continuer d'utiliser la configuration TypeScript existante). Éviter d'ajouter `eslint-plugin-react` complet si les règles JSX essentielles sont couvertes par le parser TS + react-hooks afin de limiter le poids et les faux positifs ; seul `eslint-plugin-react-refresh` peut être envisagé s'il passe proprement (sinon non requis).
- **Prettier** : installer `prettier` en `devDependencies` avec un `.prettierrc` (ou `prettier.config.js`) simple et explicite qui officialise un style unique pour tout le dépôt (choix : points-virgules `true` et quotes simples `singleQuote: true` comme la majorité du code applicatif métier, largeur de ligne 100 — la migration des fichiers template se fait alors lors du reformatage global unique), plus `.prettierignore` couvrant au minimum `node_modules`, `dist`, `playwright-report`, `test-results`, `package-lock.json`.
- **Ignores ESLint** : configurer `ignores` pour `node_modules/**`, `dist/**`, `playwright-report/**`, `test-results/**` (et les éventuels fichiers générés). Déclarer les environnements globaux adéquats via `globals` (browser pour `src` hors tests node, node pour `vite.config.ts` / `e2e` / scripts, Vitest globals si nécessaire même si les tests importent explicitement `describe`/`it`/`expect`).
- **Scripts `package.json`** : ajouter
  - `"lint": "eslint ."`
  - `"lint:fix": "eslint . --fix"`
  - `"format": "prettier --write ."`
  - `"format:check": "prettier --check ."`
  (ou cibler explicitement `{src,e2e}/**` et les fichiers de config racine pour éviter de reformater des markdown/specs de `.scratch` si non souhaité — **décision retenue** : limiter Prettier à `src`, `e2e` et aux fichiers de config racine `{*.ts,*.js,*.mjs,*.json,index.html}` plutôt que tout le markdown, afin de ne pas reformater massivement `.scratch/`, `GLOSSARY.md`, `README.md` et `improvements.md`). Préciser la commande exacte dans `format`/`format:check` de manière cohérente.
- **Règles strictement non fonctionnelles sur le code existant** : ne pas activer de règles imposant un refactoring comportemental massif (ex. `no-explicit-any` en erreur sur les templates copiés : le passer en `warn` ou le laisser hors règles bloquantes pour ce premier passage, tout comme les règles de `no-unused-vars` doivent ignorer les arguments préfixés `_` via `argsIgnorePattern: '^_'`). Corriger les imports/variables inutilisés détectés (en tenant compte de leur suppression prévue dans `ameliorations-revue` — coordonner l'ordre de merge si les deux lots sont développés en parallèle).
- **CI** : dans `.github/workflows/deploy-pages.yml`, ajouter les étapes `Lint` (`npm run lint`) et `Prettier check` (`npm run format:check`) dans le job `verify` juste après `Typecheck` et avant `Unit tests`.
- **Stratégie de livraison en deux temps** : séparer logiquement (commits distincts si le livreur le permet, ou clairement délimités) (1) l'ajout de la configuration, des dépendances et des scripts, et (2) le reformatage Prettier mécanique global du périmètre retenu ainsi que les corrections de lint minimales, sans aucun changement de logique applicative. `package-lock.json` est régénéré via `npm install` et doit rester compatible avec `npm ci`.
- **Coordination avec `ameliorations-revue`** : `ameliorations-revue` prévoit de supprimer des dépendances npm inutilisées (`lodash.throttle`, etc.). Le lint (`no-unused-vars` / imports inutilisés) ne remplace pas cette suppression du `package.json` ; si le lint s'exécute avant cette suppression, les seules dépendances déclarées non importées ne provoquent pas d'erreur ESLint par défaut (pas de règle `import/no-extraneous-dependencies` ajoutée à ce lot).

## Testing Decisions

- **Ce qui fait un bon test** : pour de l'outillage, le « test » est l'exécution réelle des commandes et leur capacité à détecter une violation volontaire. Pas de tests unitaires Vitest ajoutés pour tester ESLint ou Prettier eux-mêmes.
- **Vérifications attendues** :
  - `npm run lint`, `npm run format:check`, `npm run typecheck` et `npm test` passent tous à zéro erreur sur l'état final du lot.
  - Test de fumée négatif manuel (non commité) : introduire temporairement une variable inutilisée et un défaut de formatage dans un fichier source, constater que `npm run lint` et `npm run format:check` échouent avec un code de sortie non nul, puis restaurer le fichier.
  - `npm run build` passe ; un sous-ensemble représentatif de tests E2E (ou la suite complète `npm run test:e2e` si l'environnement le permet) confirme que le reformatage n'a cassé aucun import ni JSX.

## Out of Scope

- L'adoption d'une autre chaîne d'outillage (Biome, oxlint) : le périmètre demandé est explicitement ESLint + Prettier.
- Le formatage forcé de tous les fichiers Markdown du dépôt (notamment `.scratch/` et la documentation), sauf décision future de l'élargir.
- Le passage à `typescript-eslint` en mode `strict-type-checked` complet, la règle de pureté React compilateur, ou la correction de problèmes architecturaux profonds détectés par le lint : ceux-ci restent du travail ultérieur.
- Les corrections de code mort/dépendances de la revue couvertes par `ameliorations-revue` (hors retrait des imports devenus inutilisés signalés par ESLint).

## Further Notes

- Penser à vérifier que `.github/workflows/deploy-pages.yml` conserve `npm ci` (et non `npm install`) et que l'ordre des étapes CI échoue vite et à moindre coût (typecheck/lint/format avant l'installation des navigateurs Playwright).
- Documenter brièvement les scripts `lint` et `format` dans `README.md` (section développement/commandes existante) pour que les contributeurs les connaissent.
