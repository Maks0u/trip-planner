# 04 : Maîtriser la vue et le fond de carte

**What to build:** Le voyageur retrouve une vue utile de son document à l'ouverture ou à l'import, conserve le contrôle de son cadrage pendant l'édition et peut recadrer tous les POIs. Le fond de carte reste remplaçable et sa panne ne détruit pas le voyage.

**Blocked by:** Carte — 01 : Voir un POI sur la carte ; Document et éditeur — 07 : Sauvegarder le document de travail.

**Status:** ready-for-agent

- [ ] À l'ouverture d'un document, y compris restauré localement, et après son import, la carte cadre ses POIs affichables ; sans POI affichable, elle montre une vue générale.
- [ ] Une modification ordinaire du document ne recadre pas automatiquement la carte ; une action explicite permet de recadrer tous les POIs affichables.
- [ ] OpenFreeMap reste le style initial sans clé API et l'URL du style MapLibre est configurable sans refonte ; un réglage visible dans l'interface n'est pas imposé en v1.
- [ ] Les attributions requises par les sources de fond utilisées sont affichées.
- [ ] Une indisponibilité simulée du fond ne supprime ni n'altère le document. Aucune garantie de fond visuellement identique ou de démarrage complet hors connexion n'est ajoutée.
- [ ] Des tests automatisés vérifient le cadrage à l'ouverture et à l'import, sa stabilité pendant l'édition, le recadrage demandé et la conservation du document en cas de panne du fond.
