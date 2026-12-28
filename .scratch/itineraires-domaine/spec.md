# Spec : Module de domaine pour Itinéraires, Étapes et POIs orphelins

Status: ready-for-agent

## Problem Statement

Le glossaire du projet définit les notions de Point d'intérêt (POI), Étape, Itinéraire et POI orphelin, et la spec Carte précise comment ils s'affichent. Pourtant, dans le code, seul le POI possède un module métier identifiable ; les règles qui font qu'une liste à puces est un Itinéraire, que l'ordre de lecture des POIs dans la liste donne l'ordre des Étapes, que les POIs hors liste sont des POIs orphelins et qu'une coordonnée invalide interrompt un tracé n'existent que sous forme de boucles de construction GeoJSON (`deriveRouteFeatureCollection` et `derivePoiFeatureCollection` dans `map-data.ts`). Pour comprendre ou modifier une règle métier de parcours, il faut lire et tester des structures GeoJSON, et `document-traversal.ts` est un utilitaire générique à un seul consommateur sans vocabulaire du domaine.

## Solution

Extraire un module de domaine nommé d'après le glossaire (module « Itinéraires ») qui possède l'interprétation métier du document de voyage : extraction des Itinéraires indépendants à partir des listes à puces, ordre des Étapes dans chaque Itinéraire, identification des POIs orphelins, validité des coordonnées et découpage des segments de tracé. Le module `map-data.ts` devient un adaptateur mince qui projette cette sortie de domaine en FeatureCollections GeoJSON pour la carte, en conservant les signatures consommées par `MapView`. La règle métier existante de la liste à puces (ticket 04 de la carte) est strictement préservée.

## User Stories

1. En tant que voyageur, je veux que chaque liste à puces contenant des POIs constitue un Itinéraire indépendant, afin de représenter plusieurs parcours distincts dans un même voyage sans les relier entre eux.
2. En tant que voyageur, je veux que deux listes à puces distinctes ne produisent jamais de liaison entre leur dernier POI et le premier POI de la suivante, afin que la carte ne dessine pas de trajet que je n'ai pas défini.
3. En tant que voyageur, je veux que l'ordre des Étapes d'un Itinéraire suive l'ordre de lecture des POIs dans la liste (y compris plusieurs POIs dans une même puce et texte intermédiaire ignoré), afin de refléter exactement mon document.
4. En tant que voyageur, je veux qu'une liste à puces sans aucun POI ne crée pas d'Itinéraire vide parasite, afin que la numérotation/indexation des parcours reste cohérente avec les parcours réels.
5. En tant que voyageur, je veux qu'une liste à un seul POI valide constitue bien un Itinéraire d'une Étape (visible comme point sans ligne de liaison), afin de visualiser un parcours encore incomplet.
6. En tant que voyageur, je veux que les POIs situés hors de toute liste à puces soient identifiés comme des POIs orphelins, afin de les repérer sans les rattacher à un parcours.
7. En tant que voyageur, je veux que les définitions répétées d'un même lieu restent des occurrences indépendantes (comme l'indique le glossaire : deux définitions d'un même lieu sont indépendantes), afin qu'aucune fusion ne perde une occurrence du document.
8. En tant que voyageur, je veux qu'une Étape aux coordonnées vides, non numériques ou hors bornes géographiques reste dans l'ordre de lecture de son Itinéraire tout en n'apparaissant pas comme point invalide et en interrompant le segment de ligne à cet endroit, afin de ne pas voir de liaison inventée au-dessus d'une étape incomplète.
9. En tant que voyageur, je veux qu'un segment de tracé ne soit matérialisé que lorsqu'il relie au moins deux Étapes consécutives valides, afin de ne pas produire de `LineString` dégénérée.
10. En tant que mainteneur du projet, je veux lire et tester ces règles dans une interface qui parle de Itinéraire, Étape et POI orphelin plutôt que de FeatureCollection GeoJSON, afin de faire évoluer les règles métier sans dépendre du format de rendu cartographique.
11. En tant que voyageur, je veux que l'affichage sur la carte (points de tous les POIs à coordonnées valides, tracés, bornes de cadrage, clustering) reste strictement identique à aujourd'hui après cette extraction, afin de ne constater aucune régression visuelle.

## Implementation Decisions

- **Nouveau module de domaine** : créer un module dédié (par exemple `itineraires.ts`) qui parle le vocabulaire de `GLOSSARY.md`. Il ne dépend ni de MapLibre ni de React ni de l'interface `Editor` (entrée : le JSON du document ProseMirror, `JSONContent`). Il s'appuie sur `coordinates.ts` pour `parseCoordinate` et les bornes `LATITUDE_MIN/MAX`, `LONGITUDE_MIN/MAX`.
- **Modèle de domaine exposé** (types indicatifs, à affiner à l'implémentation sans changer l'esprit) :
  - une `Etape` représente une occurrence de POI dans l'ordre de lecture : attributs `label`, `lat`, `lng` bruts (chaînes, comme dans le document) et `coordinates: [lng, lat] | null` (coordonnées géographiques résolues si valides, `null` sinon) ;
  - un `Itineraire` possède ses `etapes` ordonnées (toutes les occurrences de POIs de la liste, y compris celles à coordonnées invalides pour ne pas perdre l'information d'interruption) et expose les segments de parcours sous forme de suites d'Étapes valides consécutives d'au moins deux éléments (ou coordonnées de segments équivalentes) ;
  - une fonction d'extraction principale (ex. `extractDocumentParcours(doc)` ou `extractItineraires(doc)`) renvoie `{ itineraires: Itineraire[], poisOrphelins: PoiOccurrence[] }` (noms de champs français ou anglais cohérents avec le style du code existant, l'essentiel étant la sémantique : Itinéraires non vides uniquement, POIs hors listes à puces regroupés en POIs orphelins). Une fonction ou champ dérivé fournit aussi la liste complète des occurrences de POIs (pour les marqueurs de la carte, qui incluent Étapes valides et POIs orphelins valides sans distinction de tracé).
