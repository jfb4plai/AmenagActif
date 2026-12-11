# AménagActif — Suivi des interventions : plan d'implémentation

Date : 2026-12-09. Spec : `docs/superpowers/specs/2026-12-09-amenagactif-suivi-interventions-design.md`. Audit : `docs/audit-suivi-interventions.md` (la feuille de validation fait foi).
Statut : **plan révisé le 2026-12-09 (conservation par élève actif), rien d'exécuté.** Ne démarrer qu'après la porte 0.

Règles de ce plan
- Chaque phase se termine par une **porte d'audit** : pas de phase suivante tant que la porte n'est pas validée dans la feuille.
- Migrations : écrites dans `supabase/migrations/`, **jamais appliquées sans l'accord explicite de JF** (base partagée `dfoaumjleqtxjeaplnna`). Ordre : migration, vérifications SQL, puis front.
- Nommage `ar_suivi_*`, migrations `202612xx_amenagactif_suivi_*.sql`, `GRANT` explicites, jamais de vue, jamais de realtime.
- Branche `main`. `npx vite build` et `npm test` verts avant tout push. Test des routes `/api/*` : `npm run dev` ne les exécute pas ; voir `.claude/launch.json` (configuration `amenagactif-vercel`, `NODE_OPTIONS=--use-system-ca`).
- Tests : domaine pur en Vitest (`tests/domain/`), SQL dans `supabase/tests/`. Données fictives uniquement.
- Les champs de formulaire suivent la règle PLAI : label, placeholder concret, aide sous le champ.

## Phase 0 — Porte d'entrée

