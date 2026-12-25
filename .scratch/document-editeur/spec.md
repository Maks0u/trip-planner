# Spec : Document et éditeur de voyage

Status: ready-for-agent

## Problem Statement

Le voyageur veut préparer et transmettre un voyage sous la forme d'un fichier texte autonome, sans écrire de GeoJSON ni dépendre d'une application propriétaire pour conserver ses données. Il lui faut un document agréable à rédiger, capable de décrire aussi bien du texte libre que des lieux et des parcours, tout en restant simple à exporter et à rouvrir.

## Solution

Une application web personnelle présente, sur ordinateur, un éditeur riche à gauche et une carte à droite. Le document est la source de vérité : il contient le texte, les définitions indépendantes des points d'intérêt (POIs) et les listes à puces dont les POIs constituent les itinéraires. La carte et la recherche de lieux font l'objet de specs coordonnées distinctes.

Le voyageur travaille sur un document à la fois, automatiquement sauvegardé dans son navigateur. Il peut le conserver ou le partager par export d'un fichier JSON, et ouvrir un fichier par import.

## User Stories

1. En tant que voyageur, je veux rédiger du texte riche, afin de décrire mon voyage sans manipuler du GeoJSON.
2. En tant que voyageur, je veux ajouter des paragraphes, afin de rédiger des notes libres.
3. En tant que voyageur, je veux ajouter des titres et sous-titres, afin d'organiser mon document en sections facultatives.
4. En tant que voyageur, je veux mettre du texte en gras ou en italique, afin de faire ressortir des informations.
5. En tant que voyageur, je veux créer des listes à puces, afin d'organiser des étapes ou d'autres notes.
6. En tant que voyageur, je veux définir un POI dans mon texte avec une syntaxe précise, afin de l'ajouter sans ouvrir de formulaire.
7. En tant que voyageur, je veux que cette syntaxe soit reconnue lorsque je la tape ou la colle, afin de rédiger avec souplesse.
8. En tant que voyageur, je veux insérer un POI par un bouton et un formulaire, afin de ne pas avoir à mémoriser la syntaxe.
9. En tant que voyageur, je veux saisir manuellement le libellé et les coordonnées d'un POI, afin d'ajouter un lieu absent de la recherche.
10. En tant que voyageur, je veux accéder à la recherche de lieux depuis le formulaire, afin d'insérer un résultat sans en recopier les coordonnées.
11. En tant que voyageur, je veux voir chaque POI sous une forme compacte dans l'éditeur, afin que mon document reste lisible.
12. En tant que voyageur, je veux cliquer sur un POI pour modifier son libellé et ses coordonnées, afin de corriger facilement une définition.
13. En tant que voyageur, je veux conserver des coordonnées vides ou non numériques, afin de ne pas perdre une saisie incomplète.
14. En tant que voyageur, je veux que le formulaire limite les valeurs numériques de coordonnées à leurs bornes géographiques, afin d'éviter une erreur de saisie évidente.
15. En tant que voyageur, je veux définir plusieurs fois un même lieu, afin de pouvoir l'utiliser indépendamment à plusieurs endroits.
16. En tant que voyageur, je veux créer un itinéraire avec une simple liste à puces contenant des POIs, afin de ne pas avoir à créer des références ou une structure séparée.
17. En tant que voyageur, je veux mélanger du texte et des POIs dans une liste, afin de commenter les étapes sans interrompre l'itinéraire.
18. En tant que voyageur, je veux placer plusieurs POIs dans une puce, afin que chacun puisse constituer une étape dans son ordre de lecture.
19. En tant que voyageur, je veux séparer des listes par du texte ou des titres, afin de créer plusieurs itinéraires indépendants.
20. En tant que voyageur, je veux insérer des POIs hors des listes d'itinéraire, afin de noter des lieux qui ne font pas partie d'un parcours.
21. En tant que voyageur, je veux déplacer des titres sans changer les étapes d'un itinéraire, afin de réorganiser le texte sans modifier le parcours.
22. En tant que voyageur, je veux annuler et rétablir mes modifications de texte, de listes et de POIs, afin de corriger une manipulation.
23. En tant que voyageur, je veux donner un titre au document indépendamment de son contenu et du nom du fichier, afin de l'identifier librement.
24. En tant que voyageur, je veux retrouver automatiquement le document en cours après fermeture ou rechargement, afin de ne pas perdre mon travail.
25. En tant que voyageur, je veux être averti si la sauvegarde locale échoue, afin de pouvoir exporter mon document avant de le perdre.
26. En tant que voyageur, je veux commencer un document vierge, afin de préparer un autre voyage.
27. En tant que voyageur, je veux être averti avant qu'un nouveau document ou un import risque d'écraser mon travail en cours, afin d'éviter une perte involontaire.
28. En tant que voyageur, je veux exporter le document dans un fichier JSON unique, afin de le conserver ou de le transmettre.
29. En tant que voyageur, je veux importer un fichier partagé, afin de consulter et modifier le même contenu.
30. En tant que voyageur, je veux qu'un import invalide ou non pris en charge préserve mon document actuel, afin de ne pas perdre de travail.
31. En tant que voyageur, je veux que les données reconnues survivent à un cycle import-export, afin de pouvoir réutiliser fidèlement le fichier.
32. En tant que voyageur, je veux que le document contienne les lieux et les parcours nécessaires à la carte, afin que leur conservation ne dépende pas des services externes.

