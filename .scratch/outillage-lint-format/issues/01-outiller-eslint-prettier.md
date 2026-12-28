# 01 : Outiller ESLint et Prettier et assainir le code existant

**What to build:** Un développeur ou un agent contribuant au projet dispose de commandes npm explicites de lint et de formatage qui s'exécutent sans conflit l'une avec l'autre et passent à zéro erreur sur l'état du dépôt, avec un style unique et sans modifier le comportement fonctionnel de l'application.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] ESLint 9+ (configuration flat), `typescript-eslint` (config `recommended`, compatibilité vérifiée avec la version de TypeScript du projet et documentée), `@eslint/js` et `eslint-plugin-react-hooks` (`rules-of-hooks` en erreur, `exhaustive-deps` en avertissement ou erreur selon le volume constaté, visant zéro erreur après corrections sûres) sont installés et configurés, avec `eslint-config-prettier` en fin de chaîne pour désactiver toute règle de formatage conflictuelle.
- [ ] Prettier est installé avec une configuration explicite officialisant le style majoritaire (points-virgules, apostrophes simples, largeur de ligne 100) et un `.prettierignore` couvrant au minimum `node_modules`, `dist`, `playwright-report`, `test-results` et le lockfile.
- [ ] La configuration ESLint ignore les artefacts générés, déclare les globals browser / Node / Vitest adaptés aux sources, tests, fichiers E2E et fichiers de config, n'active pas de règles imposant un refactoring comportemental massif (`no-explicit-any` non bloquant, variables/arguments préfixés `_` ignorés) et ne dépend pas de `eslint-plugin-react` complet.
- [ ] Les scripts `lint` (`eslint .`), `lint:fix` (`eslint . --fix`), `format` et `format:check` sont ajoutés au manifeste npm ; `format` et `format:check` se limitent au code `src`, `e2e` et aux fichiers de configuration racine concernés (pas de reformatage des Markdown ni de `.scratch/`).
- [ ] Le reformatage mécanique global du périmètre retenu et les corrections de lint minimales et sûres (dont retrait des imports devenus inutilisés) sont livrés sans changement de logique applicative, de préférence dans des commits séparés de l'ajout de configuration.
- [ ] `npm run lint`, `npm run format:check`, `npm run typecheck` (inchangé), `npm test` et `npm run build` passent à zéro erreur ; un test de fumée négatif manuel (non commité) confirme que `lint` et `format:check` échouent sur une violation volontaire.
- [ ] Le lockfile est régénéré via npm et compatible avec `npm ci` ; les scripts `lint` et `format` sont brièvement documentés dans le README.

## Comments
