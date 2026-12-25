# 02 : Conserver le cache de recherche

**What to build:** Le voyageur peut réutiliser des résultats de recherche après avoir rouvert l'application, sans que le changement de service ne mélange les résultats de différentes sources.

**Blocked by:** Recherche de lieux — 01 : Rechercher et insérer un lieu.

**Status:** ready-for-agent

- [ ] Les résultats de recherche sont conservés localement et peuvent être réutilisés après fermeture et réouverture, sans synchronisation entre appareils ; une expiration reste possible.
- [ ] Une recherche servie par un résultat encore en cache n'émet aucune requête réseau.
- [ ] Les résultats mis en cache sont distingués selon l'URL du service : changer de service ne présente pas silencieusement les résultats de l'ancien comme ceux du nouveau.
- [ ] Le cache reste distinct du document de voyage et sa perte ou son expiration ne supprime aucun POI déjà inséré.
- [ ] Des tests automatisés avec service simulé couvrent la réutilisation après réouverture, l'isolation entre services et, si elle existe, l'expiration du cache.
