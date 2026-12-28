# Spec : Schéma unique du contrat d'échange du document

Status: ready-for-agent

## Problem Statement

Le format d'échange JSON version 1 d'un document de voyage est aujourd'hui décrit deux fois : d'un côté par les extensions TipTap et ProseMirror (nœuds `doc`, `paragraph`, `heading`, `text`, `bulletList`, `listItem` aplati, `poi`, marques `bold` et `italic`), de l'autre par une liste blanche écrite à la main et une dizaine de validateurs quasi identiques dans la lecture de fichier JSON. Toute évolution d'un nœud, d'un attribut (par exemple les attributs d'un Point d'intérêt — POI) ou d'un niveau de titre oblige à modifier les deux endroits. Les tests de schéma de l'éditeur s'appuient eux aussi sur des listes de noms de nœuds et de marques maintenues à la main, ce qui permet à l'éditeur et à l'import de diverger silencieusement et menace la promesse de cohérence du format de fichier.

## Solution

Introduire un module descriptif unique du contrat d'échange du document (schéma déclaratif des nœuds autorisés, de leurs clés JSON permises, de leurs attributs avec type et valeur par défaut, des marques permises et des niveaux de titre autorisés) qui devient la source de vérité partagée :

- l'import (`parseDocumentFile`) dérive sa validation de ce descriptif au lieu des ensembles de clés et validateurs codés en dur, tout en conservant le contrat public `parse · serialize · isDirty`, la version de format `1` et la rétrocompatibilité stricte des fichiers existants ;
- la création de l'éditeur (`createEditorExtensions`, configuration des titres, attributs du `PoiNode`, liste à puces plate) s'aligne sur les mêmes constantes et descriptifs, sans casser les comportements spécifiques de l'éditeur (raccourcis, règles de saisie/paste POI, liste à un seul niveau, isolation de l'historique).

## User Stories

1. En tant que voyageur, je veux qu'un fichier JSON que j'exporte puisse toujours être réimporté sans erreur, afin de conserver et partager mes voyages en confiance.
2. En tant que voyageur, je veux que tous mes fichiers version 1 existants (titres de niveaux 1 à 6, gras, italique, listes à puces, POIs avec libellé et coordonnées textuelles) restent acceptés à l'import, afin de ne perdre aucun document antérieur.
3. En tant que voyageur, je veux qu'un fichier contenant un nœud inconnu, une propriété non prévue, une marque non supportée, une version différente de 1 ou un niveau de titre hors 1–6 soit refusé proprement avec un message d'erreur français, afin de comprendre pourquoi le fichier ne peut pas être ouvert.
4. En tant que mainteneur du projet, je veux décrire les nœuds, attributs, clés et marques permis en un seul endroit, afin que l'éditeur et l'import ne puissent plus diverger lors d'une évolution du modèle.
5. En tant que mainteneur du projet, je veux que l'ajout d'un nouvel attribut POI ou d'un nouveau nœud autorisé ne nécessite la mise à jour que d'une seule description déclarative (hors comportement UI propre), afin de réduire le coût et le risque des évolutions.
6. En tant que mainteneur du projet, je veux que les tests de cohérence du schéma génèrent leurs attentes depuis le descriptif plutôt que de dupliquer des listes blanches manuelles, afin qu'un oubli dans une liste de test ne masque pas une divergence.
7. En tant que mainteneur du projet, je veux qu'un test vérifie que les documents produits par les commandes et la toolbar de l'éditeur (paragraphe, titres 1–6, gras, italique, liste à puces, POI via syntaxe texte et via formulaire) sont tous acceptés par l'import, afin de garantir le round-trip réel de l'application.
8. En tant que voyageur, je veux que la détection de document « sale » (`isDocumentDirty`) et la sérialisation formatée du fichier gardent exactement leur comportement actuel, afin que la confirmation de remplacement et l'export restent inchangés.

## Implementation Decisions

- **Module descriptif du schéma d'échange** : créer un module dédié (par exemple `document-schema`) qui décrit de façon déclarative et typée :
  - la clé `version` attendue (`DOCUMENT_FORMAT_VERSION = 1`), les clés racine permises (`title`, `version`, `doc`) et l'exigence `title: string` ;
  - la table des nœuds autorisés : pour chaque type de nœud, l'ensemble exact des clés JSON permises (`type`, `content`, `attrs`, `text`, `marks` selon le cas), la cardinalité/nature de `content` (tableau de nœuds vs `text` chaîne), les noms d'attributs permis et leurs contraintes (type attendu, valeur par défaut — les attributs POI restent des chaînes avec défaut `''` et peuvent rester vides ou non numériques à l'import, comme aujourd'hui), et les marques permises sur ce nœud (`bold`, `italic`, elles-mêmes limitées à la clé `type`) ;
  - les constantes métier partagées comme les niveaux de titre permis `[1, 2, 3, 4, 5, 6]` et la règle du `listItem` aplati (`content` limité à un `paragraph`).
