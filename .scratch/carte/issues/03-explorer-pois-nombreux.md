# 03 : Explorer les POIs nombreux

**What to build:** Le voyageur identifie un POI au clic et explore une carte contenant beaucoup de lieux grâce au regroupement en clusters.

**Blocked by:** Carte — 01 : Voir un POI sur la carte.

**Status:** done

- [x] Cliquer sur un marqueur affiche au minimum le libellé et les coordonnées du POI, sans permettre sa modification depuis la carte.
- [x] Les POIs sont regroupés à l'aide du clustering natif de MapLibre ; cliquer sur un cluster permet de zoomer pour explorer les points qu'il contient.
- [x] Deux définitions distinctes aux mêmes coordonnées restent deux POIs et sont comptées séparément dans un cluster ; leurs marqueurs peuvent se superposer.
- [x] Aucune limite artificielle de nombre de POIs n'est introduite et un document représentatif de centaines à milliers de POIs est couvert sans imposer de seuil de performance universel.
- [x] Des tests automatisés vérifient les interactions observables et le grand document sans retester l'algorithme interne de MapLibre ni dépendre d'un service externe réel.

## Comments

- Implémenté dans `a68ae62`.
- Note revue finale (`Standards`) : un test de `src/map-view.test.ts` utilise « marqueur » au lieu de « POI ».
