# 06 : Découper le service de recherche

**What to build:** Le service de recherche de lieux est organisé en modules cohésifs avec des responsabilités distinctes, tout en conservant son interface publique et son comportement observable.

**Blocked by:** 03 : Éviter les doublons et réponses périmées en recherche ; 05 : Mutualiser les utilitaires partagés.

**Status:** done

- [x] La normalisation d'URL, la gestion du cache persistant avec expiration, la limitation de débit et le parsing des réponses Nominatim sont séparés en unités claires et faciles à faire évoluer indépendamment.
- [x] Les tests de comportement existants continuent de passer sans dépendre des détails internes de ces sous-modules.
- [x] Le typecheck et le build réussissent sans ajout de dépendance externe.

## Comments

- Implémenté dans `4564312`.
- Revue Spec finale : aucune exigence manquante, régression ou scope creep.
