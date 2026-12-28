# 06 : Retirer les dépendances inutilisées et le code mort restant, et vérifier l'ensemble

**What to build:** Le projet ne déclare ni ne conserve plus les dépendances et chemins de code devenus inutiles après les refactorisations précédentes, et l'ensemble des correctifs de la revue est prouvé vert de bout en bout (unitaire, build et E2E carte/POI).

**Blocked by:** 03 : Créer la session d'édition POI et monter un popover partagé unique ; 04 : Fiabiliser la recherche de lieux : timeout, requête partagée et commit d'URL ; 05 : Optimiser et fiabiliser la carte, et charger MapLibre paresseusement

**Status:** done

- [x] Les dépendances inutilisées `@base-ui/react`, `class-variance-authority`, `lodash.throttle`, `@types/lodash.throttle` et `react-hotkeys-hook` (vérifiées sans import résiduel au préalable) sont retirées du manifeste npm et du lockfile via npm, le lockfile restant compatible avec `npm ci`.
- [x] Le hook de récupération de l'éditeur TipTap est simplifié pour supprimer le chemin multi-pages mort (l'extension pages n'étant pas enregistrée) et l'état associé devenu inutile, tout en conservant le comportement attendu par ses consommateurs.
- [x] Les reliquats des lots précédents (`formatPoiText`, contexte de cycle de vie document séparé, registry générique d'écouteurs non typé, imports et exports devenus morts) ne sont plus référencés nulle part.
- [x] La vérification complète `npm run typecheck`, `npm test` et `npm run build` passe (et confirme le découpage de chunk différé de MapLibre), et la suite E2E Playwright sur les parcours carte et POI passe.

## Comments

- Vérifié indépendamment : `npm test` (160 tests), `npm run typecheck` et `npm run build` passent (MapLibre isolé dans le chunk différé `map-pane`, absent du chunk initial), ainsi que les 22 tests E2E Playwright chromium. Lockfile vérifié compatible avec `npm ci` (dry-run).
- Stabilisation complémentaire du repli `Suspense` validée (`shell.spec.ts` répété 10 fois vert, commit `406f8ca`).
