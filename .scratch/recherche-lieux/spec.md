# Spec : Recherche de lieux

Status: ready-for-agent

## Problem Statement

Le voyageur souhaite ajouter des lieux à son document sans devoir connaître leurs coordonnées. Il a besoin d'une recherche simple, respectueuse des conditions du service de géocodage et qui ne l'empêche pas de continuer à travailler lorsque ce service est indisponible.

## Solution

Depuis le formulaire de POI de l'éditeur, le voyageur déclenche explicitement une recherche par libellé, choisit un résultat et l'insère comme POI indépendant et modifiable. La recherche utilise par défaut l'API publique Nominatim d'OpenStreetMap, avec un cache local et une limitation du débit. Une URL configurable permet de changer d'instance compatible sans mise à jour de l'application.

La saisie manuelle et la syntaxe textuelle des POIs appartiennent à la spec Document et éditeur ; l'affichage cartographique appartient à la spec Carte.

## User Stories

1. En tant que voyageur, je veux rechercher un lieu par son libellé, afin de l'ajouter sans connaître ses coordonnées.
2. En tant que voyageur, je veux déclencher moi-même la recherche, afin de contrôler les requêtes envoyées au service.
3. En tant que voyageur, je veux consulter les résultats d'une recherche, afin de choisir le lieu approprié.
4. En tant que voyageur, je veux sélectionner un résultat dans le formulaire de POI, afin d'utiliser son libellé et ses coordonnées.
5. En tant que voyageur, je veux modifier ces informations avant ou après l'insertion, afin de personnaliser la définition du POI.
6. En tant que voyageur, je veux que le POI inséré reste indépendant du service de recherche, afin de conserver ses données même si le service change ou disparaît.
7. En tant que voyageur, je veux être informé lorsqu'une recherche ne renvoie aucun résultat, afin de savoir que je peux essayer autrement.
8. En tant que voyageur, je veux être informé d'une erreur réseau ou d'une limitation du service, afin de comprendre pourquoi la recherche ne fonctionne pas.
9. En tant que voyageur, je veux pouvoir saisir un POI manuellement lorsque la recherche échoue, afin de continuer à préparer mon voyage.
10. En tant que voyageur, je veux que les recherches répétées puissent réutiliser des résultats locaux, afin de limiter les requêtes inutiles.
11. En tant que voyageur, je veux retrouver le cache après une nouvelle ouverture de l'application, afin d'éviter de répéter inutilement une recherche récente.
12. En tant que voyageur, je veux que l'application respecte la limite de requêtes du service public, afin de ne pas abuser de cette ressource partagée.
13. En tant que voyageur, je veux que le crédit OpenStreetMap et les informations de licence soient accessibles, afin d'identifier la provenance des résultats.
14. En tant que voyageur, je veux changer l'URL du service pour une instance compatible sans mettre à jour l'application, afin de pouvoir abandonner l'instance publique si nécessaire.
15. En tant que voyageur, je veux que les résultats d'un ancien service ne soient pas présentés comme ceux d'un nouveau service, afin de savoir quelle source répond à ma recherche.
16. En tant que voyageur, je veux que les échecs de recherche ne modifient pas mon document, afin de ne pas perdre mon travail.

## Implementation Decisions

