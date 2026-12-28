# 02 : Aligner l'éditeur TipTap et les tests de schéma sur le descriptif

**What to build:** La configuration de l'éditeur et la validation à l'import consomment la même description déclarative : faire évoluer un niveau de titre, un attribut POI ou un nœud permis se fait en un seul endroit (hors comportement UI), et un test prouve que tout ce que l'éditeur réel produit est réimportable.

**Blocked by:** 01 : Décrire le contrat d'échange et faire valider l'import par ce descriptif

**Status:** ready-for-agent

- [ ] La création des extensions de l'éditeur consomme les constantes et descriptifs partagés pour les niveaux de titre configurés et les noms / valeurs par défaut des attributs du nœud POI, sans redéclarer de valeurs parallèles.
- [ ] Les comportements propres aux extensions TipTap restent inchangés : priorité, `group: 'inline'`, `atom`, attributs HTML `data-label`/`data-lat`/`data-lng`, règles de saisie et de collage de la syntaxe `geo:`, neutralisation du retrait de liste (`sinkListItem`, `Tab`) pour la liste à un seul niveau, isolation de l'historique et raccourcis.
- [ ] Les tests de schéma de l'éditeur comparent les noms de nœuds et de marques ProseMirror et les niveaux de titre de l'extension configurée au descriptif partagé plutôt qu'à des listes blanches écrites à la main.
- [ ] Un test de cohérence de bout en bout instancie l'éditeur TipTap réel, exerce les commandes et actions de toolbar (paragraphe, titres H1–H6, gras, italique, liste à puces plate, insertion et édition de POI via formulaire et via syntaxe texte `geo:`), puis vérifie que le JSON sérialisé est accepté par `parseDocumentFile`.
- [ ] Le même test de cohérence vérifie que des contre-exemples modifiés à partir de documents produits par l'éditeur (nœud inconnu, marque non permise, clé supplémentaire, attribut POI invalide, niveau de titre invalide) sont rejetés par l'import.
- [ ] Aucun nouveau test E2E n'est requis ; `npm run typecheck`, la suite unitaire existante complète et `npm run build` passent.

## Comments
