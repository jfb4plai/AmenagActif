# Phase 1 — Base de données : détail pour relecture (brouillon)

Statut : **rien n'est appliqué.** Les fichiers SQL sont dans `supabase/migrations/ (20261209c à e) et supabase/tests/suivi_porte_A.sql ; ex-brouillons : ` (hors de `supabase/migrations/` pour éviter toute application par erreur). Syntaxe vérifiée par analyse (pglast) ; **aucune exécution** : pas de base de test à disposition. La porte A ne s'ouvre qu'après exécution du test sur une base de test et accord de JF.

## Fichiers

| Fichier | Contenu | Touche l'existant ? |
|---|---|---|
| `supabase/migrations/20261209_amenagactif_po.sql` (accord JF 2026-12-09, à exécuter) | `ar_pos`, `ar_ecoles.po_id` (rempli « Commune de Liège », déclencheur par défaut, puis `not null`) | **Oui : `ar_ecoles` (table partagée)** |
| `01_acces.sql` | `ar_suivi_ecoles`, `_listes`, `_cours_classe`, `_accompagnants` ; fonctions d'accès ; RLS et GRANT | Non (lit `ar_profils_acces`, `ar_eleves`, `ar_classes`, `ar_annees`) |
| `02_entrees.sql` | `ar_suivi_lots_import`, `_entrees`, `_entree_accomp` ; déclencheurs ; RLS | FK vers `ar_eleves`, `ar_ecoles`, `ar_classes` (voir risque R1) |
| `03_journaux.sql` | `_journal`, `_journal_sorties`, `_stats_periodes` ; fonctions de journalisation | Non |
| `test_porte_A.sql` | ~60 contrôles, transaction annulée, faux comptes et fausses écoles préfixés « ZZ » | Aucune trace (rollback) |

Ordre : 00 (accord JF), 01, 02, 03, puis le test. Chaque fichier est dans une transaction et réexécutable seulement après suppression (les `create table` ne sont pas `if not exists`, volontairement : un fichier rejoué par erreur doit échouer plutôt que masquer une dérive).

## Choix de conception à valider

**D-A1 (décidé le 2026-12-09 : option 1, appel par l'interface). Journal des lectures par un admin.** Une base ne peut pas intercepter un `SELECT`. Retenu : fonction `ar_suivi_journaliser_lecture(eleve)` appelée par l'interface quand un admin ouvre un élève. Limite : un admin qui interroge la base à la main n'est pas journalisé. Alternative : lecture admin uniquement par fonction qui journalise, avec `SELECT` direct interdit aux admins ; plus fiable, mais complique l'écriture (la RLS de mise à jour exige de voir la ligne). Recommandation : version appelée par l'interface en v1, limite écrite dans l'AIPD.

**D-A2 (décidé le 2026-12-09 : retrait conservé). `service_role` sans aucun droit sur les tables de suivi.** Le service role contourne la RLS ; lui retirer les droits garantit qu'aucune fonction `/api` ne peut lire le suivi, même par erreur. Écart volontaire avec le modèle de GRANT du CLAUDE.md (qui prévoit `service_role`). Les fonctions de purge, de génération de statistiques et d'annulation de lot seront `security definer`. Contrepartie : tout futur besoin serveur passe par une fonction nommée.

**D-A3 (décidé le 2026-12-09 : règle conservée). Admin et interrupteur.** Les admins lisent même si l'école est coupée (revue, purge), mais n'écrivent pas : activer d'abord l'école, puis importer.

**D-A4 (décidé le 2026-12-09 : option 2). Modifier ou supprimer une entrée.** Retenu : droit de lecture de l'élève ET écriture dans la classe de saisie de l'entrée ; l'admin corrige l'historique d'une école active. Texte initial de la question : Autorisé à qui peut la lire (agent coché sur la classe actuelle, référent de l'école, admin), y compris une entrée saisie dans une autre classe ou école. La matrice de la spec dit « classes cochées » ; à confirmer que modifier l'historique saisi ailleurs est voulu. Alternative : restreindre la modification aux entrées dont `classe_id` est une classe accessible.

