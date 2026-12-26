# 04 : Intégrer la carte MapLibre et la sémantique d’itinéraires au shell React

**What to build:** À droite de l’éditeur React, le voyageur voit une carte MapLibre toujours synchronisée avec son document qui met en évidence ses POIs, trace ses Itinéraires et conserve la distinction des POIs orphelins. La carte reste visible lorsqu’il fait défiler un long document, se replace proprement sous l’éditeur sur écran étroit et lui permet de recadrer les POIs ou de comprendre un incident du fond de carte.

**Blocked by:** 02 : Basculer l’application vers React et l’éditeur Simple Editor adapté.

**Status:** ready-for-agent

- [ ] Le montage MapLibre (création de la vue, worker, URL de style de fond de carte via la configuration d’environnement existante et destruction complète au démontage React) est encapsulé dans un composant React du panneau droit ; la fabrique de vue carte est injectable via props/contexte pour les tests, et les modules métier purs d’extraction des données carte (`map-data`) et de parcours du document sont réutilisés sans réécriture de leurs règles.
- [ ] Les mises à jour de l’éditeur TipTap mettent à jour les marqueurs et tracés de la carte : un Itinéraire correspond à chaque liste à puces contenant des POIs, plusieurs listes séparées par du texte ou un titre forment des Itinéraires indépendants, l’ordre de lecture des POIs (y compris plusieurs POIs et texte mélangés dans une même puce) définit l’ordre des Étapes, et les POIs hors liste restent des POIs orphelins.
- [ ] Les attributs ou marqueurs observables existants de la vue carte et son statut sont conservés suffisamment pour les tests et l’intégration sans dépendre de sélecteurs CSS de l’ancienne toolbar ; le panneau conserve un bouton « Recadrer les POIs » au-dessus de la carte qui recadre la vue sur les POIs du document.
- [ ] Un échec de chargement du fond de carte affiche une alerte visible et accessible sans casser l’éditeur ni le reste de l’application.
- [ ] Le panneau carte est sticky lorsque le contenu de l’éditeur défile sur écran large, avec une hauteur et un positionnement utilisables ; sous le point de rupture responsive d’environ 900 px, les colonnes s’empilent et la carte redevient non sticky sans chevauchement.
- [ ] Le cycle de vie React nettoie correctement la carte, ses écouteurs et les abonnements à l’éditeur au démontage ou au remplacement du composant, sans créer plusieurs instances de carte pour un même montage.
- [ ] Des tests d’intégration RTL utilisent une vue carte simulée injectée (`mapFactory`) pour vérifier la synchronisation des POIs/Itinéraires/Étapes/POIs orphelins, le recadrage sur clic, l’affichage de l’erreur de fond de carte et le nettoyage au démontage.
- [ ] Des tests E2E Playwright hermétiques (style de carte local minimal et fixtures existantes adaptées au nouveau DOM React) couvrent les POIs sur la carte, les tracés d’itinéraires et listes séparées, le mélange texte/POIs dans une puce, les POIs orphelins, « Recadrer les POIs » et l’alerte en cas d’échec du style de carte ; `typecheck`, `test`, `build` et `test:e2e` passent.

## Comments
