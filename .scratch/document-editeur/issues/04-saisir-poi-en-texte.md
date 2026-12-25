# 04 : Saisir un POI en texte

**What to build:** Le voyageur peut définir directement dans le document un POI avec la syntaxe géographique convenue, sans passer par le formulaire, aussi bien en la tapant qu'en la collant.

**Blocked by:** Document et éditeur — 03 : Modifier et valider un POI.

**Status:** done

- [x] Une syntaxe complète de type lien géographique, avec libellé, latitude puis longitude, est reconnue lors de la frappe et du collage et devient un POI compact éditable.
- [x] Les coordonnées sont conservées comme du texte ; la saisie directe n'applique pas les bornes numériques du formulaire et peut conserver des valeurs vides ou non numériques.
- [x] Une syntaxe incomplète ou structurellement non reconnaissable reste du texte ordinaire sans message de validation.
- [x] Les POIs créés de cette façon sont des définitions indépendantes, modifiables via le formulaire et couvertes par l'annulation/rétablissement.
- [x] Des tests automatisés couvrent la frappe, le collage, la syntaxe incomplète, les coordonnées inexploitables et la modification du POI obtenu.

## Comments

- Implémenté dans `10de1cb`.
