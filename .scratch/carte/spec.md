# Spec : Carte des POIs et des itinéraires

Status: ready-for-agent

## Problem Statement

Le voyageur rédige des lieux et des étapes dans un document, mais a besoin de comprendre leur répartition et l'ordre de ses parcours sans construire lui-même des données cartographiques. La carte doit suivre le document, y compris lorsqu'il contient plusieurs itinéraires ou des POIs qui n'appartiennent à aucun parcours.

## Solution

Une carte interactive MapLibre GL JS occupe le panneau droit de l'application, à côté de l'éditeur. Elle dérive ses points et ses tracés du document de travail, se met à jour pendant l'édition et regroupe les points nombreux pour améliorer la lisibilité. Les trajets sont des lignes droites entre étapes, sans calcul d'itinéraire externe.

La spec Document et éditeur définit le contenu source, les POIs et les listes à puces. Cette spec définit leur interprétation et leur affichage sur la carte.

## User Stories

1. En tant que voyageur, je veux voir une carte à côté de mon document, afin de lire et visualiser mon voyage en même temps.
2. En tant que voyageur, je veux voir les POIs de mon document sur la carte, afin de situer mes lieux.
3. En tant que voyageur, je veux voir les points et les lignes se mettre à jour pendant l'édition, afin de constater immédiatement l'effet de mes changements.
4. En tant que voyageur, je veux voir les étapes d'une liste reliées dans l'ordre, afin de visualiser mon parcours.
5. En tant que voyageur, je veux que le texte intermédiaire d'une liste ne crée pas d'étape, afin de commenter un parcours librement.
6. En tant que voyageur, je veux que plusieurs POIs dans une même puce soient reliés dans leur ordre de lecture, afin que la carte reflète mon document.
7. En tant que voyageur, je veux visualiser plusieurs itinéraires indépendants, afin de comparer ou regrouper plusieurs parcours.
8. En tant que voyageur, je veux que deux listes distinctes ne soient pas reliées entre elles, afin de ne pas voir un trajet que je n'ai pas défini.
9. En tant que voyageur, je veux voir les POIs orphelins sans les relier aux itinéraires, afin de repérer les lieux hors parcours.
10. En tant que voyageur, je veux voir le marqueur d'un itinéraire à une seule étape sans ligne, afin de visualiser un parcours encore incomplet.
11. En tant que voyageur, je veux que les coordonnées inexploitables ne produisent pas de point erroné, afin de garder une carte compréhensible.
12. En tant que voyageur, je veux qu'une étape inexploitable interrompe son tracé, afin de ne pas voir de liaison inventée entre les étapes qui l'entourent.
13. En tant que voyageur, je veux que des définitions répétées d'un lieu restent des POIs distincts, afin que la carte reflète toutes les occurrences du document.
14. En tant que voyageur, je veux déplacer et zoomer la carte, afin d'examiner la zone qui m'intéresse.
15. En tant que voyageur, je veux que l'ouverture ou l'import cadre les POIs affichables, afin de voir rapidement l'ensemble du voyage.
16. En tant que voyageur, je veux conserver mon cadrage pendant mes modifications, afin que la carte ne saute pas à chaque saisie.
17. En tant que voyageur, je veux recadrer tous les POIs à la demande, afin de retrouver une vue d'ensemble après avoir exploré la carte.
18. En tant que voyageur, je veux voir une vue générale lorsqu'il n'y a pas de POI affichable, afin de ne pas arriver sur une carte inutilisable.
19. En tant que voyageur, je veux cliquer sur un marqueur pour voir son libellé et ses coordonnées, afin d'identifier un lieu sans modifier le document.
20. En tant que voyageur, je veux que les POIs nombreux soient regroupés en clusters, afin de conserver une carte lisible.
21. En tant que voyageur, je veux cliquer sur un cluster pour zoomer, afin d'explorer les points qu'il contient.
22. En tant que voyageur, je veux conserver mon document si le fond de carte est indisponible, afin de ne pas perdre mon travail à cause d'un service externe.
23. En tant que voyageur, je veux retrouver les mêmes données de lieux et de parcours après export et import, afin de pouvoir recréer la carte sans dépendre d'un stockage propriétaire.
24. En tant que voyageur, je veux pouvoir changer le fournisseur de fond de carte, afin de ne pas dépendre définitivement d'un seul service.

## Implementation Decisions