## Implementation Decisions

- **Contexte et interface** : application web personnelle, sans compte ni serveur applicatif dédié, ciblant d'abord les navigateurs sur ordinateur. L'éditeur TipTap occupe le panneau gauche et la carte le panneau droit ; les dépendances restent minimales.
- **Contenu** : le document ProseMirror contient paragraphes, titres, marques gras et italique, listes à puces et définitions de POIs. Les titres organisent la lecture mais ne déterminent pas l'appartenance à un itinéraire. Les listes imbriquées ne sont pas prises en charge en v1.
- **Itinéraire** : chaque liste à puces contenant au moins un POI est automatiquement un itinéraire. Ses étapes sont tous les POIs de la liste, dans l'ordre de lecture, même si des puces ne contiennent que du texte ou si une puce contient plusieurs POIs. Des listes séparées, notamment par un paragraphe ou un titre, sont des itinéraires indépendants. Une liste sans POI n'est pas distinguée comme un itinéraire vide. Un itinéraire peut n'avoir qu'une étape.
- **Définitions indépendantes** : chaque POI porte son propre libellé et ses propres coordonnées. Il n'existe pas de référence interne entre POIs ou étapes et aucune fusion automatique. Deux définitions du même lieu, y compris dans le même itinéraire, peuvent être modifiées indépendamment. Un POI hors d'un itinéraire est orphelin.
- **Saisie directe** : la syntaxe de type lien géographique, par exemple `[Paris](geo:48.8566,2.3522)`, porte le libellé puis la latitude et la longitude ; le point est le séparateur décimal. Une syntaxe complète structurellement reconnaissable est transformée en POI aussi bien à la frappe qu'au collage. Une syntaxe incomplète ou non reconnaissable reste du texte ordinaire, sans message de validation. Le contenu des coordonnées peut rester inexploitable pour la carte.
- **Formulaire** : un même formulaire est accessible depuis le bouton d'insertion et depuis un POI existant ; il permet la saisie manuelle et donne accès à la recherche décrite dans la spec Recherche de lieux. Son résultat est une définition indépendante modifiable. Il refuse les valeurs numériques de latitude hors de −90 à 90 et de longitude hors de −180 à 180 ; les bornes sont incluses. Les valeurs vides ou non numériques sont acceptées et conservées sans être effacées. La saisie directe et l'import ne sont pas soumis à ce contrôle : une valeur numérique hors limites peut ainsi exister dans le document. Le formulaire doit afficher les valeurs existantes sans les perdre ; une valeur numérique hors limites doit être corrigée avant validation du formulaire.
- **Coordonnées** : latitude et longitude sont conservées comme du texte dans le document et le fichier, y compris lorsqu'elles sont vides, non numériques ou hors limites. Leur interprétation pour l'affichage relève de la spec Carte ; l'absence de rendu ne supprime ni ne modifie la saisie.
- **Édition** : un POI est présenté sous une forme enrichie compacte et cliquable ; son libellé et ses coordonnées restent consultables et modifiables. L'annulation et le rétablissement couvrent texte, listes et modifications des POIs.
- **Format d'échange** : un objet JSON versionné contient le titre, la version de format et le document ProseMirror natif de TipTap. La première version prise en charge est la version 1. Le titre est modifiable indépendamment du nom du fichier et du contenu. Le JSON est du texte éditable, mais sa lisibilité manuelle peut être limitée par la verbosité de ProseMirror.
- **Fidélité et sécurité de l'import** : le round-trip préserve sémantiquement le titre, la version et tout le contenu reconnu ; les espaces et l'ordre des propriétés JSON ne sont pas significatifs. Un fichier illisible, structurellement invalide, de version non prise en charge, ou dont le contenu non pris en charge serait perdu est refusé avec un message explicite, sans modification du document en cours. Les coordonnées inexploitables ne sont pas à elles seules un motif de refus. Aucune migration d'un ancien format n'est prévue en v1.
- **Document actif** : un seul document de travail à la fois ; à défaut de sauvegarde existante, il est vierge au premier lancement. Un nouveau document ou un import remplace le document de travail après confirmation lorsqu'il risque de l'écraser.
- **Sauvegarde et partage** : le travail est automatiquement sauvegardé localement dans le navigateur et restauré après fermeture ou rechargement. Une défaillance de sauvegarde est signalée sans empêcher l'édition ou la tentative d'export. La sauvegarde ne modifie pas le fichier importé ; seul l'export explicite produit le fichier à conserver ou partager. Pas de synchronisation entre appareils.
- **Dépendances fonctionnelles** : la spec Carte consomme le document comme source de vérité ; la spec Recherche de lieux fournit les résultats sélectionnables dans le formulaire. Le document ne dépend pas des résultats futurs de ces services pour conserver les POIs déjà insérés.

