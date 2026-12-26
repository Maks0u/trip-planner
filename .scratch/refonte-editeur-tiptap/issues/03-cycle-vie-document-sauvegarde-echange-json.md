# 03 : Gérer le cycle de vie du document, la sauvegarde et l’échange JSON

**What to build:** Le voyageur identifie et sauvegarde automatiquement son voyage dans la barre supérieure de la nouvelle interface React, le retrouve après rechargement de la page et peut le remplacer ou l’échanger par fichier JSON v1 sans risquer une perte silencieuse. Nouveau document et Import respectent la confirmation native du navigateur, refusent proprement tout fichier incompatible sans toucher au document courant, ferment les contextes transitoires et repartent sur un historique undo/redo vide.

**Blocked by:** 02 : Basculer l’application vers React et l’éditeur Simple Editor adapté.

**Status:** ready-for-agent

- [ ] Une barre de document React pleine largeur au-dessus de la grille contient à gauche le champ « Titre du document » (libellé et placeholder métier conservés, indépendant du contenu de l’éditeur) et à droite les boutons « Nouveau document », « Importer », « Exporter » avec un champ de fichier accessible pour l’import.
- [ ] La clé de stockage local existante (`trip-planner:document:v1`) et le mécanisme de stockage métier sont réutilisés sans changement de format : un titre et un contenu sauvegardés par l’ancienne ou la nouvelle interface sont restaurés au chargement, et toute modification du titre ou de l’éditeur déclenche la sauvegarde automatique.
- [ ] Un échec de sauvegarde locale affiche un message d’avertissement ou d’erreur visible et accessible sans empêcher la poursuite de l’édition ni l’export ; les alertes d’erreur et d’avertissement utilisent les rôles accessibles appropriés (`role="alert"` le cas échéant).
- [ ] L’export produit un fichier JSON `{ title, version: 1, doc }` téléchargé avec un nom de fichier exploitable ; l’import réutilise le parseur métier et accepte aussi bien les anciens fichiers v1 (titres H2/H3 uniquement) que les fichiers contenant H1, H4, H5 ou H6, les marques gras/italique, les listes à puces et les POIs.
- [ ] La fonction de confirmation est injectable en props et vaut `window.confirm` par défaut : Nouveau document et Import sur un travail modifié/non vierge demandent confirmation ; un refus ne modifie ni titre, ni contenu, ni historique, et les messages d’erreur d’import antérieurs sont réinitialisés lors d’un Nouveau document confirmé.
- [ ] Un import invalide (JSON mal formé, racine incomplète, `version` différente de 1, nœud ou marque hors liste blanche comme `codeBlock`, `image`, `orderedList` ou `link`, niveau de titre hors 1–6, `listItem` imbriqué ou multi-paragraphe) est refusé avec un message explicite sans altérer le contenu, le titre ni l’historique undo/redo courant.
- [ ] Après un Nouveau document confirmé ou un Import valide appliqué, l’historique TipTap est explicitement vidé (`clearHistory` ou mécanisme équivalent) : un Ctrl+Z ou un clic sur « Annuler » ne restaure pas l’ancien document et le bouton Annuler est dans l’état cohérent d’historique vide ; le mécanisme prévu pour fermer les popovers POI est appelé lors de tout remplacement de document.
- [ ] Le stockage et la fonction de confirmation sont injectés au composant `App` (avec valeurs par défaut navigateur) et la logique pure de stockage et de fichier JSON reste dans ses modules TypeScript sans React.
- [ ] Des tests d’intégration RTL (rôles, labels, userEvent, stockage et confirmation simulés) couvrent montage/restauration, édition et sauvegarde, échec de stockage non bloquant pour l’export, confirmation acceptée/refusée, import invalide sans altération, vidage d’historique et démontage propre.
- [ ] Des tests E2E Playwright hermétiques couvrent la gestion native des événements `dialog` (accepter/refuser), la persistance après rechargement, l’import d’un ancien JSON v1, le refus d’un JSON invalide et un round-trip complet export → Nouveau document → Import incluant titres H1–H6, gras/italique, plusieurs listes à puces non imbriquées et POIs existants ; `typecheck`, `test`, `build` et `test:e2e` passent.

## Comments
