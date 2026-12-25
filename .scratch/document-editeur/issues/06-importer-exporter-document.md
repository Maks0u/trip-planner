# 06 : Importer et exporter un document

**What to build:** Le voyageur nomme son document, l'exporte comme fichier JSON autonome et rouvre un fichier pris en charge sans perdre son contenu. Un fichier impossible à importer est refusé sans toucher au document de travail.

**Blocked by:** Document et éditeur — 03 : Modifier et valider un POI ; Document et éditeur — 05 : Organiser le document.

**Status:** ready-for-agent

- [ ] Le titre du document est modifiable indépendamment du contenu et du nom du fichier.
- [ ] L'export explicite produit un objet JSON contenant le titre, la version de format 1 et le document ProseMirror, y compris texte, marques, listes et définitions de POIs avec coordonnées textuelles.
- [ ] Importer puis exporter un fichier pris en charge préserve sémantiquement ces données, sans imposer la conservation des espaces ou de l'ordre des propriétés JSON ; les coordonnées vides, non numériques ou hors limites sont conservées.
- [ ] Un fichier illisible, structurellement invalide, de version non prise en charge, ou contenant des données non prises en charge qui seraient perdues est refusé avec un message explicite ; le document actuel reste inchangé.
- [ ] Avant un import qui risque de remplacer le travail courant, une confirmation permet d'annuler sans perte.
- [ ] Importer ou modifier un document ne modifie pas silencieusement le fichier source ; seul un export explicite produit le fichier à conserver ou partager.
- [ ] Des tests automatisés couvrent le round-trip de documents représentatifs, les imports refusés, la confirmation et la préservation du document courant.
