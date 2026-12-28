# 05 : Optimiser et fiabiliser la carte, et charger MapLibre paresseusement

**What to build:** Taper du texte ou modifier le titre ne renvoie plus les données POI/itinéraires à MapLibre lorsqu'elles n'ont pas changé, une popup de carte ouverte ne continue jamais d'afficher les données d'un POI modifié ou supprimé, les erreurs de fond de carte après chargement sont signalées sans bloquer l'édition, et le premier affichage de l'application ne télécharge pas immédiatement le bundle de MapLibre.

**Blocked by:** 02 : Introduire le module de document ouvert et unifier persistance et remplacement

**Status:** done

- [x] La vue carte compare structurellement les FeatureCollections nouvellement dérivées aux précédentes et n'appelle `setData` (ni ajustement de cadrage associé) que si les points ou les tracés ont réellement changé ; une mise à jour peut être planifiée hors du chemin synchrone de la frappe clavier.
- [x] La popup active conserve la référence de son feature ; lors d'une mise à jour des données, la politique déterministe retenue est appliquée : fermeture si le POI correspondant a disparu ou a changé, maintien uniquement sur correspondance exacte inchangée (des doublons strictement identiques étant indistinguables, conformément au glossaire).
- [x] Le libellé de repli de la popup de carte utilise le même formateur de libellé POI que la chip (« POI » au lieu de « POI sans libellé »).
- [x] Le chemin d'erreur fatale avant le chargement initial du style est conservé, mais les erreurs de sources ou de tuiles survenant après chargement sont transmises à un statut/callback non fatal, exposé dans l'interface comme état dégradé non bloquant (y compris via l'attribut `dataset` de statut existant sans casser les hooks E2E de la carte).
- [x] Le registre générique d'écouteurs non typé à base d'`any[]` est remplacé par une liste locale typée de fonctions de nettoyage dans la vue carte (ou typé sans `any` s'il est conservé).
- [x] Le panneau carte (et donc MapLibre et son CSS) est chargé paresseusement (`React.lazy` / import dynamique) derrière une frontière `Suspense` avec un repli léger ; le bundle initial exclut MapLibre et la taille de chunk principale n'est plus dominée par MapLibre.
- [x] Les fakes de carte dupliqués dans les tests sont consolidés en un fake partagé réutilisable ; les tests de vue carte vérifient l'absence de `setData` sur édition texte seule, la fermeture de popup sur POI modifié/supprimé et la remontée non fatale des erreurs post-chargement ; les tests E2E carte (dont le statut de chargement) passent avec le chargement paresseux ; `npm test`, `npm run typecheck` et `npm run build` passent.

## Comments

- Vérifié : `npm test` (157 tests), `npm run typecheck` et `npm run build` passent ; la suite E2E Playwright complète (22 tests, dont les 4 tests carte) passe avec le chargement paresseux. Bundle initial JS réduit de ~1,80 Mo à ~798 ko, sans MapLibre (déplacé dans un chunk asynchrone dédié).
