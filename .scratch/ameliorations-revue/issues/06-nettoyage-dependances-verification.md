# 06 : Retirer les dépendances inutilisées et le code mort restant, et vérifier l'ensemble

**What to build:** Le projet ne déclare ni ne conserve plus les dépendances et chemins de code devenus inutiles après les refactorisations précédentes, et l'ensemble des correctifs de la revue est prouvé vert de bout en bout (unitaire, build et E2E carte/POI).

**Blocked by:** 03 : Créer la session d'édition POI et monter un popover partagé unique ; 04 : Fiabiliser la recherche de lieux : timeout, requête partagée et commit d'URL ; 05 : Optimiser et fiabiliser la carte, et charger MapLibre paresseusement

**Status:** ready-for-agent

- [ ] Les dépendances inutilisées `@base-ui/react`, `class-variance-authority`, `lodash.throttle`, `@types/lodash.throttle` et `react-hotkeys-hook` (vérifiées sans import résiduel au préalable) sont retirées du manifeste npm et du lockfile via npm, le lockfile restant compatible avec `npm ci`.
- [ ] Le hook de récupération de l'éditeur TipTap est simplifié pour supprimer le chemin multi-pages mort (l'extension pages n'étant pas enregistrée) et l'état associé devenu inutile, tout en conservant le comportement attendu par ses consommateurs.
- [ ] Les reliquats des lots précédents (`formatPoiText`, contexte de cycle de vie document séparé, registry générique d'écouteurs non typé, imports et exports devenus morts) ne sont plus référencés nulle part.
- [ ] La vérification complète `npm run typecheck`, `npm test` et `npm run build` passe (et confirme le découpage de chunk différé de MapLibre), et la suite E2E Playwright sur les parcours carte et POI passe.

## Comments
