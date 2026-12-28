# 01 : Extraire le module de domaine Itinéraires et le projeter sur la carte

**What to build:** Les règles qui définissent les Itinéraires, l'ordre des Étapes, les POIs orphelins et le découpage des tracés s'expriment et se testent dans un module métier parlant le vocabulaire du glossaire, sans dépendre de GeoJSON, de MapLibre, de React ni de l'interface de l'éditeur, tandis que la carte reçoit exactement les mêmes données qu'avant.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Un module de domaine dédié expose une représentation métier d'une occurrence de POI (attributs bruts `label`, `lat`, `lng` et coordonnées géographiques résolues ou `null`), d'un Itinéraire (Étapes ordonnées, y compris celles à coordonnées invalides, et segments de parcours limités aux suites d'au moins deux Étapes valides consécutives) et d'une extraction principale renvoyant les Itinéraires non vides, les POIs orphelins et de quoi obtenir toutes les occurrences de POIs valides pour les marqueurs.
- [ ] La résolution des coordonnées réutilise le module de coordonnées existant (`parseCoordinate` et bornes géographiques) ; le module de domaine n'importe ni MapLibre, ni React, ni l'interface `Editor`.
- [ ] Chaque liste à puces contenant au moins un POI constitue un Itinéraire indépendant ; une liste sans POI n'en crée pas ; l'ordre des Étapes suit l'ordre de lecture (plusieurs POIs dans une puce, texte intermédiaire ignoré) ; deux occurrences d'un même lieu restent indépendantes.
- [ ] Un POI hors de toute liste à puces est un POI orphelin et ne participe à aucun tracé ; deux listes distinctes ne sont jamais reliées ; une Étape aux coordonnées invalides reste dans les Étapes de lecture tout en fermant le segment courant sans liaison inventée ; aucun segment de moins de deux points n'est produit.
- [ ] L'index de parcours `routeIndex` (incrémenté par liste à puces contenant au moins un POI, même sans segment affichable) et le comportement de collecte des POI descendants de listes (y compris listes imbriquées présentes dans un JSON importé) sont préservés et couverts par un test documenté.
- [ ] La projection GeoJSON existante (`derivePoiFeatureCollection`, `deriveRouteFeatureCollection`, `computePoiBounds` et leurs types exportés) conserve exactement ses signatures, ses propriétés `{ label, lat, lng }` et sa sortie en déléguant toute la logique métier au module de domaine.
- [ ] Les règles de parcours propres aux listes et POIs vivent dans le module de domaine ; le walker générique de parcours du document est absorbé ou internalisé comme utilitaire interne au domaine et ne porte plus de règle métier implicite dans l'adaptateur carte.
- [ ] Une suite de tests dédiée au module de domaine vérifie Itinéraires, Étapes, segments, POIs orphelins et occurrences répétées sans assertion sur les enveloppes GeoJSON ; les tests existants de projection GeoJSON restent verts sans modification de comportement ; le libellé de repli de popup et `map-view.ts` ne sont pas modifiés.
- [ ] `npm run typecheck` et `npm test` passent.

## Comments
