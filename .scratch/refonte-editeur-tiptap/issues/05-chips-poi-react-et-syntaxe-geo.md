# 05 : Afficher les POIs en chips React au libellé seul et préserver la saisie `geo:`

**What to build:** Dans l’éditeur React, chaque POI apparaît comme une chip compacte ne montrant que le nom du lieu (ou « POI » s’il est vide), tout en gardant ses coordonnées consultables au survol et dans le document JSON. Le voyageur peut continuer à taper ou coller la syntaxe `geo:` pour créer instantanément ces chips, avec la même fidélité de mise en ligne et d’indépendance des POIs qu’auparavant.

**Blocked by:** 02 : Basculer l’application vers React et l’éditeur Simple Editor adapté.

**Status:** ready-for-agent

- [ ] Le nœud `poi` reste `inline: true`, `atom: true`, `group: 'inline'` et `selectable: true`, avec les attributs textuels `label`, `lat` et `lng` (défaut `''`, sérialisés en `data-label`, `data-lat`, `data-lng`), le parseur HTML sur `span[data-type="poi"]` et `contenteditable="false"` dans le HTML rendu.
- [ ] Une NodeView React ajoutée via `ReactNodeViewRenderer` utilise impérativement `NodeViewWrapper` rendu en balise inline `as="span"` (jamais un `<div>` de bloc au milieu du texte) et conserve `data-type="poi"` sur l’élément rendu.
- [ ] La chip affiche uniquement le libellé lorsqu’il est non vide et le texte de repli « POI » lorsqu’il est vide ; elle n’affiche pas les coordonnées dans son corps mais les expose dans un attribut natif `title` d’info-bulle (avec ou sans rappel du libellé) ; le `renderHTML` statique hors NodeView applique une règle textuelle cohérente.
- [ ] Un style visuel clair et compact est appliqué à la chip, notamment pour l’état de sélection de nœud ProseMirror, sans ajouter de pastille d’erreur dédiée aux coordonnées vides, non numériques ou inexploitables.
- [ ] Les expressions régulières et gestionnaires d’input rule et de paste rule de la syntaxe `[libellé](geo:lat,lng)` (séparateur décimal point) sont conservés : une occurrence complète tapée au clavier ou collée devient une chip dès qu’elle est reconnue, plusieurs occurrences collées produisent autant de POIs, et une syntaxe incomplète ou non reconnue reste du texte ordinaire sans message d’erreur bloquant.
- [ ] Deux occurrences du même lieu sont des définitions indépendantes : modifier les attributs de l’une via les commandes TipTap ne modifie ni l’autre ni leur position relative dans le texte, et l’extraction métier de la carte/itinéraires continue de retrouver leurs attributs depuis le JSON ProseMirror.
- [ ] La sélection au clavier standard entre nœuds atomiques fonctionne sur les chips (prérequis pour ouvrir l’édition par `Entrée` dans le ticket d’édition), et la navigation au sein d’un paragraphe n’est pas cassée par la NodeView inline.
- [ ] Des tests unitaires de l’extension et du schéma vérifient les attributs, la sortie HTML, les règles d’entrée/collage via les API publiques TipTap et l’absence de régression du validateur JSON sur des documents contenant ces chips.
- [ ] Des tests RTL (commandes, collage/événements fiables sous jsdom) et des tests E2E Playwright dans un vrai navigateur couvrent le rendu inline d’un libellé, le repli « POI », l’info-bulle de coordonnées, le style sélectionné, la saisie clavier et le collage de syntaxes `geo:` complètes ou incomplètes ; `typecheck`, `test`, `build` et `test:e2e` passent.

## Comments
