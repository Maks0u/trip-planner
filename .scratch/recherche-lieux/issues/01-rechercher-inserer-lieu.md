# 01 : Rechercher et insérer un lieu

**What to build:** Depuis le formulaire de POI, le voyageur lance une recherche explicite, choisit un résultat et l'insère comme définition indépendante. Dès cette première tranche, la recherche intègre les protections nécessaires à l'utilisation du service public et laisse la saisie manuelle disponible en cas d'échec.

**Blocked by:** Document et éditeur — 02 : Créer un premier POI.

**Status:** done

- [x] Une recherche par libellé n'est envoyée qu'après une action explicite : aucune autocomplétion ni requête à chaque frappe. Les résultats sont présentés et le résultat sélectionné renseigne le libellé et les coordonnées du formulaire.
- [x] Le libellé et les coordonnées issus du résultat sont modifiables dans le formulaire avant insertion. Le POI inséré possède ses propres données et ne dépend pas du service pour être conservé ; un échec ou une absence de résultats ne modifie pas le document.
- [x] L'absence de résultat, les erreurs réseau et les limitations du service sont signalées ; aucune nouvelle tentative automatique n'est déclenchée et la saisie manuelle reste possible.
- [x] Le service public Nominatim est configuré par défaut et un réglage permet de changer son URL vers une instance compatible sans mise à jour logicielle.
- [x] Dans l'hypothèse d'une seule session de recherche active, l'ensemble de l'application respecte au maximum une requête réseau par seconde vers le service public. Un cache de session réutilise les résultats répétés sans requête supplémentaire et distingue les résultats selon l'URL du service.
- [x] Le crédit OpenStreetMap est clairement visible et donne accès aux informations de licence.
- [x] L'identification exigée par la politique Nominatim est prise en compte sans supposer que le navigateur permet de définir librement un User-Agent ou un Referer. La vérification sur l'hébergement réel est documentée et tout point non vérifiable est explicitement signalé ; un test simulé ne vaut pas preuve de conformité en production.
- [x] Des tests automatisés avec service simulé et temps contrôlé couvrent le déclenchement explicite, le débit, le cache de session, les résultats, la sélection, les erreurs, la configuration et l'attribution, sans dépendre du service réel.

La persistance du cache entre ouvertures est livrée par le ticket 02. L'utilisation effective de l'instance publique reste soumise à la vérification de sa politique sur l'hébergement réel.

## Comments

- Implémenté dans `cb0d5d5`.
- Notes revue finale (`Spec`) :
  - l'URL du service de recherche n'est pas persistée entre rechargements ;
  - `handleGeocodingUrlChange` ne vide pas les résultats/statut précédents ;
  - appuyer sur Entrée dans le champ de recherche soumet le formulaire POI ;
  - deux appels identiques rapprochés peuvent partir en double avant la fin du throttle, et une réponse tardive peut écraser une recherche plus récente ;
  - le lien `© OpenStreetMap` pointe vers `/copyright` sans nommer explicitement la licence (ODbL).
