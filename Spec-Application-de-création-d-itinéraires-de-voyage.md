# Spec: Application web de création d'itinéraires de voyage

Date: 2026-12-25

## Problem Statement

Créer des itinéraires de voyage (POIs + tracés) sous la forme d'un fichier texte simple, éditable, importable, exportable et partageable. Ce fichier doit contenir toutes les informations nécessaires à la création et à l'affichage d'une carte dynamique, afin de ne pas dépendre d'une application propriétaire pour conserver ou transmettre un voyage.

## Solution

Application web en deux panneaux :
- **Gauche** : éditeur de texte riche (TipTap)
- **Droite** : carte dynamique (MapLibre) affichant les POIs et les itinéraires

Le fichier au format natif TipTap (document ProseMirror JSON) est la source de vérité : import, export et partage reposent dessus.

## User Stories

Liste ordonnée par ordre d'importance (du cœur de produit aux fonctionnalités secondaires).

1. En tant que voyageur, je veux rédiger mon itinéraire dans un éditeur de texte riche, afin de composer mon voyage facilement sans écrire de GeoJSON à la main.
2. En tant que voyageur, je veux voir la carte se mettre à jour pendant que j'édite, afin de visualiser mon parcours en temps réel.
3. En tant que voyageur, je veux rechercher un POI par son libellé via OpenStreetMap, afin de l'ajouter sans connaître ses coordonnées.
4. En tant que voyageur, je veux créer un point manuellement en saisissant ses coordonnées, afin d'ajouter un lieu introuvable par la recherche.
5. En tant que voyageur, je veux que les étapes soient reliées par un tracé, afin de visualiser mon parcours.
6. En tant que voyageur, je veux exporter mon itinéraire dans un fichier unique, afin de le conserver, le partager ou le réutiliser hors de l'application.
7. En tant que voyageur, je veux importer un fichier partagé par quelqu'un d'autre, afin d'ouvrir et de modifier son itinéraire.
8. En tant que voyageur, je veux que le fichier contienne toutes les informations de la carte, afin que le destinataire retrouve le même rendu.
9. En tant que voyageur, je veux distinguer les étapes de mon itinéraire des POIs orphelins, afin que le tracé reflète mon parcours.
10. En tant que voyageur, je veux créer plusieurs itinéraires indépendants dans un même document, afin de regrouper plusieurs voyages ou variantes.
11. En tant que voyageur, je veux gérer un grand nombre de POIs dans un même document, afin de préparer de grands voyages.
12. En tant que voyageur, je veux rédiger des paragraphes et des titres dans mon document, afin d'organiser mon voyage en sections si je le souhaite.
13. En tant que voyageur, je veux que mes données restent en texte brut, afin de ne pas être enfermé dans l'application.

## Implementation Decisions

- **Stack technique** : TipTap pour l'éditeur de texte riche, MapLibre GL JS pour la carte. Contrainte : dépendances minimales.
- **Layout** : deux panneaux côte à côte, éditeur à gauche, carte dynamique à droite.
- **Modèle d'échange** : le format natif TipTap (document ProseMirror JSON), auto-suffisant, contenant toutes les informations pour recréer et afficher la carte (POIs, coordonnées, tracés). Import, export et partage reposent sur ce fichier.
- **Rendu carte (MapLibre)** : données GeoJSON via sources (`addSource`) et couches (`addLayer`) ; POIs en couches `symbol` avec clustering natif ; itinéraires en couches `line`.
- **Tracé des itinéraires** : pas de calcul d'itinéraire ni service de routing externe ; une simple ligne relie les points des étapes de chaque itinéraire, dans l'ordre. Le document peut contenir plusieurs itinéraires indépendants, tracés chacun séparément. Les étapes sont différenciées des POIs orphelins, qui ne sont pas reliés par le tracé.
- **Ajout de POIs** : depuis l'éditeur, par recherche de libellé via l'API publique Nominatim (OpenStreetMap), ou par création manuelle en saisissant les coordonnées. Contraintes Nominatim : recherche déclenchée par action explicite de l'utilisateur (pas d'autocomplétion), throttle à 1 requête/seconde pour toute l'application, identification par User-Agent/Referer personnalisé, attribution OSM, cache des résultats.
- **Fond de carte** : tuiles vectorielles OpenFreeMap, sans clé API, conservé pour la v1 (pas de garantie de service). Le fournisseur de tuiles doit rester changeable via l'URL de style MapLibre, pour migrer vers une autre source (MapTiler, Stadia Maps, auto-hébergement) sans refonte.
- **Modèle des étapes** : le document contient une liste ordonnée d'étapes par itinéraire ; les POIs absents de toutes ces listes sont des POIs orphelins, non reliés par le tracé.
- **Contenu textuel** : le document TipTap supporte les paragraphes et les titres, en plus des nœuds POI et de la liste ordonnée d'étapes. L'organisation en sections est optionnelle, laissée à l'utilisateur.
- **Format de fichier** : un objet contenant le titre, la version du format et le document ProseMirror (pas de JSON ProseMirror brut).
- **Volume** : le document peut contenir un nombre illimité de POIs et plusieurs itinéraires indépendants. Côté affichage, le clustering natif de MapLibre vise un rendu lisible de centaines à milliers de POIs à l'écran.
- **Point de vigilance** : le format d'échange est le JSON ProseMirror natif de TipTap : verbeux et peu adapté à la lecture humaine. Toute évolution vers un format plus léger nécessitera une couche de conversion.

## Testing Decisions

- Le seam principal reste **le format de fichier** : round-trip import/export (`export(import(f)) ≡ f`) sur l'objet complet (titre, version, document ProseMirror), couvrant POIs, listes d'étapes multiples, paragraphes et titres.
- Tester la **dérivation GeoJSON** depuis le document : un tracé par itinéraire, dans l'ordre des étapes, avec les POIs orphelins exclus des tracés.
- Tester les **contraintes Nominatim côté application** avec un client HTTP mocké : aucune requête en autocomplétion, throttle à 1 requête/seconde.
- Ne pas tester les détails internes de MapLibre ni le comportement des services externes (Nominatim, OpenFreeMap).

## Out of Scope

Rien d'explicitement exclu à ce stade.

## Open Questions

Aucune pour le moment.