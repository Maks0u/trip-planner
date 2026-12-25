# 01 : Voir un POI sur la carte

**What to build:** Le voyageur voit les POIs de son document sur une carte MapLibre située à droite de l'éditeur ; la carte suit les changements du document sans devenir une seconde source de vérité.

**Blocked by:** Document et éditeur — 02 : Créer un premier POI.

**Status:** done

- [x] Sur ordinateur, l'éditeur et une carte MapLibre utilisant initialement OpenFreeMap sont présentés côte à côte ; le voyageur peut déplacer et zoomer la carte et les attributions requises sont affichées.
- [x] Un POI dont les coordonnées textuelles sont numériques et dans leurs bornes géographiques apparaît comme point sur la carte ; l'ajout ou la suppression dans le document met la carte à jour.
- [x] Les POIs aux coordonnées vides, non numériques ou hors limites ne produisent pas de point et leurs données restent inchangées dans le document, sans message de validation de la carte.
- [x] Les définitions indépendantes ne sont pas fusionnées, même si leurs coordonnées sont identiques ; les POIs hors liste sont visibles.
- [x] Les données cartographiques sont dérivées du document sous forme GeoJSON et le fond indisponible ne détruit pas le document.
- [x] Des tests automatisés couvrent l'affichage et la mise à jour des points, les coordonnées inexploitables et l'indépendance vis-à-vis du service de fond, sans dépendre d'un service externe réel.

## Comments

- Implémenté dans `bafb16a`.
