# 02 : Fiabiliser le changement de service de recherche

**What to build:** Le voyageur conserve son choix de service de recherche après rechargement, ne voit jamais les résultats d'un ancien service attribués au nouveau, et retrouve une mention explicite de la licence OpenStreetMap (ODbL).

**Blocked by:** None (can start immediately).

**Status:** done

- [x] L'URL personnalisée du service de recherche est sauvegardée localement et restaurée au rechargement, tout en restant distincte du document de voyage et du cache des résultats.
- [x] Changer l'URL du service vide immédiatement les résultats et messages de recherche précédemment affichés.
- [x] L'attribution OpenStreetMap nomme explicitement la licence ODbL et conserve le lien vers les informations de copyright et de licence.
- [x] Des tests automatisés couvrent la persistance et la restauration de l'URL (y compris en cas de stockage indisponible), la purge des résultats au changement d'URL et la mention explicite de la licence.

## Comments

- Implémenté dans `4564312`.
- Corrections finales dans `7060d54` : purge et invalidation pendant la frappe de l’URL.
- Revue Spec finale : aucune exigence manquante, régression ou scope creep.