- **Règle exacte de découpage à préserver** : à l'intérieur d'un Itinéraire (liste à puces), on parcourt les POIs dans l'ordre de lecture ; un POI à coordonnées invalides ferme le segment courant sans le relier au suivant ; à la fermeture d'un segment, un `LineString` n'est émis que si le segment contient au moins deux points valides. L'index de parcours `routeIndex` utilisé aujourd'hui (incrémenté par liste à puces contenant au moins un POI, même si ses coordonnées sont toutes invalides ou s'il n'a produit aucun segment ≥ 2 points) est conservé à l'identique pour ne pas changer les propriétés GeoJSON des routes.
- **Frontière de parcours du document** : les règles de parcours propres aux Itinéraires/POIs (quels nœuds sont des `bulletList`, recherche des `poi` descendants dans l'ordre de lecture, POIs hors `bulletList` = non englobés dans une liste à puces) vivent dans le module de domaine. Le walker générique `document-traversal.ts` peut être absorbé dans ce module si c'est son seul consommateur restant, ou conservé comme petit utilitaire interne au domaine ; il ne fuit plus dans `map-data.ts` comme porteur implicite des règles métier.
- **`map-data.ts` redevient un adaptateur GeoJSON** : `derivePoiFeatureCollection(doc)` (tous les POIs à coordonnées valides du document, avec leurs `properties` `{ label, lat, lng }` bruts), `deriveRouteFeatureCollection(doc)` (segments ≥ 2 points des Itinéraires avec `routeIndex` identique à l'actuel) et `computePoiBounds(collection)` conservent leurs signatures et types exportés actuels (`PoiFeatureCollection`, `RouteFeatureCollection`, etc.) car `map-view.ts` et les tests existants les consomment. La logique de filtrage métier et de segmentation est déléguée au nouveau module.
- **Libellés** : l'alignement du libellé de repli de popup (« POI » via `formatPoiLabel`) est déjà traité dans la spec `ameliorations-revue` ; le présent lot n'y touche pas pour éviter les conflits.

## Testing Decisions

- **Ce qui fait un bon test** : viser l'interface de domaine du nouveau module en assertant sur les Itinéraires retournés (nombre d'Itinéraires, ordre et contenu des Étapes, POIs orphelins, segmentation métier), sans dupliquer la vérification des enveloppes GeoJSON qui appartient déjà à l'adaptateur. Les tests de `map-data.test.ts` existants continuent de valider la projection GeoJSON de bout en bout et doivent rester verts sans modification de comportement.
- **Modules testés et prior art** :
  - Nouveau fichier de tests du module de domaine (ex. `src/itineraires.test.ts`), s'inspirant des cas documentaires de `src/map-data.test.ts` (lignes ~175–391) mais écrits contre le vocabulaire du domaine : deux listes à puces → deux Itinéraires indépendants ; liste sans POI ignorée ; texte libre mêlé dans une puce sans effet sur l'ordre ; plusieurs POIs dans une même puce dans l'ordre de lecture ; Étape seule → Itinéraire sans segment de ligne ; coordonnées invalides (vide, texte non numérique, latitude/longitude hors bornes) → interruption de la séquence d'Étapes valides sans effacer l'Étape du modèle de lecture, segments résultants limités aux runs ≥ 2 ; POIs hors liste → POIs orphelins ; deux POIs de même libellé/coordonnées → deux occurrences indépendantes ; liste imbriquée non produite par l'éditeur mais présente dans un JSON importé : conserver le comportement de parcours actuel (ordre de collecte des nœuds POI descendants de la liste) et le documenter par un test.
  - `map-data.test.ts` (prior art existant) reste la preuve que l'adaptateur GeoJSON n'a pas changé de sortie ; `npm run typecheck` et `npm test` doivent passer. Aucun test E2E nouveau n'est requis.

## Out of Scope

- Toute évolution des règles métier (ex. changer ce qu'est un Itinéraire, supporter les listes ordonnées ou imbriquées comme parcours, calculer des itinéraires routiers réels via une API externe au lieu de lignes droites, fusionner les POIs par identité).
- La modification de `map-view.ts` (hors adaptation de typage si strictement nécessaire, qui ne devrait pas l'être puisque les signatures de `map-data.ts` sont conservées).
- Le schéma unique du contrat JSON (candidat B) et l'outillage ESLint/Prettier, couverts par leurs specs respectives.

## Further Notes

- Le glossaire (`GLOSSARY.md`) reste la référence terminologique. Si le nommage des types exportés nécessite une variante française ou anglaise, privilégier la clarté métier sans créer de synonymes contradictoires avec le glossaire (Itinéraire, Étape, POI orphelin).
- Lancer en fin d'implémentation `npm run typecheck` et `npm test` (et `e2e/carte.spec.ts` via Playwright si un doute subsiste sur l'identité du rendu carte).
