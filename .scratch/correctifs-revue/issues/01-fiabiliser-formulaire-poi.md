# 01 : Fiabiliser le formulaire POI

**What to build:** Le formulaire POI repart d'un état propre à chaque changement de contexte et la touche Entrée dans le champ de recherche ne déclenche plus l'insertion ni la modification accidentelle d'un POI.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] Ouvrir un POI existant efface les résultats et messages de recherche laissés par une ouverture précédente du formulaire.
- [x] Créer un nouveau document ou importer un fichier réinitialise le mode édition et ferme ou remet à zéro un formulaire POI éventuellement ouvert.
- [x] Appuyer sur la touche Entrée dans le champ de recherche ne soumet pas le formulaire POI et n'insère ni ne modifie aucun POI dans le document.
- [x] Des tests automatisés vérifient le nettoyage de l'état de recherche à l'édition, la réinitialisation du mode édition lors d'un import ou d'un nouveau document, et le comportement de la touche Entrée dans la recherche.

## Comments

- Implémenté dans `4564312`.
- Corrections finales dans `7060d54` : invalidation des recherches lors des changements de contexte.
- Revue Spec finale : aucune exigence manquante, régression ou scope creep.
