# 03 : Modifier et valider un POI

**What to build:** Le voyageur clique sur un POI pour rouvrir le formulaire, consulter ou modifier son libellé et ses coordonnées, puis annuler ou rétablir ses modifications. Le formulaire applique les bornes convenues sans effacer les données incomplètes.

**Blocked by:** Document et éditeur — 02 : Créer un premier POI.

**Status:** done

- [x] Un POI existant ouvre le même formulaire que l'insertion ; l'enregistrement met à jour uniquement sa propre définition.
- [x] Dans le formulaire, les valeurs numériques de latitude de −90 à 90 et de longitude de −180 à 180 sont acceptées, bornes comprises ; les valeurs numériques hors limites sont refusées jusqu'à correction.
- [x] Les valeurs vides et non numériques sont affichées, acceptées et conservées sans être effacées. Les valeurs existantes hors limites sont affichées et ne peuvent pas être validées sans correction.
- [x] L'annulation et le rétablissement couvrent l'insertion et les modifications d'un POI.
- [x] Des tests automatisés couvrent les bornes, les valeurs inexploitables, la modification indépendante de deux POIs similaires et l'annulation/rétablissement.

## Comments

- Implémenté dans `6c4cabb`.
- Note revue finale (`Spec`) : `handleEditorClick` ne vide pas l'état de recherche précédent (`clearSearchUI()`).