- **Périmètre et intégration** : usage personnel, application web sans compte ni serveur applicatif dédié ; on suppose qu'une seule session utilise la recherche à la fois. Le navigateur contacte directement le service externe. Le formulaire de POI décrit par la spec Document et éditeur permet la recherche, la sélection et la saisie manuelle ; la sélection fournit un libellé et des coordonnées éditables pour créer une définition indépendante. La recherche ne crée aucune référence persistante vers un résultat externe.
- **Service** : l'API publique Nominatim d'OpenStreetMap est le choix initial. Un réglage dans l'application permet de changer son URL vers une autre instance compatible avec l'API Nominatim, sans mise à jour logicielle. La compatibilité avec des API de géocodage différentes n'est pas promise.
- **Déclenchement** : rechercher par libellé uniquement sur action explicite. Aucune autocomplétion ni requête à chaque frappe ; aucune nouvelle tentative automatique après une erreur. L'absence de résultat et les erreurs réseau ou de limitation sont signalées, sans empêcher la saisie manuelle ni modifier le document.
- **Débit** : respecter le maximum absolu d'une requête par seconde pour l'ensemble de l'application vers l'API publique, dans le cadre explicite d'une seule session de recherche active à la fois. Les appels servis par le cache ne doivent pas générer de requête réseau. Ne pas traiter une limite par composant ou par champ comme si elle satisfaisait la limite globale.
- **Cache** : conserver localement les résultats afin de réutiliser les recherches répétées, y compris après fermeture et réouverture ; une expiration est possible. Pas de synchronisation entre appareils. Les résultats mis en cache doivent être distingués selon le service configuré, afin que changer de service ne réutilise pas silencieusement les résultats d'un autre.
- **Identification et attribution** : la requête à l'API publique doit présenter un `Referer` ou un `User-Agent` valide identifiant l'application, selon la politique du service. Ne pas supposer qu'un navigateur permet de personnaliser librement ces en-têtes ; vérifier la conformité dans les conditions réelles d'hébergement et signaler l'échec d'accès au lieu de masquer cette contrainte. Afficher clairement le crédit OpenStreetMap et donner accès aux informations de licence.
- **Politique externe** : respecter la [politique d'utilisation Nominatim](https://operations.osmfoundation.org/policies/nominatim/) applicable à l'instance publique, y compris l'interdiction de l'autocomplétion et la possibilité de changer de service sans mise à jour logicielle. Cette politique peut évoluer ; l'utilisation du service public est un choix délibéré dont la conformité doit être vérifiée. Ne pas envoyer de données personnelles ou confidentielles au service.
- **Données et disponibilité** : la recherche et ses résultats ne sont pas nécessaires pour rouvrir des POIs déjà enregistrés dans un document. Le cache n'est pas le document de voyage. L'application ne promet ni recherche hors connexion ni disponibilité du service externe.

## Testing Decisions

- Tester des comportements externes au niveau le plus élevé pertinent, sans dépendre du comportement réel de Nominatim et sans tester les détails internes du client HTTP. Les points d'entrée ont été validés avec le demandeur.
- Avec un service HTTP simulé, vérifier qu'aucune requête n'est émise pendant la frappe et qu'une recherche explicite produit une requête et rend ses résultats sélectionnables.
- Vérifier la limitation globale à une requête réseau par seconde pour la session de recherche, y compris plusieurs actions rapprochées, ainsi que l'absence de requête pour une réponse réutilisée depuis le cache. Utiliser un contrôle du temps fiable plutôt que d'attendre un service réel.
- Tester la réutilisation du cache après réouverture, son éventuelle expiration et l'isolation des résultats entre URLs de service ; vérifier qu'une URL compatible peut être changée sans mise à jour logicielle.
- Tester la sélection d'un résultat, son transfert dans le formulaire, la modification ultérieure de ses données et l'absence de dépendance persistante au service.
- Tester les messages d'absence de résultats, d'erreur réseau et de limitation, l'absence de nouvelle tentative automatique, la disponibilité de la saisie manuelle et la conservation du document en cas d'échec.
- Vérifier l'attribution visible et l'accès aux informations de licence. L'identification effective par le navigateur et le respect des conditions de l'instance nécessitent aussi une vérification dans l'environnement d'hébergement réel, que des mocks ne garantissent pas.
- Aucun code ni exemple de tests existants n'a été identifié dans le dépôt. Les comportements généraux de l'éditeur, de la sauvegarde et de la carte sont couverts par leurs specs respectives.

## Out of Scope

- Autocomplétion, géocodage en lot, requêtes périodiques et recherche automatiquement relancée après échec.
- Service applicatif ou proxy dédié, comptes, synchronisation du cache, support de plusieurs sessions de recherche simultanées et intégration générique de fournisseurs à API différentes.
- Garantie de disponibilité de Nominatim ou recherche hors connexion complète.

## Further Notes

La contrainte de changement de service sans mise à jour s'applique au géocodage, indépendamment de la possibilité de changer le style du fond de carte. Une application statique ne peut pas imposer arbitrairement un `User-Agent` ou un `Referer` ; la conformité de l'identification et du débit doit être vérifiée avant l'utilisation effective de l'instance publique.
