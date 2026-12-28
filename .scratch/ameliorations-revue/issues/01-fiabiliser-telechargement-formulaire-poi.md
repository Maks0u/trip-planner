# 01 : Fiabiliser le téléchargement, les saisies du formulaire POI et les petits nettoyages

**What to build:** L'export télécharge toujours réellement le fichier JSON sous un nom normalisé, le formulaire POI se comporte correctement à la saisie IME, au clavier et avec un lecteur d'écran, et quelques reliquats de code et de styles morts disparaissent sans changer le reste de l'application.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] La révocation de l'URL blob d'export est différée après le clic de téléchargement afin que le navigateur ne l'annule pas ; les tests unitaires couvrent la normalisation du nom de fichier (slug du titre, caractères spéciaux, titre vide), les deux branches de téléchargement (URL blob et data URL) et la révocation différée avec fake timers.
- [x] Appuyer sur Entrée dans le champ de recherche du formulaire POI pendant une composition IME (`isComposing`) ne déclenche ni `preventDefault` ni lancement de recherche, et ne soumet pas le formulaire.
- [x] Le focus à l'ouverture du formulaire est porté sur le champ de recherche via une `ref` plutôt que par recherche d'identifiant dans le document global.
- [x] En cas d'erreur de validation des coordonnées, les champs Latitude et Longitude concernés exposent `aria-invalid` et `aria-describedby` pointant vers le message d'erreur associé (vérifié par un test de rôle/attribut ARIA).
- [x] La fonction exportée morte `formatPoiText` est supprimée de son module POI (sans toucher à `formatPoiLabel`), le point manquant après la parenthèse fermante du message d'échec de stockage local est ajouté, et les déclarations de polices `Inter` et `DM Sans` non chargées sont retirées des feuilles SCSS du template (ou alignées sur la pile système).
- [x] Les tests unitaires et RTL existants ainsi que les nouveaux tests passent, de même que `npm run typecheck` et `npm run build`.

## Comments

- Vérifié : `npm test` (117 tests), `npm run typecheck` et `npm run build` passent.