**D-A5. Valeurs de présence.** `present`, `absent`, `exterieur` (la maquette n'en précise pas les codes).

**D-A6. Le déclencheur impose, il ne vérifie pas seulement.** À l'insertion, école, classe et statut sont recopiés de la fiche de l'élève ; une `classe_id` fournie et différente est refusée.

**D-A7. Statistiques.** La table existe, sans droit d'écriture. La fonction de génération (gel) et le refus de purge sans gel viennent aux phases 6 et 9.

## Risques à connaître avant d'appliquer

- **R1. Comportement existant modifié.** Supprimer un élève, une classe ou une école qui a des entrées de suivi devient impossible (FK `RESTRICT`). Une direction qui supprime une classe peut donc recevoir une erreur. Message à traduire côté interface (tâche 1.4) ; aujourd'hui l'erreur serait brute.
- **R2. Performance.** Chaque ligne lue appelle `ar_suivi_peut_lire_eleve`, qui parcourt la chaîne des fiches. À mesurer sur un volume réaliste (plusieurs milliers d'entrées) avant la porte A ; repli possible : colonne « fiche courante » maintenue par déclencheur.
- **R3. `ar_eleves` peut exiger des colonnes que le test ne remplit pas** (migration `nom_famille` de 2026-10-12 notamment). Adapter les `insert` des fixtures au premier échec.
- **R4. Libellé du PO.** « Commune de Liège » est une hypothèse (migration 0).
- **R5. Chaîne cassée.** Un élève recréé à la main n'a pas de prédécesseur : son historique ne le suit pas. Contrôle prévu dans la liste de revue (phase 6).
- **R6. Fonctions appelées par les politiques.** Une politique s'exécute avec les droits de l'appelant ; toute fonction qu'elle appelle doit donc être exécutable par `authenticated`. Seules `ar_suivi_membre` et `ar_suivi_eleve_courant` restent internes ; le test 8.3 vérifie que `anon` n'exécute rien.

## Ce que le test couvre (rapport avec l'audit, partie 1)

1.x lecture par rôle (admin, référent A, agent coché, agent non coché, direction, référent B, compte révoqué) · 2.x écriture et déclencheurs (classe falsifiée, absent concerné, présent non concerné, cours obligatoire, date future, longueur, champs immuables) · 3.x cases, listes, interrupteur · 4.x école coupée · 5.x changement de classe en cours d'année (l'ancien agent perd l'accès, le nouveau voit tout l'historique) · 6.x suppressions refusées sans perte · 7.x journaux en ajout seul, sans contenu, statistiques admin seul · 8.x droits Postgres (`anon`, `service_role`, `search_path`, RLS actif, pas de vue ni de realtime).

**Non couvert à ce stade** (phases suivantes) : reprise d'année par `ar_reprendre_eleve` (audit 1.19, tâche 1.6), fusion de classes, purge, gel, import, performance, attaque avec jetons réels via l'API REST (audit partie 1, essais avec vrais jetons).

## Pour avancer

1. JF relit ce document et tranche D-A1 à D-A4.
2. JF donne l'accord pour la migration 0 (touche `ar_ecoles`).
3. Exécution du test sur une base de test ; chaque contrôle vu rouge sur une version cassée.
4. `/security-review` sur les quatre fichiers, puis seulement application à la base partagée avec accord explicite.

## Revue de sécurité des fichiers (2026-12-09)

Relecture des brouillons 01 à 03 et du test, sans exécution. **Quatre failles corrigées dans les brouillons, un point ouvert, trois points acceptés.**

**Corrigées**
1. **Fonctions internes exécutables par tout compte connecté.** Supabase donne `EXECUTE` à `authenticated` par défaut ; mon `revoke … from public, anon` ne le retirait pas. `ar_suivi_membre(ecole, compte, rôles)` aurait permis d'interroger le rôle et les écoles de n'importe quel autre compte, et `ar_suivi_eleve_courant` la fiche courante de n'importe quel élève. Retiré explicitement ; test 8.8.
2. **`TRUNCATE` et autres privilèges par défaut.** Les privilèges par défaut peuvent aussi donner `TRUNCATE`, `TRIGGER`, `REFERENCES` à `authenticated`, et `TRUNCATE` ignore la RLS et les déclencheurs (journal compris). Les tables passent par `revoke all … from authenticated` avant les `grant` voulus ; tests 8.9 et 8.10.
3. **Un auteur pouvait effacer sa trace.** Le déclencheur laissait passer `cree_par = null` (prévu pour la suppression d'un compte). Désormais `null` n'est accepté que si le compte n'existe réellement plus ; tests 2.18 et 2.19.
4. **Déclencheurs sans retrait d'exécution.** Les fonctions de déclencheur n'ont pas d'appelant direct : `EXECUTE` retiré à tous.

**Point ouvert, tranché le 2026-12-09 (option 1 : durée de vie de 12 mois et fonction de purge dédiée, `ar_suivi_purger_journal`, admin seul ; tests 7.3 à 7.3c)**
- **Le journal garde des identifiants d'élèves après la purge.** Il est en ajout seul (un déclencheur refuse toute suppression, même celle d'une fonction de purge), et `eleve_id` y reste : donnée pseudonyme conservée au-delà du 30 septembre, ce qui contredit D1 pour les élèves purgés. Options : (a) durée de vie du journal fixée (par exemple 12 mois) et fonction de purge dédiée qui supprime ou met à null `eleve_id` des lignes anciennes, avec exception du déclencheur ; (b) ne plus enregistrer `eleve_id` mais seulement l'école et le type d'action pour les écritures, en le gardant pour les lectures d'admin. À décider avec JF et le DPO ; à consigner dans l'AIPD.

**Acceptés (à connaître)**
- Le message d'erreur d'une suppression refusée (clé étrangère) révèle qu'un élève a du suivi, y compris à une direction qui tenterait de supprimer une classe. Information minime, sans contenu.
- `ar_suivi_journaliser_sortie` accepte un périmètre en texte libre (200 caractères) : un agent peut y écrire n'importe quoi, lisible des seuls admins. À encadrer par une consigne, pas par la base.
- Un administrateur lit sans trace s'il passe directement par la base (D-A1, limite assumée).

**Non vérifié** : tout ce qui demande exécution (comportement réel des politiques, performance de la chaîne, privilèges par défaut du projet partagé). Le test de la porte A les couvre.