- **Contexte** : application personnelle sur ordinateur, éditeur à gauche et carte MapLibre GL JS à droite. La carte est une vue dérivée du document de la spec Document et éditeur, seule source de vérité ; elle ne contient pas de données métier supplémentaires nécessaires au partage.
- **Géométrie des POIs** : chaque définition de POI dont les coordonnées textuelles peuvent être interprétées comme latitude et longitude numériques dans leurs bornes géographiques produit un point. Les POIs hors itinéraire sont affichés mais ne participent à aucune ligne. Les définitions dupliquées restent des points distincts, même à coordonnées identiques ; leurs marqueurs peuvent se superposer et un cluster les compte séparément.
- **Géométrie des itinéraires** : une liste à puces contenant des POIs définit un itinéraire indépendant. Dans chaque liste, parcourir tous les POIs dans l'ordre de lecture et relier les étapes consécutives affichables par des segments droits. Le texte et les puces sans POI ne sont pas des étapes ; plusieurs POIs dans une puce sont autant d'étapes. Il n'y a aucune liaison entre listes différentes ni aucun service de routing. Une liste contenant un seul POI affichable ne produit pas de ligne si elle ne contient aucune paire consécutive affichable.
- **Coordonnées inexploitables** : une valeur vide, non numérique ou hors bornes n'est pas un point affichable. Elle reste inchangée dans le document, sans message de validation de la carte, et interrompt l'itinéraire : pour A → étape inexploitable → C, aucun segment A → C n'est créé. Les portions valides de part et d'autre peuvent chacune produire un tracé si elles comportent au moins deux étapes consécutives affichables. Cette règle ne modifie pas la validation propre au formulaire de POI.
- **Présentation** : même style de ligne par défaut pour tous les itinéraires, sans personnalisation des couleurs en v1. Un clic sur un marqueur affiche au minimum le libellé et les coordonnées. La carte permet de consulter, déplacer et zoomer la vue, mais pas de créer, déplacer ou modifier les POIs ; ces modifications passent par l'éditeur.
- **Vue initiale et cadrage** : à l'ouverture ou à l'import, cadrer les POIs affichables ; en leur absence, afficher une vue générale. Les modifications ordinaires du document ne déclenchent pas de recadrage automatique. Une action utilisateur permet de recadrer tous les POIs affichables.
- **Rendu MapLibre** : dériver des données GeoJSON du document et les fournir à des sources et couches MapLibre ; utiliser les couches de points/symboles et le clustering natif pour les POIs, et des couches de lignes pour les itinéraires. Cliquer sur un cluster zoome pour explorer ses points. Les portions d'un même itinéraire séparées par une étape inexploitable restent distinctes ; le rendu ne doit pas inventer de liaison.
- **Volume** : aucune limite artificielle au nombre de POIs ou d'itinéraires. Le clustering vise la lisibilité de centaines à milliers de POIs ; aucun seuil de performance universel n'est promis.
- **Fond de carte** : utiliser initialement un style vectoriel OpenFreeMap sans clé API. L'URL du style MapLibre reste configurable pour changer de fournisseur sans refonte, sans obligation de réglage visible dans l'interface en v1. Afficher les attributions requises par les sources utilisées.
- **Services externes** : le fichier conserve les données du voyage, pas les tuiles ou le fond de carte. Une connexion peut être nécessaire et l'apparence du fond peut évoluer ; on promet les mêmes données de lieux et de parcours, pas un rendu visuel pixel-identique. L'indisponibilité d'un service de fond ne doit pas effacer le document. Le démarrage complet hors connexion n'est pas garanti.

## Testing Decisions

- Tester des comportements observables au niveau le plus élevé pertinent, sans tester les détails internes de MapLibre ni le comportement réel d'OpenFreeMap. Les points d'entrée ont été validés avec le demandeur.
- Tester la dérivation GeoJSON depuis des documents représentatifs : POIs dans et hors listes, texte intermédiaire, plusieurs POIs dans une puce, listes distinctes, répétitions indépendantes et itinéraire à une seule étape.
- Tester les coordonnées textuelles vides, non numériques et hors bornes : pas de point pour ces POIs, aucune modification du document, interruption du tracé sans segment qui saute l'étape invalide. Vérifier les portions de ligne valides de part et d'autre.
- Tester, au niveau de l'interface, la mise à jour après édition, le cadrage à l'ouverture/import, l'absence de recadrage à chaque modification, le recadrage à la demande et la vue générale sans point affichable.
- Tester les interactions observables des marqueurs et clusters et couvrir un document représentatif de centaines à milliers de POIs, sans imposer un seuil de performance universel ni retester l'algorithme interne de clustering.
- Tester qu'une indisponibilité simulée du fond ne détruit pas le document. Les tests ne doivent pas dépendre de la disponibilité des services externes.
- Exception unique à l'indépendance des services externes : un smoke test post-déploiement vérifie le site GitHub Pages publié et OpenFreeMap réels. Il signale une publication potentiellement défaillante sans restaurer automatiquement une version antérieure ; les tests locaux restent entièrement hermétiques.
- Les comparaisons d'images éventuelles sont limitées à un canvas local déterministe et servent uniquement à vérifier la présence des itinéraires et clusters. Elles ne constituent pas une garantie d'apparence avec OpenFreeMap.
- Aucun code ni exemple de tests existants n'a été identifié dans le dépôt. L'import/export du document est couvert dans la spec Document et éditeur.

## Out of Scope

- Calcul d'itinéraire routier, pédestre ou autre ; géométrie suivant les routes ; service de routing externe.
- Création ou modification de POIs directement sur la carte ; personnalisation des couleurs des itinéraires en v1.
- Fusion des POIs superposés, déduplication ou références partagées entre étapes.
- Garantie d'un fond identique dans le temps, fonctionnement hors connexion complet et expérience mobile complète.

## Further Notes

La spec initiale demandait un tracé par itinéraire. Un itinéraire peut désormais nécessiter plusieurs portions de ligne lorsque des coordonnées inexploitables interrompent le parcours ; ces portions restent associées au même itinéraire et ne doivent pas être reliées artificiellement.
