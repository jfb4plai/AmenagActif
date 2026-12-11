# Audit du suivi des interventions — protocole et feuille de validation

Statut : protocole **écrit, non exécuté** (complété le 2026-12-11 : étiquettes, aperçu et historique de classe). Il porte sur des données d'élèves sensibles (difficultés, réunions, contacts CPMS et parents). **Aucune activation sur une école réelle sans cette feuille complétée et signée.**

Principes : un contrôle n'existe que s'il est exécuté contre la vraie base et la vraie API avec le jeton de chaque rôle ; un test sur l'écran ne prouve pas l'accès en base ; un test qui ne peut pas échouer ne compte pas (chaque test négatif est d'abord vu rouge sur une version volontairement cassée). Données de test : prénoms inventés uniquement, jamais de fichier réel dans le dépôt.

## Cadence

- **Porte A** après les migrations (avant tout code d'interface). **Porte B** après l'interface. **Porte C** après les sorties (document, export). **Porte D** après l'import. **Porte E** après la purge.
- **Audit final** : toutes les parties ci-dessous, sur l'école test, avec les 12 scénarios de démonstration de la proposition. Un échec bloque l'activation.
- Chaque porte : une ligne dans la feuille de validation (date, qui, résultat, preuve : sortie de commande ou capture).

## 1. Base de données : matrice rôle × table × action

Fixtures dans une transaction annulée (modèle : `supabase/tests/liens_rls.sql`, `set local role authenticated` + `request.jwt.claims`) : 2 écoles (A, B), 1 admin, 1 référent école A, 1 référent école B, 1 référent rattaché aux deux écoles via `ar_profils_acces_ecoles`, 1 agent coché sur la classe A1, 1 agent non coché sur A2, 1 direction école A, 1 compte sans profil (révoqué), `anon`. Fichiers : `supabase/tests/suivi_*.sql`.

Pour **chaque** table `ar_suivi_*` et chaque rôle ci-dessus, vérifier `select`, `insert`, `update`, `delete` : le résultat attendu est écrit à l'avance dans une matrice, pas déduit du résultat obtenu.

| # | Contrôle | Attendu |
|---|---|---|
| 1.1 | `anon` lit, insère, modifie, supprime sur chaque table | Refus (aucun GRANT) |
| 1.2 | Direction de l'école A : lecture et écriture, **y compris via `ar_can_read_ecole`/`ar_can_edit_ecole` qui lui donnent accès ailleurs** | 0 ligne, refus d'écriture |
| 1.3 | Agent non coché | 0 ligne de la classe, refus d'écriture |
| 1.4 | Agent coché sur A1 ; accès à A2 | A1 oui, A2 non |
| 1.5 | Référent école B sur l'école A | 0 ligne |
| 1.6 | Référent multi-écoles (colonne legacy `ecole_id` et table `ar_profils_acces_ecoles`) | Accès aux deux écoles, pas à une troisième |
| 1.7 | École dont l'interrupteur est coupé : référent et agent | 0 ligne et refus d'écriture ; admin toujours accès |
| 1.8 | Compte dont le profil vient d'être révoqué (`20260924b`) | Perte d'accès immédiate, sans attendre l'expiration du jeton |
| 1.9 | Agent tente de se cocher lui-même ou de cocher un autre | Refus |
| 1.10 | Référent tente d'importer, d'activer l'école, de modifier les listes | Refus |
| 1.11 | Insertion d'une intervention avec `classe_id` d'une classe non accessible | Refus (`with check`) |
| 1.12 | Déplacer une intervention vers une autre classe (`update classe_id`) | Refus (déclencheur) |
| 1.13 | Ajouter à une intervention un élève d'une autre classe | Refus |
| 1.14 | Élève absent ou en activité extérieure marqué concerné, type « avec l'élève » | Refus (contrainte) |
| 1.15 | Date future hors réunion planifiée ; textes au-dessus de la limite ; type inconnu | Refus |
| 1.16 | `update … set cree_par = <autre>` (usurpation) | Refus ou valeur ignorée |
| 1.17 | Supprimer une classe **contenant des élèves suivis**, ou supprimer un élève qui a des entrées (direction, référent, admin) | Refus `RESTRICT` avec message exploitable ; aucune ligne effacée en cascade |
| 1.18 | Supprimer une classe sans intervention | Comportement actuel inchangé |
| 1.19 | Reprise d'année, changement de classe, fusion de classes (`20261003*`, `fusionClasses`) en présence d'entrées de suivi | Aucune entrée perdue ni déplacée vers une classe non autorisée |
| 1.20 | Fonctions `security definer` : appel direct par `anon` et par un authentifié sans droit, avec des arguments arbitraires | Refus ou booléen faux ; aucune donnée renvoyée ; `search_path` fixé ; `execute` retiré de `public` |
| 1.21 | Aucune **vue** sur `ar_suivi_*` (une vue sans `security_invoker` contourne la RLS) | `select` sur `pg_views` vide pour ces tables |
| 1.22 | Aucune table `ar_suivi_*` dans la publication `supabase_realtime` | Absente |
| 1.23 | Toute nouvelle table : RLS active, `GRANT` conformes, aucune politique `using (true)` | Requête de contrôle sur `pg_class`, `pg_policies`, `information_schema.role_table_grants` |
| 1.24 | Journaux : un authentifié ne peut ni modifier ni supprimer `ar_suivi_journal` | Refus |
| 1.25 | Rôle `service_role` : seules les fonctions serveur prévues l'utilisent | Revue de code (partie 2) |
| 1.26 | **Le droit suit l'élève** : élève passé de la classe A1 (agent X coché) à la classe B1 (agent Y coché) après reprise. Agent X lit l'historique complet ? Agent Y ? | X : non (même pour ce qu'il a saisi) ; Y : oui, tout l'historique |
| 1.27 | Élève transféré dans une autre école du PO : référent de l'ancienne école, référent de la nouvelle | Ancienne : non ; nouvelle : oui |
| 1.28 | Chaîne rompue (fiche recréée sans `eleve_precedent_id`) | Historique invisible, jamais attribué à un autre élève ; signalé dans la liste de revue |
| 1.29 | Élève sans fiche dans l'année active (parti, `termine`) | Lisible par l'admin seul |
| 1.30 | Entrée saisie par un agent qui n'est plus coché ni rattaché à l'école | Perte d'accès immédiate, y compris à ses propres entrées |
| 1.31 | Saisie « pour N élèves » dont un élève est hors des classes accessibles | Refus de **toute** la saisie (aucune entrée partielle) |
| 1.33 | Saisie incluant des élèves PAR de la classe accessible | Acceptée ; aucune sélection « tous » par défaut qui les inclurait |
| 1.40 | Statut de l'élève figé dans l'entrée : un élève passe de PAR à IPT (ou l'inverse) après la saisie | Les entrées anciennes gardent leur statut d'origine ; les statistiques par statut ne bougent pas |
| 1.41 | Volume PAR : classe de 30 élèves PAR avec 300 entrées chacun | Temps de lecture et d'écriture mesurés et acceptables ; chiffres consignés |
| 1.42 | **Fiche groupée ≠ droit d'accès** : direction ou référent d'une autre école lit la fiche groupée ; agent coché sur une seule des deux classes d'une fiche groupée | La direction ne voit aucun suivi ; l'agent ne voit que les élèves de sa classe cochée ; une saisie couvrant les deux classes est refusée en entier (1.31) |
| 1.43 | Cocher une fiche groupée | Coche chacune de ses classes ; décocher une classe n'affecte pas l'autre ; supprimer la fiche groupée ne retire aucun droit |
| 1.44 | Élève passé de la classe A à la classe B **dans la même année, y compris vers une autre implantation** ; puis suppression de la classe A devenue vide | L'accès suit la classe B ; les entrées gardent leur école de saisie ; la classe A se supprime sans perte d'entrée (`classe_id` mis à `null`) ; les statistiques par PO restent attribuées à l'école de saisie |
| 1.34 | **Transfert entre deux PO** (école d'un PO vers école d'un autre PO, chaîne `eleve_precedent_id` conservée) : agent concerné du nouveau PO, agent de l'ancien PO | Nouveau : lit tout l'historique ; ancien : rien |
| 1.35 | Élève sorti de toutes les écoles coopérantes (aucune fiche dans l'année active) | Lisible par l'admin seul ; purgé au 30/09 |
| 1.36 | Agent ou référent rattaché à des écoles de plusieurs PO | Accès selon l'école actuelle de chaque élève, jamais la réunion des deux |
| 1.37 | Lecture du contenu du suivi par un admin (D17 décidée) | Une ligne de journal par consultation : qui, quand, élève ; jamais le contenu. Le journal n'est ni modifiable ni supprimable par un admin via l'application |
| 1.38 | Ajout de la notion de PO (`ar_pos`, `ar_ecoles.po_id`) | Aucune politique, fonction ni requête de suivi ne référence `po_id` (grep) ; aucun droit modifié ; suite de tests complète verte ; aucune école sans PO |
| 1.39 | Les 3 comptes admin (dont la direction du Pôle) sont connus et nominatifs ; aucun compte partagé ; liste relue à chaque porte | Liste consignée dans la feuille de validation |
| 1.32 | Performance de `ar_suivi_peut_lire_eleve` sur la chaîne (10 ans, 300 entrées) | Temps de lecture mesuré et acceptable ; chiffre consigné |
| 1.45 | **Catalogue d'étiquettes** : écriture (insert, update, delete) par anon, direction, enseignant, agent, référent ; lecture par direction et par un compte sans accès au suivi | Écriture : refus pour tous sauf admin ; lecture : 0 ligne pour direction et sans accès |
| 1.46 | Entrée avec étiquettes : code hors catalogue (0, 6, `null`), doublon (`{1,1}`), plus de 5 valeurs | Refus (déclencheur) |
| 1.47 | Étiquette **archivée** : posée sur une nouvelle entrée ; déjà portée par une entrée existante | Refus à la saisie ; l'entrée existante la garde, reste lisible et affichée |
| 1.48 | Supprimer une étiquette portée par une entrée ; modifier libellé, couleur ou sens par un non-admin ; modification par un admin | Suppression refusée (`RESTRICT`) ; non-admin refusé ; admin : une ligne de journal |
| 1.49 | Poser ou modifier les étiquettes d'une entrée d'une classe non accessible ; saisie pour N élèves ; modification groupée | Refus (même règle que l'écriture) ; les mêmes étiquettes sur chacune des N entrées ; modification groupée cohérente |
| 1.50 | Filtre par étiquettes sur fixtures (entrée sans étiquette, entrée avec étiquette archivée) : au moins une de, toutes, sans | Résultats exacts, écrits à l'avance ; temps mesuré avec l'index GIN, chiffre consigné |
| 1.51 | Aucune fonction, vue ni statistique n'agrège ou ne déduit un indicateur par élève à partir des étiquettes ; les statistiques par PO ne les utilisent pas | Revue de code + `grep` sur les migrations : aucune occurrence |
| 1.52 | **Historique de classe** : classe C1 avec l'élève E (actuellement en C1, entrées saisies en C0) et l'élève F parti en C2 (entrées saisies en C1) ; agent coché sur C1 lit l'aperçu et la page complète | E : visible, y compris saisi en C0 ; F : invisible, même saisi en C1 ; aucune entrée d'une classe non cochée |

## 2. API et chemins service role

Le service role contourne la RLS : chaque chemin qui l'emploie est une porte dérobée potentielle.

| # | Contrôle | Attendu |
|---|---|---|
| 2.1 | `grep -rn "ar_suivi" api/` | Uniquement les fonctions prévues (import, purge, sorties). Aucune dans `ficheData.js`, `profil-classe.js`, `liens*.js`, `fiche-token.js` |
| 2.2 | Test de non-régression : fiche classe, fiche élève, lien enseignant, sommaire, profil de classe, snapshots **ne contiennent aucune donnée de suivi**, même pour une classe qui en a (motif distinctif dans les fixtures) | Motif absent de toutes les réponses |
| 2.3 | Chaque endpoint suivi : sans jeton, jeton invalide, jeton d'un rôle sans droit, jeton valide d'une autre école | 401 / 403 / 403 / 403, jamais 200 |
| 2.4 | L'autorisation est recalculée **dans la fonction serveur** depuis la base, jamais depuis le corps de la requête ni le jeton | Revue de code + test avec corps falsifié (`ecole_id`, `role`) |
| 2.5 | Pas de `console.log` de corps de requête, de texte d'intervention, de noms ; messages d'erreur sans données | `grep -rn "console\." api/ src/` revu ligne à ligne |
| 2.6 | Limites : taille de corps, nombre de lignes d'import, fréquence des exports (limitation de débit) | Dépassement → 413 / 429 |
| 2.7 | Variables d'environnement : aucune clé dans `src/`, `dist/`, ni dans le dépôt | `grep -rn "SERVICE_ROLE\|ANTHROPIC_API_KEY\|eyJ" dist src` vide |
| 2.8 | Tâche de purge : exige un secret de planification ; sans lui, refus | 401 |
| 2.9 | Aucune dépendance ajoutée sans revue ; `npm audit` | Pas de vulnérabilité haute non traitée |

## 3. Interface et fuites côté navigateur

| # | Contrôle | Attendu |
|---|---|---|
| 3.1 | Direction et enseignant : lien « Suivi » absent ; **adresse tapée à la main** (`/suivi`, `/suivi/classe/…`, `/suivi/eleve/…`) | Redirection ou refus, aucune donnée chargée (vérifier le réseau, pas seulement l'écran) |
| 3.2 | Agent non coché : adresse d'une classe non cochée | Refus, 0 ligne reçue |
| 3.3 | Déconnexion, puis connexion d'un autre compte dans le même onglet | Cache de requêtes vidé : aucune donnée du compte précédent |
| 3.4 | Interrupteur coupé pendant qu'une session est ouverte | Écran dégradé proprement, données non rechargées |
| 3.5 | Rendu des textes libres : `<script>`, `<img onerror>`, `javascript:`, balises HTML, très longs textes | Texte affiché brut ; aucun `dangerouslySetInnerHTML` ni `innerHTML` (grep) |
| 3.6 | Les données de suivi ne sont jamais placées dans l'adresse, `localStorage`, `sessionStorage`, ni dans un titre d'onglet | Revue de code + inspection du stockage |
| 3.7 | Champs : label, placeholder concret, aide sous le champ (règle PLAI) ; 16 px minimum ; contraste ; navigation clavier ; lecteur d'écran sur les compteurs et avertissements | Liste de contrôle d'accessibilité complétée |
| 3.8 | Rappels affichés : « Confidentiel », « Pseudonymisé, pas anonyme », presse-papiers et PDF téléchargé à supprimer | Présents |
| 3.9 | Historique en nouvel onglet : lien `target="_blank"` avec `rel="noopener noreferrer"` ; adresse `/suivi/classe/:classeId` | L'adresse ne contient que l'identifiant de la classe ; le premier onglet garde le formulaire intact ; direction et agent non coché : refus, 0 ligne reçue |
| 3.10 | **Deux onglets** : déconnexion dans l'un ; connexion d'un autre compte dans l'un | L'autre onglet vide le cache et se verrouille ; le signal inter-onglets ne transporte aucune donnée de suivi ; aucune donnée du compte précédent |
| 3.11 | Aperçu des 5 dernières : volume chargé (onglet réseau) | 5 entrées au plus ; jamais tout l'historique pour n'en afficher que 5 |
| 3.12 | Historique : pagination, filtres et recherche dans les textes | La recherche et les filtres ne contournent ni la RLS ni la pagination ; taille de requête limitée ; texte de recherche absent de l'adresse |
| 3.13 | Étiquettes : lisibles sans la couleur (niveaux de gris, simulation de daltonisme, impression noir et blanc) ; contraste suffisant en mode clair et sombre ; clavier ; lecteur d'écran lit le nom | Forme + nom toujours présents ; liste de contrôle d'accessibilité complétée |

## 4. Sorties : document de réunion, export pseudonymisé, statistiques par PO

| # | Contrôle | Attendu |
|---|---|---|
| 4.1 | Document de l'élève X : aucun nom, aucune initiale, aucune note individuelle d'un autre élève ; pas le nombre d'élèves d'une intervention collective | Vérifié par test automatique sur fixtures avec noms distinctifs |
| 4.2 | Intervention où X est absent et non concerné | Contenu non affiché (ni texte commun, ni pistes) |
| 4.3 | Texte commun qui cite un autre élève non coché | Avertissement du contrôle des prénoms à la saisie **et** à l'aperçu du document |
| 4.4 | Export pseudonymisé : corpus piégé (casse, accents, `Éloïse`/`Eloise`, prénoms composés, prénom qui est aussi un mot courant, `Léo`/`Léon`, deux élèves de même prénom, dates écrites en toutes lettres, téléphones `+32` et `04xx`, courriels, noms de parents et d'enseignants saisis dans « mots à masquer ») | Taux de résidus mesuré et publié ; les cas connus non couverts sont listés dans l'aperçu |
| 4.19 | Pseudonymisation : élève désigné par une initiale seule (`Y a eu 0`, `Y reçoit`), phrases contenant le pronom « y » (`il y a`), initiale en début de phrase | Aucun remplacement silencieux ; l'initiale est proposée à valider ; résidu listé dans l'aperçu |
| 4.5 | « Copier » inactif avant « J'ai relu » ; aperçu surligné fidèle au texte copié | Vérifié |
| 4.6 | Document et export portent sur **tout l'historique** (autres classes et écoles) : aucun nom d'autre élève, aucune note d'autre élève, aucune mention d'un autre élève dans le texte copié (même contrôle de prénoms, élèves de toutes les classes de la chaîne) | Vérifié par test sur fixtures multi-classes |
| 4.7 | Journal des sorties : une ligne par sortie, **sans contenu** | Vérifié |
| 4.8 | Aucun appel réseau vers un service d'IA ou un tiers lors de la pseudonymisation | Onglet réseau vide pendant l'opération |
| 4.9 | Statistiques par PO : aucun nom, identifiant, texte libre, classe ni implantation dans le livrable | Vérifié sur fixtures et sur le fichier produit |
| 4.10 | Petits effectifs : cellule sous le seuil masquée ; masquage complémentaire ; le seuil est un **paramètre** (valeur de test provisoire, valeur réelle fixée à l'intégration du fondamental) ; fixtures avec un PO à une seule implantation et très peu d'élèves | Aucune valeur sous le seuil récupérable ; refus de produire un livrable PO tant que le seuil officiel n'est pas fixé |
| 4.11 | Cohérence : somme des cellules = total ; mêmes chiffres avant et après gel, et après purge | Vérifié |
| 4.12 | Attribution au PO de l'école de **saisie** ; élève qui change de PO, ou école qui change de PO : l'historique figé ne bouge pas | Vérifié |
| 4.13 | Accès : `ar_suivi_stats_periodes` lisible par l'admin seul ; aucun compte PO ; génération journalisée | Vérifié (matrice 1) |
| 4.14 | Dénominateurs issus de `ar_eleves`, pas du suivi ; PO sans élève ou sans intervention : pas de division par zéro | Vérifié |
| 4.15 | Absences et entrées `concerne = false` exclues des comptes d'interventions ; lignes sans horaire signalées dans la durée | Vérifié |
| 4.16 | Statistiques ventilées IPT / PAR ; effectifs PAR faibles | Masquage des petits effectifs appliqué aussi par statut |
| 4.17 | Génération en cumul depuis le 1er septembre à la date choisie ; deux générations à des dates différentes | Chaque génération enregistrée avec sa date ; les chiffres d'une génération passée ne changent plus |
| 4.18 | Aucune ventilation autre que par statut dans le livrable (ni mois, type, motif, classe, implantation) | Vérifié sur le fichier produit |
| 4.20 | Étiquettes dans le document de réunion et l'export (selon la décision à prendre) | Conservées par leur **nom**, jamais en couleur seule, ou retirées ; le catalogue ne contient aucun texte sur un élève ; test de l'export pseudonymisé avec étiquettes |

## 5. Import Excel (admin seul)

| # | Contrôle | Attendu |
|---|---|---|
| 5.1 | Fichier hostile : zip bombe, `.xlsm` avec macros, `.xls`, `.csv` renommé, fichier vide, fichier de 50 Mo, 100 000 lignes, formules, liens externes | Refus ou lecture sûre ; limites de taille et de lignes ; formules non évaluées (valeur en cache) |
| 5.2 | En-têtes modifiés ou colonnes manquantes | Arrêt avec message, rien d'écrit |
| 5.3 | Dates : numéro de série, texte `JJ/MM/AAAA`, américain `MM/DD`, hors année en cours, futures | Conversion correcte ; hors année refusé |
| 5.4 | Texte commençant par `=`, `+`, `-`, `@`, balises HTML, très long | Stocké comme texte brut, affiché brut |
| 5.5 | **Idempotence** : importer deux fois le même fichier | Deuxième import = 0 intervention ajoutée |
| 5.6 | Annulation du lot | Seules les entrées du lot disparaissent ; les saisies manuelles restent |
| 5.7 | Simulation | Aucune écriture avant « Importer » (comparaison des comptes avant et après) |
| 5.8 | **Noms sans format imposé** : `Léa`, `Léa D.`, `LÉA DUPONT`, `Dupont Léa`, `L. Dupont`, `léa  dupont (IPT)`, `Léa et Tom`, `Lea`, faute de frappe, homonymes, initiales seules, cellule vide, valeur inconnue | Jamais d'affectation silencieuse ; ambigu ou approché = « à valider » ; inconnu = ignoré ; aucun élève créé |
| 5.11 | Valeurs de groupe (`tous mes élèves`, `tous`, `la classe`, `IPT`) | Uniquement les élèves IPT de la classe choisie, jamais PAR ni une autre classe ; un nom de PAR écrit explicitement reste rapproché normalement ; avertissement pour un élève arrivé après la date de la ligne |
| 5.12 | Une même valeur de nom présente sur 300 lignes | Une seule validation, appliquée aux 300 lignes ; décision modifiable avant import |
| 5.13 | Position de la cellule classe (B1, D1, absente), valeur à **deux classes groupées** (`P6V - P6EL`), nom de fichier trompeur, élèves des deux classes dans un même fichier, élève homonyme dans les deux classes | Classe et école jamais déduites seules ; avertissement ; choix de l'admin ; chaque entrée rattachée à la classe de l'élève rapproché ; homonymes = choix manuel |
| 5.14 | Accompagnants en prénoms entiers et en initiales ; deux comptes de même prénom ; prénom sans compte | Choix manuel en cas d'ambiguïté ; sans compte = texte conservé |
| 5.15 | Feuille 2 (listes) : libellés différents d'un fichier à l'autre, grille d'horaires, élèves listés | Listes proposées jamais imposées ; aucune création d'élève ni de compte depuis la feuille 2 |
| 5.16 | Deux lignes même date et même élève, cours différents | Deux entrées conservées (pas de dédoublonnage abusif) |
| 5.9 | Le fichier brut n'est stocké nulle part (ni base, ni journal, ni stockage de fichiers) | Vérifié |
| 5.10 | Import limité à l'école test pendant la démonstration | Refus pour toute autre école tant que le drapeau n'est pas levé |
| 5.17 | Fichier avec cellules colorées ou texte mis en forme | Couleurs ignorées ; entrées importées sans étiquette |

## 6. Conservation et purge (D1 révisée : par élève actif)

| # | Contrôle | Attendu |
|---|---|---|
| 6.1 | Purge en simulation (liste sans suppression) | Compte exact des entrées et des élèves concernés, liste nominative réservée à l'admin |
| 6.2 | Purge réelle sur fixtures : élève repris dans l'année active, élève sans fiche active, `termine`, `transfert` en attente | Seuls « sans fiche active » et `termine` sont purgés ; actif et transfert intacts |
| 6.3 | Après purge, les fiches `ar_eleves` et `ar_classes` sont inchangées | Seules des lignes `ar_suivi_*` disparaissent |
| 6.4 | Aucune archive créée par la purge ; archive 30 jours seulement pour les suppressions manuelles | Vérifié |
| 6.5 | Rappels du 1er et du 15 septembre aux admins et référents | Envoyés, **sans nom ni donnée d'élève**, comptes seulement |
| 6.6 | Journal de purge : comptes seuls, jamais de contenu | Vérifié |
| 6.7 | Échec à mi-parcours | Transaction : tout ou rien |
| 6.8 | Sauvegardes du fournisseur : durée de rétention relevée et consignée au registre des traitements | Décision du Pôle, consignée au registre des traitements |
| 6.9 | Élève actif dont la chaîne est rompue au 30/09 | **Non purgé automatiquement** : signalé dans la liste de revue plutôt que supprimé par erreur |
| 6.10 | Élève réintégré après purge | Aucun historique restauré, aucune erreur |
| 6.12 | Élève passé d'un PO à un autre et resté dans une école coopérante | Rien n'est purgé ; son historique reste lisible par le nouvel agent concerné |
| 6.13 | Purge de l'année close sans aucune génération de statistiques de cette année ; avec génération ancienne et entrées postérieures | Refusée sans génération ; avertissement si des entrées sont postérieures à la dernière génération ; chiffres figés identiques avant et après purge |
| 6.11 | Purge lancée hors du 30/09 ou sans secret de planification | Refus |

## 7. Avant tout déploiement

- `npx vite build` sans erreur (règle absolue : chaque push redéploie Vercel).
- `npm test` vert (`vitest run`).
- `grep -rn "console\.\(log\|debug\|info\)" src api` : aucune ligne qui logue des données.
- `grep -rn "dangerouslySetInnerHTML\|innerHTML" src` : aucune ligne sur le suivi.
- `grep -rn "SERVICE_ROLE\|eyJ" dist` : vide.
- Branche `main` (pas `master`). Aucune migration appliquée à la base partagée sans accord explicite de JF ; ordre : migration, vérifications SQL, puis déploiement du front.
- Revue indépendante : `/code-review high` sur le diff, puis `/security-review`, suivies de la correction des constats avant la porte suivante.
- Activation : interrupteur coupé par défaut ; **École test uniquement** tant que la feuille n'est pas signée ; une école réelle à la fois, avec relevé du nombre de lignes avant et après.

## 8. Essais d'attaque manuels (jeton réel de chaque rôle)

Depuis la console du navigateur ou un client HTTP, avec le jeton d'un compte de chaque rôle sur l'école test, tenter directement via supabase-js et via `/api/*` : lire une classe non autorisée, écrire dans une classe non autorisée, usurper `cree_par`, forcer un `ecole_id` d'une autre école, rejouer un identifiant d'une autre classe, appeler les fonctions `ar_suivi_*`, tenter l'import et l'activation sans être admin. Résultat attendu : aucune réussite. Chaque réussite est un constat bloquant.

## 9. Feuille de validation

| Porte | Date | Exécuté par | Résultat | Preuve (fichier ou capture) |
|---|---|---|---|---|
| A. Base de données (parties 1 et 6.3 à 6.4) | | | | |
| B. Interface (partie 3) | | | | |
| C. Sorties (partie 4) | | | | |
| D. Import (partie 5) | | | | |
| E. Purge (partie 6) | | | | |
| Final. Parties 1 à 8 et scénarios de démonstration | | | | |
| AIPD validée par le Pôle | | | | |
| Validation de la direction du Pôle (3e admin) pour l'activation sur une école réelle, et accord de JF | | | | |

## 10. Limites de cet audit

Il contrôle ce qui est écrit ici. Il ne couvre pas : une compromission du compte d'un utilisateur autorisé, une capture d'écran ou une copie faite par un utilisateur autorisé, la sécurité du poste de l'utilisateur, ni les sauvegardes du fournisseur au-delà de leur durée déclarée. La conservation pluriannuelle augmente l'impact d'une fuite : la décision D14 (portée de l'historique) et l'avis du DPO conditionnent l'activation hors école test.