## Testing Decisions

- Privilégier des tests de comportement observable au niveau le plus élevé pertinent, sans tester les détails internes de TipTap. Les points d'entrée ont été validés avec le demandeur.
- Tester l'édition : texte riche, titres, listes non imbriquées, insertion par frappe et collage, formulaire, modification, annulation/rétablissement et définitions indépendantes. Couvrir notamment texte et plusieurs POIs dans une puce, listes séparées et POIs orphelins.
- Tester le formulaire avec bornes incluses, nombres hors limites, valeurs vides et non numériques ; vérifier que la saisie directe et l'import conservent ces données et que la syntaxe incomplète reste du texte.
- Tester le round-trip import/export sur l'objet complet, notamment titre, version, texte, marques, POIs, coordonnées inexploitables et plusieurs listes. Comparer le contenu sémantique plutôt que les espaces ou l'ordre des propriétés.
- Tester le refus sans perte du document courant pour fichier illisible, version non prise en charge et contenu qui serait perdu ; tester la confirmation avant remplacement.
- Tester restauration locale, nouveau document, échec de sauvegarde et possibilité d'export ; vérifier que l'import et l'édition ne modifient pas le fichier initial.
- Aucun code ni exemple de tests existants n'a été identifié dans le dépôt. Les modules de la carte et de la recherche sont couverts par leurs specs respectives.

## Out of Scope

- Comptes, bibliothèque de documents hébergée, synchronisation entre appareils, partage par lien hébergé et édition collaborative.
- Références ou synchronisation entre définitions de POIs, déduplication automatique, listes imbriquées, tableaux et images.
- Migration depuis d'autres formats ou versions ; format d'échange alternatif plus lisible que le JSON ProseMirror.
- Expérience mobile complète et garantie de démarrage hors connexion.

## Further Notes

Cette spec remplace les hypothèses de la spec initiale relatives aux listes d'étapes par référence : les POIs sont définis directement dans le document et les listes à puces déterminent les itinéraires. La carte et le service de recherche restent des specs distinctes et coordonnées.
