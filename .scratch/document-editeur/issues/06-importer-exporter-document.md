# 06 : Importer et exporter un document

**What to build:** Le voyageur nomme son document, l'exporte comme fichier JSON autonome et rouvre un fichier pris en charge sans perdre son contenu. Un fichier impossible à importer est refusé sans toucher au document de travail.

**Blocked by:** Document et éditeur — 03 : Modifier et valider un POI ; Document et éditeur — 05 : Organiser le document.

**Status:** done

- [x] Le titre du document est modifiable indépendamment du contenu et du nom du fichier.
- [x] L'export explicite produit un objet JSON contenant le titre, la version de format 1 et le document ProseMirror, y compris texte, marques, listes et définitions de POIs avec coordonnées textuelles.
- [x] Importer puis exporter un fichier pris en charge préserve sémantiquement ces données, sans imposer la conservation des espaces ou de l'ordre des propriétés JSON ; les coordonnées vides, non numériques ou hors limites sont conservées.
- [x] Un fichier illisible, structurellement invalide, de version non prise en charge, ou contenant des données non prises en charge qui seraient perdues est refusé avec un message explicite ; le document actuel reste inchangé.
- [x] Avant un import qui risque de remplacer le travail courant, une confirmation permet d'annuler sans perte.
- [x] Importer ou modifier un document ne modifie pas silencieusement le fichier source ; seul un export explicite produit le fichier à conserver ou partager.
- [x] Des tests automatisés couvrent le round-trip de documents représentatifs, les imports refusés, la confirmation et la préservation du document courant.

## Comments

- Implémenté dans `7878e25`.
- Note revue finale (`Spec`) : `handleFileChange` ne réinitialise pas `editingPos` si le formulaire POI est ouvert lors d'un import.
