# 03 : Créer la session d'édition POI et monter un popover partagé unique

**What to build:** Un seul popover partagé sert à la création et à l'édition des POI sous la direction d'une session d'édition unique : les chips redeviennent des déclencheurs légers sans service de géocodage propre, cliquer sur une chip après avoir tapé du texte avant elle ouvre toujours le bon POI, et la fermeture d'un popover ne re-rende pas toutes les chips.

**Blocked by:** 02 : Introduire le module de document ouvert et unifier persistance et remplacement

**Status:** done

- [x] Une autorité unique (contexte de session exposant un état mémoïsé et des callbacks stables, dont fermeture enveloppée dans `useCallback` et incluse aux dépendances) possède la cible ouverte : création avec position du curseur mémorisée à l'ouverture, ou édition d'un nœud POI identifié.
- [x] Un seul composant de popover est monté au niveau partagé et affiche le formulaire en création ou en édition selon la cible, avec ancrage visuel au chip ouvert, modalité préservée et fermeture sur clic extérieur, Échap ou Annuler sans modification.
- [x] Les chips n'ont plus leur propre Popover Radix, ni leur propre service de géocodage, ni d'abonnement `transaction` par chip : le service de géocodage est partagé via une précédence d'injection unique sans fallback dupliqué.
- [x] La position d'un nœud en édition est résolue à l'ouverture via l'API ProseMirror et maintenue à jour uniquement pour la cible ouverte : insérer du texte avant une chip puis l'ouvrir modifie bien ce nœud et jamais un voisin.
- [x] Le raccourci Entrée du nœud POI et le bouton de toolbar ouvrent la session via son interface directe plutôt que par un CustomEvent global dédié ; la position de création utilisée à l'enregistrement est celle capturée à l'ouverture du formulaire.
- [x] La création, la modification et la suppression de POI conservent leurs invariants de transaction (garde de position/nœud, isolation de l'historique, restauration de sélection / `NodeSelection` et focus éditeur à la fermeture, suppression sans confirmation avec undo fonctionnel) ; la politique de focus (champ de recherche à l'ouverture, éditeur à la fermeture sans effet sur la fermeture d'un autre popover) est portée par la session et remplace l'ancien helper de focus.
- [x] La session expose une notification de fermeture sur remplacement du document consommée depuis le module de document ouvert (fermeture du popover et invalidation des recherches à l'import ou au Nouveau document) ; le contexte et les providers de cycle de vie document devenus inutiles sont supprimés.
- [x] Le déclencheur de chip expose un rôle bouton compatible avec la sélection de nœud ProseMirror et un nom accessible explicite (action d'édition et libellé ou coordonnées), tout en restant ouvrable au clavier.
- [x] Les tests de la session vérifient sans monter toute l'application la cible création/édition, l'ouverture du bon nœud après insertion antérieure, la fermeture au remplacement, l'isolation d'historique et l'unicité du service de géocodage ; les tests RTL existants d'édition via chip sont adaptés au popover partagé et verts ; `npm test`, `npm run typecheck` et `npm run build` passent.

## Comments

- Vérifié : `npm test` (142 tests), `npm run typecheck`, `npm run build` et les 14 tests E2E Playwright POI/cycle de vie passent.
