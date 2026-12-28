# 02 : Introduire le module de document ouvert et unifier persistance et remplacement

**What to build:** Le cycle de vie du document ouvert (titre, sauvegarde locale, nouveau document, import, export, confirmation de remplacement) est porté par un module unique et testable isolément ; ouvrir, importer ou modifier un document ne déclenche plus de double sauvegarde ni de course entre imports, la dernière version est toujours persistée au moment critique, et le composant principal redevient de la simple composition.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Un module de document ouvert possède le titre, la persistance, le dirty-check avec confirmation de remplacement, la lecture et l'analyse de fichier, l'export d'un instantané et le compteur/signal de génération du document, avec `storage` et `confirm` injectables de sorte que son comportement soit testable sans monter l'application.
- [x] Un remplacement de document (Nouveau document confirmé ou import réussi) applique le contenu sans émission d'update redondante, réinitialise l'historique une seule fois, persiste une seule fois, notifie explicitement le remplacement et incrémente le signal de génération qui déclenche la mise à jour de la carte même lorsque l'événement `update` de l'éditeur n'est pas émis.
- [x] Un `requestId` incrémenté à chaque import, vérifié après chaque `await` (lecture du fichier et analyse), et aussi incrémenté lors d'un Nouveau document ou d'un remplacement externe garantit que la dernière sélection gagne, qu'aucun résultat ni aucune erreur obsolète n'écrase l'état courant et qu'un import en cours est invalidé par une nouvelle action.
- [x] La sauvegarde du contenu de l'éditeur pendant la frappe est regroupée (debounce de quelques centaines de millisecondes) avec flush immédiat et garanti sur `blur` de l'éditeur, `pagehide`, démontage et remplacement/import explicite ; la sauvegarde du changement de titre reste synchrone ; un échec de sauvegarde locale produit toujours un avertissement non bloquant.
- [x] L'interface publique et le composant principal consomment ce module : les refs et doubles abonnements `update` dispersés disparaissent de la composition principale, et l'export expose un instantané cohérent du document courant.
- [x] Les tests du module vérifient import/Nouveau sans double persistance, mise à jour de la carte et du signal de génération sans `update`, courses de deux imports avec lectures différées, invalidation par Nouveau document, non-publication d'erreurs obsolètes, debounce et flush (`blur`, `pagehide`, démontage), sauvegarde synchrone du titre, confirmation dirty et remise à zéro de l'historique ; les tests d'intégration UI couvrent deux imports via l'input fichier et l'absence de double écriture `localStorage`.
- [x] Les tests existants ne sont adaptés que pour le contrat de sauvegarde de contenu débouncée (le test de sauvegarde synchrone du titre reste vert) ; `npm test` et `npm run typecheck` passent.

## Comments

- Vérifié : `npm test` (133 tests), `npm run typecheck` et `npm run build` passent.
