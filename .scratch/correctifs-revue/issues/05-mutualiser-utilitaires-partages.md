# 05 : Mutualiser les utilitaires partagés

**What to build:** Les règles métier et utilitaires dupliqués sont regroupés dans des helpers partagés sans changer le comportement observable de l'application.

**Blocked by:** 01 : Fiabiliser le formulaire POI ; 03 : Éviter les doublons et réponses périmées en recherche.

**Status:** done

- [x] La détection et le parsing des nombres ainsi que la vérification des bornes de latitude et de longitude reposent sur une source unique partagée par le formulaire POI et la dérivation cartographique.
- [x] L'accès sécurisé au stockage local navigateur et le test d'objet JSON non-tableau sont mutualisés.
- [x] Les ensembles statiques de validation du format de document sont créés une seule fois au chargement plutôt qu'à chaque appel.
- [x] Le handler de conversion de la syntaxe géographique est partagé entre frappe et collage, la création d'erreur de réponse invalide du géocodage est centralisée, le parcours récursif du document pour la carte est factorisé, et les attributs d'un POI circulent dans un type unique.
- [x] Le typecheck, tous les tests existants et le build réussissent sans régression fonctionnelle.

## Comments

- Implémenté dans `4564312`.
- Revue Spec finale : aucune exigence manquante, régression ou scope creep.
