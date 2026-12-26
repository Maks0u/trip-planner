# 01 : Préparer l’outillage React/TipTap et le contrat JSON H1–H6

**What to build:** Préparer le terrain technique de la refonte sans changer encore l’interface visible du voyageur : l’outillage React, Sass, l’alias de chemin et l’écosystème de tests React sont opérationnels, les sources du Simple Editor et les styles typographiques sont copiés puis nettoyés dans le projet, et le validateur de fichiers JSON version 1 accepte les titres de niveaux 1 à 6. L’application actuelle et sa suite de tests continuent de passer.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] React, React DOM, leurs types, le plugin React de Vite, `@tiptap/react` et Sass sont installés ; les versions des paquets `@tiptap/*` restent alignées et compatibles, sans doublon de `@tiptap/pm`, et la configuration de build conserve la base relative de déploiement statique.
- [ ] Le plugin React et l’alias `@` pointant vers le dossier source sont configurés dans Vite et dans les configurations TypeScript concernées ; le plugin, les styles SCSS partagés du template et les styles de nœuds copiés compilent sans configurer Next.js.
- [ ] Le CLI officiel TipTap a copié les sources du Simple Editor et les composants visuels de nœuds (`paragraph-node`, `heading-node`, `list-node`) ; le contenu de démonstration externe, le gestionnaire d’upload d’image et le code mort lié aux extensions non retenues sont supprimés ou isolés prêts à être élagués, sans ressource chargée depuis le domaine de démonstration TipTap.
- [ ] Le paquet de styles de titres est complété (ou prévu pour être complété à son branchement) pour dimensionner explicitement H5 et H6, et les variables de thème clair sont prêtes (`color-scheme: light`, sans thème sombre).
- [ ] `@testing-library/react`, `@testing-library/user-event` et `@testing-library/jest-dom` sont installés et initialisés ; Vitest exécute en environnement `jsdom` les tests `.test.ts` et `.test.tsx`, avec nettoyage automatique des rendus et du stockage local entre tests, démontré par au moins un test `.tsx` simple passant.
- [ ] Le validateur d’import JSON conserve `version: 1` et la structure `{ title, version, doc }` et toutes ses listes blanches strictes (nœuds, marques `bold`/`italic` uniquement, attributs limités, `listItem` contenant exactement un paragraphe), à l’exception des niveaux de titre acceptés qui passent de `{2, 3}` à `{1, 2, 3, 4, 5, 6}`.
- [ ] Les tests unitaires du validateur couvrent l’acceptation des niveaux 1 à 6, le rejet des niveaux 0, 7, négatifs ou non numériques, la compatibilité des anciens fichiers v1 en H2/H3 et le refus inchangé des nœuds/marques/attributs non autorisés.
- [ ] L’interface vanilla existante n’est pas encore remplacée et tous les scripts de vérification existants (`typecheck`, `test`, `build`, `test:e2e`) passent.

## Comments
