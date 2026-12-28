# 01 : Décrire le contrat d'échange et faire valider l'import par ce descriptif

**What to build:** Le format d'échange JSON version 1 est décrit dans un module descriptif unique et l'import d'un fichier JSON s'appuie sur ce descriptif pour accepter exactement les mêmes documents qu'aujourd'hui et refuser proprement (message en français) tout document invalide, sans changer le format de fichier ni l'interface publique de lecture/écriture.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Un module descriptif dédié et typé décrit la version attendue (`1`), les clés racine permises (`title`, `version`, `doc`) et l'exigence `title` chaîne, la table des nœuds autorisés (clés JSON exactes permises par type, nature de `content`, noms d'attributs permis avec type et valeur par défaut, marques permises limitées à la clé `type`), les niveaux de titre `[1, 2, 3, 4, 5, 6]` et la règle du `listItem` aplati (contenu limité à un paragraphe).
- [ ] Les attributs POI conservent leur contrat actuel : chaînes de caractères avec défaut `''`, acceptées même vides ou non numériques à l'import, mais rejetées si non chaînes selon la règle actuelle.
- [ ] Les ensembles de clés codés en dur et les fonctions de validation spécialisées de l'import sont remplacés par un validateur générique récursif piloté par le descriptif, écrit en TypeScript strict sur des `unknown` JSON sans recourir à `any`.
- [ ] L'interface publique de l'échange de document (`TripDocumentFile`, `DOCUMENT_FORMAT_VERSION`, `parseDocumentFile`, `serializeDocumentFile`, `isDocumentDirty`) et le résultat union `ok`/`error` restent inchangés ; les messages d'erreur en français sont conservés autant que possible (et les tests qui assertent ceux qui changent sont mis à jour dans le même lot).
- [ ] Le module descriptif est indépendant des modules de l'éditeur et de l'UI afin d'éviter tout cycle de dépendances.
- [ ] Les tests unitaires existants de l'échange de document restent verts et sont enrichis de cas de rejet génériques dérivés des règles du descriptif (clé inconnue à chaque niveau, type d'attribut incorrect, marque non permise, niveau de titre hors 1–6, version différente de 1, `listItem` non conforme) ainsi que de round-trips export → import et de vérification de `isDocumentDirty`.
- [ ] `npm run typecheck`, `npm test` et `npm run build` passent.

## Comments
