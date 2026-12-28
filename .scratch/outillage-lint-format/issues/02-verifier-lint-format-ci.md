# 02 : Faire vérifier lint et formatage en intégration continue

**What to build:** Toute pull request ou poussée sur les branches suivies échoue rapidement en CI si le lint ou le formatage n'est pas conforme, avant l'installation des navigateurs Playwright et avant les tests et le build.

**Blocked by:** 01 : Outiller ESLint et Prettier et assainir le code existant

**Status:** ready-for-agent

- [ ] Le workflow GitHub Actions existant ajoute dans le job `verify` une étape `Lint` exécutant `npm run lint` et une étape `Prettier check` exécutant `npm run format:check`.
- [ ] Ces étapes s'exécutent juste après `Typecheck` et avant `Unit tests`, l'installation de Chromium Playwright et le build.
- [ ] L'installation des dépendances du job conserve `npm ci` (pas de `npm install`) et le cache npm existant.
- [ ] Le fichier de workflow YAML est syntaxiquement valide et les commandes invoquées passent localement sur l'état final de la branche.

## Comments
