# 02 : Tracer les itinéraires

**What to build:** Le voyageur crée ses parcours avec des listes à puces ; la carte relie par des lignes droites les étapes de chaque liste dans leur ordre, sans relier les listes entre elles ni inventer de trajet.

**Blocked by:** Carte — 01 : Voir un POI sur la carte ; Document et éditeur — 05 : Organiser le document.

**Status:** ready-for-agent

- [ ] Chaque liste à puces contenant au moins un POI constitue un itinéraire indépendant ; une liste sans POI n'est pas distinguée comme itinéraire vide.
- [ ] Les POIs de chaque liste sont pris dans l'ordre de lecture, y compris plusieurs POIs dans une puce ; le texte et les puces sans POI ne créent pas d'étape.
- [ ] Les étapes consécutives affichables sont reliées par des lignes droites, sans service de routing ; des listes distinctes ne sont jamais reliées entre elles et les POIs orphelins ne participent à aucune ligne.
- [ ] Une étape unique n'a pas de ligne. Une étape aux coordonnées inexploitables interrompt le tracé sans liaison directe entre les étapes qui l'entourent ; les portions valides de part et d'autre restent affichables.
- [ ] Les définitions répétées restent des étapes distinctes, les titres n'affectent pas l'appartenance aux itinéraires et tous les itinéraires utilisent le même style de ligne par défaut.
- [ ] Les tracés se mettent à jour avec le document et sont fournis à la carte sous forme GeoJSON.
- [ ] Des tests automatisés couvrent listes mixtes et séparées, plusieurs POIs dans une puce, POIs orphelins, répétitions, étape unique et interruption par coordonnées inexploitables.
