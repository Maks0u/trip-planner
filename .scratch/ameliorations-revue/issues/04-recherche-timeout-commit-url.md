# 04 : Fiabiliser la recherche de lieux : timeout, requête partagée et commit d'URL

**What to build:** Une recherche de lieu qui ne reçoit pas de réponse aboutit à un message de délai dépassé au lieu de bloquer indéfiniment « Recherche en cours… » ; abandonner une recherche dans un formulaire n'interrompt pas celle d'un autre appelant ; et l'URL du service de géocodage n'est enregistrée et utilisée que lorsqu'elle est valide et confirmée, sans que la touche Entrée dans son champ ne soumette le formulaire POI.

**Blocked by:** 01 : Fiabiliser le téléchargement, les saisies du formulaire POI et les petits nettoyages ; 03 : Créer la session d'édition POI et monter un popover partagé unique

**Status:** done

- [x] Le service de géocodage applique un délai maximal à la promesse partagée de la requête en vol (via `AbortSignal.timeout` ou timer équivalent) et renvoie en cas de dépassement une issue/messagerie de timeout dédiée, sans modifier les politiques de cache ni de limitation de débit.
- [x] Les requêtes échouées ou arrivées à timeout sont retirées du suivi des requêtes en vol afin qu'une nouvelle tentative puisse être lancée.
- [x] L'annulation côté appelant est une suppression locale de l'attente : fermer le popover, le démonter ou lancer une nouvelle recherche supprime l'état d'attente local sans annuler la requête réseau partagée encore attendue par un autre appelant ; le formulaire continue d'ignorer les réponses tardives via son garde de génération.
- [x] Le formulaire détient un brouillon de l'URL du service et ne le persiste et n'invalide les requêtes de recherche qu'au commit — blur du champ, Entrée dans le champ URL, ou lancement d'une recherche — après validation/normalisation par l'utilitaire de construction de requête existant ; une URL partielle ou invalide n'est jamais persistée ni utilisée.
- [x] La touche Entrée dans le champ d'URL appelle `preventDefault()`, commit le brouillon et déplace le focus (blur) sans jamais déclencher la soumission du formulaire POI ni l'insertion/modification d'un POI.
- [x] Le cache persistant de géocodage purge les entrées expirées au chargement et borne le nombre d'entrées conservées (politique LRU ou plafond simple de quelques centaines), tout en traitant les erreurs de quota sans bloquer l'édition.
- [x] Les tests de géocodage avec `fetchImpl` injecté et fake timers couvrent le timeout, la non-annulation d'une requête partagée par le désistement d'un seul appelant, le nettoyage des requêtes en vol après timeout et la conservation du cache et du throttle ; les tests RTL couvrent Entrée dans le champ URL sans `onSubmit`, l'absence de persistance d'URL invalide à la frappe et la persistance au blur/Entrée/recherche, et l'affichage du message de timeout ; `npm test` et `npm run typecheck` passent.

## Comments

- Vérifié : `npm test` (152 tests), `npm run typecheck` et `npm run build` passent.