- **Génération des validateurs d'import à partir du descriptif** : remplacer les ensembles de clés et les ~10 fonctions `validate*` spécialisées par un validateur générique piloté par le descriptif (parcours récursif de l'objet JSON, vérification des clés inconnues, des types primitifs requis, de la forme de `content` et des `marks`/`attrs`). Conserver l'interface `parseDocumentFile(raw): ParseResult` (union `{ ok: true, value } | { ok: false, error }`) et les messages d'erreur en français ; les messages exacts pour les cas courants sont conservés autant que possible, sinon les tests qui les assertent sont mis à jour ensemble.
- **Alignement de l'éditeur TipTap sur le descriptif** : `createEditorExtensions` et la définition de `PoiNode` (ses `addAttributes` : noms et valeurs par défaut, et niveaux de `Heading.configure({ levels })`) consomment les constantes/descriptifs partagés plutôt que de redéclarer des valeurs parallèles. Le comportement de l'extension (priorité, `group: 'inline'`, `atom`, parseHTML/renderHTML `data-label`/`data-lat`/`data-lng`, InputRule/PasteRule `geo:`, `FlatListItem` neutralisant `sinkListItem` et `Tab`) reste dans les modules de l'éditeur : on ne remplace pas les extensions TipTap officielles par une réimplémentation maison, on fait converger leur configuration vers le descriptif.
- **Périmètre de l'interface de `document-file`** : les exports `TripDocumentFile`, `DOCUMENT_FORMAT_VERSION`, `parseDocumentFile`, `serializeDocumentFile` et `isDocumentDirty` restent inchangés de signature ; le descriptif vit dans son propre module importé par les deux côtés pour éviter tout cycle de dépendances (les modules de l'éditeur n'importent pas `document-file` pour l'UI).
- **Cohérence avec la spec en cours `ameliorations-revue`** : le nettoyage prévu dans `ameliorations-revue` (suppression de `formatPoiText`) est orthogonal et compatible. Aucune modification du format JSON version 1 ni des règles d'Itinéraires / Étape / POI orphelin du glossaire n'est introduite.

## Testing Decisions

- **Ce qui fait un bon test** : tester le contrat externe observable — résultat `ok`/`error` de `parseDocumentFile` sur du JSON brut, round-trip `serializeDocumentFile` → `parseDocumentFile`, et acceptation par `parseDocumentFile` des `editor.getJSON()` produits par l'éditeur réel — sans tester la forme interne du descriptif ni les fonctions de validation privées.
- **Modules testés** :
  - `document-file` (import, export, `isDocumentDirty`) via les tests unitaires existants `document-file.test.ts` qui doivent rester verts, enrichis de cas de rejet génériques dérivés des règles du descriptif (clé inconnue à chaque niveau, type d'attribut incorrect, marque non permise, niveau de titre invalide, attribut POI non chaîne rejeté ou traité selon la règle actuelle — conserver la règle actuelle de validation des types d'attributs POI).
  - Le module descriptif via `editor-schema.test.ts` : les noms de nœuds et marques attendus de l'éditeur ProseMirror sont comparés au descriptif au lieu d'une liste écrite à la main ; les niveaux de titre de la configuration de l'extension correspondent à ceux du descriptif.
  - Test de cohérence bout-en-bout au niveau de l'éditeur (prior art : `editor.test.ts` et `formatting.test.tsx`) : instancier l'éditeur TipTap, exécuter les commandes/actions de toolbar (paragraphe, H1–H6, bold, italic, bulletList/FlatListItem, insertion/édition de POI, syntaxe texte `[label](geo:lat,lng)`), puis vérifier que `parseDocumentFile(serializeDocumentFile({ title, version: 1, doc: editor.getJSON() })).ok` vaut `true`, et que les contre-exemples (nœud/marque/attribut/clé en dehors du descriptif) sont rejetés.
- **Prior art** : `src/document-file.test.ts`, `src/editor-schema.test.ts`, `src/editor.test.ts`, `src/poi-syntax.test.ts`. Aucun test E2E nouveau n'est requis ; la suite existante doit continuer à passer.

## Out of Scope

- Toute évolution du format de fichier (passage en version 2, migration de schéma, nouveaux nœuds ou marques, déplacement des coordonnées POI en nombres).
- La génération automatique complète du code des extensions TipTap depuis un schéma externe : l'objectif est une source déclarative unique de configuration et de validation, pas un framework de génération d'extensions.
- Le candidat E (module de domaine Itinéraires) et l'outillage ESLint/Prettier, couverts par leurs specs propres.

## Further Notes

- Vérifier en fin d'implémentation : `npm run typecheck`, `npm test` et `npm run build`. L'attention porte sur le typage TypeScript strict du validateur générique parcourant des `unknown` JSON sans recourir à `any`.
