# 07 : Sauvegarder le document de travail

**What to build:** Le voyageur retrouve automatiquement son document de travail après fermeture ou rechargement, peut démarrer un nouveau document et est prévenu si la sauvegarde locale échoue.

**Blocked by:** Document et éditeur — 06 : Importer et exporter un document.

**Status:** done

- [x] L'application sauvegarde automatiquement un seul document de travail dans le navigateur et le restaure après rechargement ou réouverture ; sans sauvegarde existante, elle ouvre un document vierge.
- [x] Le titre et le contenu, notamment les POIs et leurs coordonnées textuelles, sont restaurés sans perte.
- [x] Une action permet de commencer un document vierge et demande confirmation lorsqu'elle risque d'écraser le travail en cours ; annuler conserve ce travail.
- [x] Un échec de sauvegarde est clairement signalé sans bloquer l'édition ni la possibilité de tenter un export manuel.
- [x] La sauvegarde locale ne modifie pas le fichier importé et ne synchronise aucune donnée entre appareils.
- [x] Des tests automatisés couvrent restauration, absence de sauvegarde, confirmation, échec simulé et possibilité d'export.

## Comments

- Implémenté dans `814b193`.
- Note revue finale (`Spec`) : `handleNewDocument` ne réinitialise pas `editingPos` si le formulaire POI est ouvert.
