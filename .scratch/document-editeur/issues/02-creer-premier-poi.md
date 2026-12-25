# 02 : Créer un premier POI

**What to build:** Depuis l'éditeur, le voyageur insère à l'aide d'un bouton et d'un formulaire un POI indépendant portant un libellé, une latitude et une longitude. Il voit le POI sous une forme compacte dans son document, sans avoir besoin de la carte.

**Blocked by:** Document et éditeur — 01 : Initialiser et construire l'application.

**Status:** done

- [x] Un bouton ouvre un formulaire de saisie manuelle et permet d'insérer un POI à la position choisie dans le document.
- [x] Le POI est représenté dans le document TipTap avec son libellé et ses coordonnées ; latitude et longitude sont conservées comme du texte.
- [x] Les valeurs vides ou non numériques peuvent être conservées sans perte ; les définitions répétées d'un même lieu restent indépendantes, sans référence ni fusion automatique.
- [x] Le POI inséré est visible sous une forme compacte et peut être supprimé comme contenu du document.
- [x] Des tests automatisés couvrent l'insertion, la conservation des valeurs et l'indépendance de deux définitions.

La modification d'un POI existant et les bornes numériques propres au formulaire sont ajoutées par le ticket 03.

## Comments

- Implémenté dans `50baf94`.
