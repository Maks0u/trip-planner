# 07 : Alléger le montage de l'application

**What to build:** Le point d'assemblage de l'interface est découpé par responsabilité afin que chaque panneau et interaction puisse évoluer indépendamment, avec un nettoyage homogène des écouteurs d'événements.

**Blocked by:** 01 : Fiabiliser le formulaire POI ; 05 : Mutualiser les utilitaires partagés ; 06 : Découper le service de recherche.

**Status:** done

- [x] La barre document (titre, nouveau document, import/export, alertes), le formulaire POI avec sa recherche, et la synchronisation entre éditeur et carte sont extraits en modules dédiés.
- [x] Le point de montage assemble ces modules de manière concise et lisible.
- [x] L'enregistrement et le retrait des écouteurs DOM et carte sont gérés de façon uniforme afin d'éviter les fuites lors de la destruction.
- [x] Le typecheck, l'intégralité des tests automatisés et le build réussissent sans régression fonctionnelle.

## Comments

- Implémenté dans `4564312`.
- Revue Spec finale : aucune exigence manquante, régression ou scope creep.