| # | Tâche | Sortie |
|---|---|---|
| 0.1 | D15 (stockage par élève), D2, D3, D12, D13, D14, D16, D17 décidées. Restent : D18 (indicateurs, seuil), D19 (PAR, à confirmer auprès de la FWB) | Spec passée de « brouillon » à « validée » |
| 0.2 | **Deux fichiers lus** (2026-12-09) : modèle de l'école test (4 lignes « essai ») et fichier de primaire (4 lignes, noms d'élèves remplacés ; noms d'agents non recopiés). **Un fichier supplémentaire n'est pas nécessaire avant la phase 5** : les cas manquants (« Pour l'élève », absences, « tous les élèves », autre agent) sont reconstruits en fixtures inventées ; un fichier réel de plus ne sert qu'à vérifier ces hypothèses avant l'import | Fixtures inventées |
| 0.3 | Décisions **du Pôle** (validées par sa direction, 3e admin), à consigner au registre des traitements : durée (D1), accès (D14), sauvegardes du fournisseur, seuil des statistiques (D18). Information des familles : couverte par les processus IPT et PAR (spec 2). **Transferts vérifiés dans le code (2026-12-09) : `eleve_precedent_id` conservé** | Notes dans la spec |
| 0.5 | **Analyse d'impact (AIPD)** rédigée et validée par le Pôle ; condition d'activation hors école test | Document au registre |
| 0.6 | Gouvernance : la direction du Pôle (3e admin) valide ou interdit toute modification de l'application ; sa validation est demandée à chaque porte d'audit | Ligne dans la feuille de validation |
| 0.4 | Créer `memory/amenagactif-suivi-session-prompt.md` (fait le 2026-12-09) | Fil conducteur entre sessions |

## Phase 1 — Base de données (porte A)

| # | Tâche | Fichiers |
|---|---|---|
| 1.0 | **Migration 0 (PO)**, préalable, hors suivi : `ar_pos`, `ar_ecoles.po_id` rempli avec le PO de Liège puis `not null`. Le PO sert aux **statistiques par PO**, pas aux droits de lecture. Touche une table existante partagée : accord explicite de JF avant application | `…_po.sql` |
| 1.1 | Migration A : `ar_suivi_ecoles`, `ar_suivi_listes`, `ar_suivi_cours_classe`, `ar_suivi_accompagnants`, fonctions `ar_suivi_ecole_active`, `ar_suivi_eleve_courant` (chaîne des successeurs), `ar_suivi_peut_lire_eleve`, `ar_suivi_peut_ecrire_classe`, `ar_suivi_peut_cocher` (`security definer`, `search_path`, `revoke … from public, anon`). Direction exclue. Mesurer le coût de la chaîne par ligne. Modèle : `20260924_amenagactif_agent_plai_editeur.sql` | `supabase/migrations/202612xx_amenagactif_suivi_acces.sql` |
| 1.2 | Migration B : `ar_suivi_entrees` (une entrée par élève, `groupe_id`, `statut_eleve` figé à la saisie), `ar_suivi_entree_accomp`, `ecole_id` de saisie (déclencheur), FK `RESTRICT` vers `ar_ecoles` et `ar_eleves`, `classe_id` en `on delete set null` (contexte), contraintes, déclencheurs (absent non concerné, `classe_id` = classe de la fiche, `eleve_id` et `classe_id` immuables, `cree_par` imposé) | `…_suivi_entrees.sql` |
| 1.2b | **Étiquettes** (décision JF, 2026-12-11) : table `ar_suivi_etiquettes` (catalogue **unique pour tous**, 5 codes : libellé, couleur, forme, description, `archivee`), lecture pour tout compte ayant accès au suivi, **écriture réservée aux admins du Pôle**, jamais supprimée si utilisée (archivage), modifications au journal. Colonne `etiquettes smallint[]` sur `ar_suivi_entrees` (facultative, copiée sur les N entrées d'une saisie, comme le texte commun) ; déclencheur : codes présents au catalogue et non archivés à l'écriture, sans doublon, 5 au plus ; index GIN pour le filtre. Modifier les étiquettes d'une entrée = écriture dans sa classe de saisie (D-A4). Aucune règle ne déduit un indicateur sur un élève à partir des étiquettes | `…_suivi_etiquettes.sql` |
| 1.3 | Migration C : `ar_suivi_lots_import`, `ar_suivi_journal`, `ar_suivi_journal_sorties`, `ar_suivi_stats_periodes` (agrégats figés, admin seul). Journaux en ajout seul. Déclencheur d'écriture du journal sur `ar_suivi_entrees` | `…_suivi_journaux.sql` |
| 1.4 | Messages d'erreur exploitables pour le refus de suppression d'une classe ou d'un élève (code SQL distinct, traduit côté interface) | migration B + `SaisieEcole.jsx` (traduction seulement) |
| 1.5 | Tests SQL : matrice de la partie 1 de l'audit (1.1 à 1.25), chacun vu **rouge** sur une version cassée avant d'être accepté ; plus les étiquettes (1.2b) : code hors catalogue, doublon, étiquette archivée refusés à la saisie ; écriture du catalogue par un non-admin refusée ; entrée d'une classe non cochée non étiquetable ; filtre OU/ET exact | `supabase/tests/suivi_*.sql` |
| 1.6 | Vérifier que reprise d'année, changement de classe et fusion de classes ne perdent aucune intervention (audit 1.19) | tests SQL |

**Porte A** : audit parties 1 et 6.3 complètes, preuves archivées. `/security-review` sur les migrations. Accord de JF pour appliquer à la base partagée.

## Phase 2 — Domaine pur (sans interface)

Modules purs dans `src/domain/suivi/`, tests Vitest dans `tests/domain/suivi*.test.js`.

| # | Module | Contenu |
|---|---|---|
| 2.1 | `regles.js` | Concerné/présence, obligations par type, dates futures, validation des champs, éclatement d'une saisie en N entrées (`groupe_id`) |
| 2.2 | `vueEleve.js` | Historique d'un élève sur toute sa chaîne : entrées individuelles et collectives, absences enregistrées, contenu masqué si absent et non concerné |
| 2.3 | `documentReunion.js` | Document d'un élève : jamais un autre nom, jamais la note d'un autre, jamais le nombre d'élèves ; contrôle des prénoms (casse, accents) |
| 2.4 | `pseudonymiser.js` | Règles de la spec (section 7), insensible à casse et accents, du plus long au plus court, « mots à masquer », sortie en segments (texte, remplacement) sans HTML. Corpus piégé de l'audit 4.4 |
| 2.5 | `importExcel.js` et `rapprochementNoms.js` | Lecture par préfixe d'en-tête, dates (série, texte), présence, accompagnants, statut de ligne, empreinte, idempotence ; **rapprochement tolérant des noms libres** (spec 3.1) : normalisation, valeurs distinctes, valeurs de groupe, cellules multi-noms, statuts sûre / à valider / inconnue. Jeu de tests : variantes de casse, accents, ordre nom-prénom, initiales, fautes, homonymes |
| 2.6 | `conservation.js` | Élèves à purger au 30/09 : sans fiche dans l'année active, `termine` inclus, `transfert` en attente exclus (liste de revue) |

Gate : tests verts, couverture des cas de l'audit 4.1 à 4.4 et 5.2 à 5.8 au niveau du domaine.

## Phase 3 — Interface de saisie (porte B)

| # | Tâche | Fichiers |
|---|---|---|
| 3.1 | Capacités `suivi_*` dans la matrice des droits, avec `preuve` | `src/domain/droits.js`, `tests/domain/droits.test.js` |
| 3.2 | Routes `/suivi`, `/suivi/classe/:classeId`, `/suivi/eleve/:eleveId`, garde par rôle **et** chargement conditionné par la réponse de la base (le garde de rôle seul laisse passer un agent non coché) | `src/App.jsx`, `src/pages/Suivi*.jsx` |
| 3.3 | Lien « Suivi » dans le menu seulement si le suivi est actif pour une école du compte et que le rôle le permet | `src/components/Nav.jsx` |
| 3.4 | Sélection d'**une ou plusieurs classes** (D20, fiche groupée en raccourci) ; onglets Saisir, Liste, Élèves : saisie une fois pour 1 à N élèves, concerné/présence, contrôle des prénoms non bloquant, aides sous chaque champ, 16 px, clavier. **Aperçu des 5 dernières interventions de la classe** (décidé par JF le 2026-12-11 : vue par classe, tous accompagnants confondus, pas de sélecteur d'élève, pas de bouton « reprendre ce texte ») à côté du formulaire de l'onglet Saisir, avec école et accompagnant de saisie. Bouton « Voir tout l'historique de la classe » : lien normal `target="_blank"` vers `/suivi/classe/:classeId` (filtres élève, type, accompagnant, période, recherche dans les textes ; pagination). Mêmes fonctions de lecture `ar_suivi_*`, aucun droit nouveau. Maquette : onglet Idées, 2026-12-11. **Étiquettes** (décision JF, 2026-12-11, remplacent la demande de mots colorés, différée) : bloc facultatif « Étiquettes » dans le formulaire, pastilles à cocher (nom + forme + couleur, jamais la couleur seule : daltonisme, impression noir et blanc), légende visible ; pastilles affichées dans l'aperçu, la liste et l'historique ; filtre « au moins une de » (OU), « toutes » (ET), « sans étiquette » ; tri possible. Sens des couleurs fixé par le Pôle, identique pour tous les agents | `src/pages/suivi/*`, `src/components/suivi/*` |
| 3.5 | Administration : interrupteur par école (onglet Écoles), listes cours/motifs, « Accompagnants de la classe » (admin et référent), avec raccourci « cocher une fiche groupée » qui coche chacune de ses classes ; **catalogue des étiquettes** (admins du Pôle seuls : libellé, couleur, forme, description, archiver ; jamais supprimer) | `src/pages/administration/EcolesTab.jsx` et nouveaux composants |
| 3.6 | Vidage du cache de requêtes à la déconnexion et au changement de compte (audit 3.3), **dans tous les onglets ouverts** (l'historique s'ouvre dans un second onglet) | `src/lib`, `src/hooks` |
| 3.7 | Aucune donnée de suivi dans l'adresse, le stockage local, le titre de l'onglet | revue de code |

**Porte B** : audit partie 3 et essais d'attaque (partie 8) avec les jetons de chaque rôle sur l'école test.

## Phase 4 — Sorties (porte C)

| # | Tâche |
|---|---|
| 4.1 | Document de réunion : aperçu puis PDF (impression navigateur avec feuille de style dédiée), « Document confidentiel ». **À décider** : étiquettes conservées (en nom, pas en couleur seule) ou retirées |
| 4.2 | Export pseudonymisé : aperçu surligné par nœuds React, « Pseudonymisé, pas anonyme », case « J'ai relu » avant « Copier », « mots à masquer ». **À décider** : étiquettes conservées ou retirées |
| 4.3 | ~~Export annuel par élève~~ **Retiré** (D1 révisée). Document de réunion et export pseudonymisé portent sur tout l'historique de l'élève, y compris saisi dans d'autres classes ou écoles |
| 4.4 | Journal des sorties (qui, quand, périmètre, jamais le contenu) ; limitation de débit côté serveur si l'écriture du journal passe par `/api` |

**Porte C** : audit partie 4 complète, taux de résidus de pseudonymisation mesuré sur le corpus et publié.

## Phase 5 — Import (porte D)

| # | Tâche |
|---|---|
| 5.1 | Page d'import (admin) : école, année, **une ou plusieurs classes** (D20), fichier ; limites de taille (≤ 2 Mo) et de lignes (≤ 400) ; lecture dans le navigateur avec `exceljs` chargé à la demande (dépendance de production, à valider : aujourd'hui `devDependencies`) |
| 5.2 | Simulation sans écriture ; **écran de rapprochement par valeur distincte** de la colonne Élève (spec 3.1) ; valeurs de groupe → élèves IPT de la classe, avec avertissement pour les élèves arrivés après la date de la ligne ; jamais de création d'élève |
| 5.3 | Import transactionnel par lot, empreinte pour l'idempotence, annulation du lot entier |
| 5.4 | Verrou École test tant que la démonstration n'est pas validée |

