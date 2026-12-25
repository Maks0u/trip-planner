# 03 : Éviter les doublons et réponses périmées en recherche

**What to build:** Les recherches rapprochées respectent le cache sans envoyer deux fois la même requête réseau pendant l'attente de limitation de débit, et l'interface n'affiche jamais une réponse obsolète après une nouvelle recherche ou un changement de service.

**Blocked by:** 02 : Fiabiliser le changement de service de recherche.

**Status:** done

- [x] Deux recherches identiques déclenchées de façon rapprochée n'émettent qu'une seule requête réseau (revérification du cache après l'attente de débit ou partage de la requête en vol).
- [x] Si une nouvelle recherche est lancée ou si l'URL du service change avant la fin d'une requête précédente, la réponse tardive est ignorée et n'écrase ni les résultats ni le statut courant.
- [x] Des tests automatisés avec service simulé et contrôle du temps vérifient l'absence de double requête réseau et l'abandon des réponses périmées.

## Comments

- Implémenté dans `4564312`.
- Corrections finales dans `7060d54` : invalidation des recherches lors des changements de contexte.
- Revue Spec finale : aucune exigence manquante, régression ou scope creep.