**Porte D** : audit partie 5 complète, avec une ligne réelle fournie en 0.2 puis, si JF l'autorise, une copie réelle dont les noms ont été remplacés.

## Phase 6 — Conservation et purge (porte E)

| # | Tâche |
|---|---|
| 6.1 | Fonction SQL de purge (simulation et réelle) : supprime les entrées des élèves sans fiche dans l'année active ; exclut les transferts en attente ; transaction unique ; journal de comptes seuls ; aucune archive |
| 6.2 | Tâche planifiée (`vercel.json` `crons` vers une route `/api/…` protégée par secret) ; rappels des 1er et 15 septembre aux admins et référents, sans donnée d'élève (`api/_lib/email.js`) |
| 6.3 | Liste de revue admin (avant le 30/09) : élèves à purger, transferts en attente, élèves actifs dont la chaîne semble rompue |
| 6.4 | **Génération et gel des statistiques** (cumul depuis le 1er septembre à la date de génération, par PO et par statut, attribution au PO de l'école de saisie) ; chaque génération est enregistrée avec sa date ; la purge de l'année close est refusée sans génération de cette année, avertissement si des entrées sont postérieures à la dernière génération | migration + test 6.13 |

**Porte E** : audit partie 6 complète. La première purge réelle ne se fait pas avant le 30/09/2027 ; d'ici là elle n'est exécutée qu'en simulation et sur fixtures.

## Phase 7 — Audit final (capital)

| # | Tâche |
|---|---|
| 7.1 | Rejouer toute la feuille (parties 1 à 8) sur l'école test, avec jetons réels des cinq profils |
| 7.2 | Les 12 scénarios de démonstration de la proposition, un par un, avec capture ou sortie |
| 7.3 | `/code-review high` puis `/security-review` sur l'ensemble du diff ; corriger tous les constats bloquants |
| 7.4 | Contrôles avant déploiement (audit partie 7) |
| 7.5 | Mise à jour de `docs/permissions-roles.md` (nouvelle ligne de droits), des modes d'emploi, du texte de l'onglet Idées (devenu réalisé) ; corriger « deux administrateurs » (3 aujourd'hui) et la durée de conservation dans `src/idees/suivi-interventions/proposition.html` et sa copie `docs/maquettes` si elle existe |
| 7.6 | Décision Go / No-Go : validation de la direction du Pôle et accord de JF, signés dans la feuille ; AIPD validée |

## Phase 8 — Déploiement progressif

École test (démonstration), puis une école réelle à la fois : activation, relevé avant/après, un mois de recul, puis école suivante. L'interrupteur permet de couper à tout moment.

## Phase 9 — Statistiques anonymisées par PO (avant l'ouverture du fondamental)

| # | Tâche |
|---|---|
| 9.1 | Fixer le **seuil de masquage** (décision du Pôle, à l'intégration des écoles fondamentales). Indicateurs, période et ventilation sont décidés (D18) |
| 9.2 | Fonctions SQL d'agrégation (année en cours à la demande, années closes depuis `ar_suivi_stats_periodes`), masquage des petits effectifs et masquage complémentaire |
| 9.3 | Représentation graphique des statistiques (dans l'esprit du tableau de bord PLAI), proportionnalité (dénominateurs depuis `ar_eleves`), génération datée, journalisation ; choix entre écran intégré avec export autonome et alimentation du tableau de bord existant |
| 9.4 | Audit partie 4 (4.9 à 4.15) |

**Porte F** : audit 4.9 à 4.15 complet, validation du livrable par le Pôle avant le premier envoi à un PO.

## Risques connus

| Risque | Parade |
|---|---|
| Étiquette lue par la seule couleur (daltonisme, impression noir et blanc, dyslexie) | Nom et forme toujours affichés avec la couleur ; critère de la porte B |
| Le sens d'une étiquette dérive d'une école à l'autre | Catalogue unique, modifiable par les admins du Pôle seuls, journalisé, légende visible |
| Mots colorés (différés hors v1) : si repris plus tard, exigences de sécurité à reprendre telles quelles | Texte brut + plages validées en base (couleur parmi 5 codes, bornes, sans chevauchement, plafond), colonne de tri calculée par déclencheur, positions en points de code Unicode (NFC), rendu par nœuds React, aucun HTML stocké, aucun éditeur riche ; même palette et même sens que les étiquettes |
| Une fonction existante donnant accès à la direction est réutilisée par erreur | Fonctions `ar_suivi_*` dédiées ; test 1.2 ; revue de code |
| Cascade silencieuse supprimant des interventions illisibles pour l'auteur de la suppression | `RESTRICT` ; tests 1.17 à 1.19 |
| Un chemin service role expose le suivi | Test 2.2 ; grep 2.1 |
| Pseudonymisation jugée « anonymisation » | Libellé fixe, relecture obligatoire, résidus listés |
| Chaîne `eleve_precedent_id` rompue (reprise non faite, élève recréé) : historique invisible | Liste de revue admin ; tests 1.28 et 6.9 |
| Historique lisible par des comptes sans lien avec l'élève | D14 : option A par défaut ; fonctions d'accès dédiées ; test 1.26 à 1.30 |
| Rapprochement de noms libres erroné | Validation par valeur distincte, jamais d'affectation silencieuse, test sur ligne réelle (0.2) |
| Sauvegardes du fournisseur au-delà du 30 septembre | Registre RGPD (0.3) |
| Ampleur : 5 parcours, 11 tables, interface, import, purge, audit | Livraison par phases avec portes ; estimation en jours non établie |
