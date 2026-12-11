# AménagActif — Suivi des interventions : spec de conception

Date : 2026-12-09, mis à jour le 2026-12-11 (aperçu des 5 dernières, historique de classe, étiquettes : D21 à D23, sections 7.3 et 7.4). Statut : **brouillon à valider**. Rien n'est construit, aucune migration appliquée.
Sources : `src/idees/suivi-interventions/proposition.html` (1er décembre 2026), `maquette.html`, fiche Excel réelle de l'école test (lue le 2026-12-09), code existant (RLS, API, droits).

## 1. Objet

Remplacer la fiche Excel « Fiche suivi élèves par classe - nom école + classe » par une saisie dans AménagActif : une intervention saisie une fois pour 1 à N élèves, vue par élève, document de réunion, export pseudonymisé. Activation école par école. Aucun accès pour direction et enseignants.

## 2. Décisions de JF (2026-12-09)

**D1 (révisée). Conservation par élève actif.** Il n'y a pas d'information de classe : toute intervention concerne des élèves (« tous les élèves » = les élèves en IPT de la classe). Le changement de classe rend la classe caduque ; l'élève, lui, change d'environnement (autre classe, autre école, ou sortie du PO). Règle : l'application conserve le suivi d'un élève **tant qu'il est actif dans l'application (écoles coopérantes, tous PO confondus)** et le supprime au 30 septembre dès qu'il ne l'est plus. Un accompagnant habilité retrouve ainsi ce qui a fonctionné ou non, d'une année et d'une école à l'autre.

Conséquences de conception :
- **L'unité de conservation est l'élève**, plus la classe ni l'année. L'export annuel nominatif devient inutile : l'ancienne D11 est close.
- **« Actif »** = l'élève a une fiche dans l'année active (reprise d'année faite). Le lien d'une année à l'autre existe déjà : `ar_eleves.eleve_precedent_id`, avec un successeur unique garanti (`ar_eleves_precedent_uniq`). Au 30 septembre, un élève sans fiche dans l'année active est purgé ; `devenir = 'termine'` aussi. `devenir = 'transfert'` (en attente de réaffectation par l'admin) n'est **jamais purgé automatiquement** : il figure dans une liste de revue de l'admin.
- **Le droit de lecture suit l'élève** là où il est maintenant (sa fiche la plus récente), pas la classe où l'entrée a été saisie. Remplace D10 et la clause de la proposition.
- **PO (D16, corrigée par JF le 2026-12-09).** Le suivi d'un élève le suit dès qu'il reste dans l'une des écoles coopérantes, **quel que soit le PO** (même fonctionnement que SharePoint) : le PO n'est **pas** une frontière d'accès. Une ligne `ar_ecoles` est une **implantation** (numéro FASE dans `implantation`) ; un PO regroupe une ou plusieurs implantations. **Usage du PO (JF, 2026-12-09) : statistiques anonymisées des interventions, livrées à chaque PO** (chaque PO a signé une convention avec le Pôle ; le Pôle veille à une répartition proportionnelle de ses actions). Rien d'autre à ce stade : section 7.1.
- **Import** : v1 limité à l'année en cours. Avec une conservation pluriannuelle, importer les années précédentes aurait du sens, mais les classes de ces années n'existent pas dans l'application ; à reconsidérer plus tard.
- **Risque nouveau.** Des données sensibles s'accumulent sur plusieurs années et deviennent lisibles par plus de comptes : l'impact d'une fuite augmente. Le protocole d'audit est durci en conséquence. **Information des familles** (JF, 2026-12-09) : déjà induite par les processus existants : pour l'IPT, signature des parents et réunion d'intégration ; pour le PAR, information et autorisation parentale quand le Pôle est impliqué, PAR signé par les parents. Les suivis d'intervention alimentent les réunions avec les parents, tuteurs et élèves majeurs. **Analyse d'impact (AIPD) : à inclure** avant toute activation hors école test. Sauvegardes du fournisseur et durée : à consigner au registre. Je n'affirme rien sur la légalité ; le Pôle décide.

**D12. Plus d'information de classe.** Tout est information d'élève. « Tous mes élèves » dans l'Excel = les élèves en IPT de la classe. Dans l'application, l'agent peut en plus mentionner des élèves en PAR de la classe, si nécessaire. Conséquence directe sur le stockage : voir D15 (une entrée par élève).

**D13. Purge : OK à ce stade**, adaptée à D1 révisée : automatique au 30 septembre, rappels les 1er et 15 septembre (comptes seulement, jamais de contenu), liste de revue admin avant exécution, transferts en attente exclus, journal de comptes, aucune archive pour la purge. L'ancienne condition « pas de purge sans export annuel » disparaît avec l'export. **Nouvelle condition : pas de purge de l'année close tant que ses statistiques par PO ne sont pas figées** (section 7.1).

## 3. Ce que l'Excel réel change à la proposition

Fichier lu : 2 feuilles. `compte-rendu accompagnement` (tableau Excel `SuiviEleve`, A2:K362, 360 lignes de capacité) et `données pour menu déroulant` (listes). Il contient **4 lignes « essai »**, pas un historique réel : le comportement sur données réelles n'est pas validé.

| Constat | Conséquence pour l'import |
|---|---|
| 11 colonnes, confirmées : Date, Élève, Type d'intervention, Avec l'élève (Cours), Pour l'élève, Présence élève, Début, Fin, Accompagnant, Intervention (J), Pistes/observation (K) | Cohérent avec la proposition. |
| Les en-têtes contiennent des sauts de ligne (`Date\nJJ/MM/YYYY`) et des textes longs | Reconnaître les colonnes par préfixe normalisé (minuscules, sans accent, espaces réduits), jamais par égalité exacte. |
| La date est un numéro de série Excel (46294 = 29/09/2026) | Convertir (système 1900, vérifier le drapeau `date1904`). Accepter aussi du texte `JJ/MM/AAAA`. |
| Le nom de classe se trouve à droite de « Classe : » en ligne 1, à une **position variable** (B1, vide, dans le modèle de l'école test ; D1 dans le fichier de primaire). Valeur du type `P6V - P6EL` : **deux classes groupées** (JF, 2026-12-09). L'école n'est que dans le nom de fichier | Lire la première cellule non vide à droite de « Classe : ». L'admin choisit l'école et **une ou plusieurs classes** (même école, même année ; une fiche groupée existante peut servir de raccourci). Les élèves sont rapprochés sur l'union de ces classes ; chaque entrée garde la classe de la fiche de l'élève. Ne jamais déduire l'école du nom de fichier. |
| Ligne 6 : type et cours remplis, mais ni date ni élève | Statut « à corriger » ; les lignes entièrement vides (jusqu'à 360) sont ignorées sans bruit. |
| Colonne Élève : valeur de groupe (`tous mes élèves` dans un fichier, `Tous les élèves` dans l'autre) ou nom **sans format imposé** (JF). Forme observée : `Prénom Initiale` sans point (ex. `Youssef A`), qui correspond à `prenom` + `initiale_nom` de l'application | Rapprochement tolérant décrit en 3.1 ; valeurs de groupe reconnues sans tenir compte de la casse (`tous mes élèves`, `tous les élèves`, `tous`, `la classe`, `IPT`). Jamais d'affectation silencieuse. |
| Cours : `Remédiation`, `Français`, `Maths` | Liste de cours de l'école, copiée par classe, « Autre, à préciser » toujours proposé. |
| Pour l'élève (motifs) : Table ronde, Conseil de classe, Réunion Intégration, Prise de contact intervenants extérieurs, Contact CPMS, Prise de contact avec parents, Prise de contact stages, Echange collègue du pole, Autres | Liste de motifs de départ. Faute d'orthographe d'origine (« Echange », « pole ») : correspondance normalisée, libellés corrigés à la création de la liste. |
| Présence : Oui, Non, Activités extérieures | Trois valeurs. La validation Excel `Oui,Non` ne couvre que C363 et au-delà : colonne réelle non contrôlée, attendre des valeurs hors liste. |
| Accompagnant : **initiales** (`JP`, `JF, JP`) dans le modèle de l'école test ; **prénoms entiers** dans le fichier de primaire | Découper sur virgule, point-virgule, « et », barre oblique. Rapprocher initiales **et** prénoms avec les comptes (`ar_profils_acces`) ; deux comptes de même prénom ou mêmes initiales : choix manuel. Sans compte : conservé en texte (« accompagnant historique »). |
| Début / Fin : fractions de jour (`0.34375` = 08:15). Les horaires suivent la **grille de périodes de l'école** (8h15-9h05, 9h05-9h55…, saisie dans la feuille 2) ; modèle de départ : `hh:mm` | Accepter fraction, heure, texte `hh:mm` ; vide autorisé. La grille de la feuille 2 peut préremplir les horaires proposés à la saisie. |
| Deux colonnes de texte : J change de sens selon le type (qui/quoi/synthèse pour « Pour l'élève » ; quoi/outil/efficacité pour « Avec l'élève ») ; K mêle contexte de classe et attitude de l'élève | Avec le stockage par élève (D15), **une ligne Excel = une entrée** : plus de règle de fusion à deviner. J devient le texte, K les pistes. Lignes `tous mes élèves` : une entrée par élève IPT de la classe. |
| Un fichier par classe et par agent | Un même événement peut figurer dans deux fichiers : dédoublonnage par date + élève + type + cours/motif + empreinte du texte. |
| **La feuille 2 est une configuration propre à chaque école** : cours, motifs, accompagnants, grille d'horaires, élèves de la classe. Son contenu diffère d'un fichier à l'autre et le modèle évolue (`Tous mes élèves` / `Tous les élèves`, `Prise de contact…` / `Prise contact…`, cours supplémentaires) | Peut **proposer** les listes de cours, motifs et horaires de l'école (validation admin), jamais les imposer. Les libellés sont comparés normalisés. |
| Lignes non triées par date ; deux entrées le même jour pour le même élève (cours différents, horaires différents) | Le dédoublonnage ne se fait **jamais** sur date + élève seuls : la clé comprend type, cours ou motif, horaires et empreinte du texte. |
| Texte libre écrit à la **première personne** par l'agent, avec l'élève désigné par **son initiale** seule (`Y a eu 0…`, `Y reçoit…`) ; abréviations internes (`UQ`, `EES`) | Cas difficile pour la pseudonymisation : une initiale isolée se confond avec le pronom « y » (voir 7). Les abréviations sont conservées telles quelles. |
| Le fichier de primaire montre que le **même modèle sert au fondamental** (`P6`) | Cohérent avec l'ouverture du fondamental ; le périmètre v1 reste le secondaire (JF), mais l'import ne doit pas bloquer sur un niveau primaire. |
| Métadonnées du classeur (chemin local, auteur, commentaires fils) | Ne rien lire hors des cellules. Ne jamais stocker le fichier : lecture en mémoire, conservation du résultat, de l'empreinte (SHA-256) et du lot. |

### 3.1 Rapprochement des noms (format libre)

Les noms ne suivent aucun format obligatoire : `Léa`, `Léa D.`, `LÉA DUPONT`, `Dupont Léa`, `L. Dupont`, `léa dupont (IPT)`, `Léa et Tom`, fautes de frappe. L'import ne crée **jamais** d'élève et n'affecte **jamais** une ligne sans validation.

1. **Normalisation** : minuscules, sans accents, ponctuation et tirets → espace, espaces réduits, parenthèses retirées.
2. **Valeurs distinctes** : l'écran liste chaque valeur distincte de la colonne Élève une seule fois (par exemple 12 valeurs pour 300 lignes). L'admin valide une correspondance par valeur, appliquée à toutes ses lignes.
3. **Valeurs de groupe** reconnues : `tous mes élèves`, `tous`, `la classe`, `IPT` → élèves en IPT de la classe choisie (D2).
4. **Cellule à plusieurs noms** : découpée sur `,` `;` `/` `&` et « et » ; chaque morceau est rapproché.
5. **Pistes, par ordre** : prénom + nom de famille (dans les deux ordres, `ar_eleves.nom_famille`) ; prénom + initiale (`ar_eleves.initiale_nom`) ; prénom seul s'il est unique dans la classe ; initiales seules ; une faute de frappe (distance 1) est proposée, jamais appliquée seule.
6. **Statuts** : « sûre » (égalité normalisée unique), « à valider » (approchée ou ambiguë), « inconnue » (ligne ignorée ou à corriger). Homonymes : choix obligatoire.
7. **Mémoire** : les correspondances ne sont pas conservées ; chaque import recommence (aucune table de plus, aucune donnée de plus).
8. **Élève arrivé après la date de la ligne** (`ar_eleves.created_at` postérieure) : avertissement, décochage possible pour les lignes `tous mes élèves`.

## 4. Modèle de données (esquisse, révisée)

Préfixe `ar_suivi_` (aucun conflit trouvé dans le workspace). Chaque migration : `enable row level security`, politiques, `GRANT` explicites (CLAUDE.md), aucune vue, aucune publication realtime.

**D15. Stockage par élève.** Une saisie « pour N élèves » crée **N entrées**, une par élève, reliées par un `groupe_id`. Le texte commun est copié dans chaque entrée. Raison : la suppression d'un élève qui quitte le PO est propre (rien ne reste dans le dossier des autres), la RLS est par élève, l'import est 1 ligne = 1 entrée. Contrepartie : « modifier pour tous les élèves de la saisie » met à jour les entrées du groupe ; la note individuelle ne se modifie que sur sa ligne. La saisie reste unique pour l'utilisateur.

| Table | Rôle |
|---|---|
| `ar_suivi_ecoles` | Interrupteur : `ecole_id` pk, `actif` défaut false, `active_par`, `active_le` |
| `ar_suivi_listes` | Cours et motifs d'une école (`genre`, `libelle`, `ordre`, `actif`), modifiables par l'admin seul |
| `ar_suivi_cours_classe` | Liste de cours propre à la classe, copiée de l'école à la création |
| `ar_suivi_accompagnants` | Cases « accompagnants de la classe » : (`classe_id`, `user_id`), posées par admin et référent |
| `ar_suivi_entrees` | Une entrée = un élève × une intervention : `groupe_id`, `ecole_id` de saisie (FK `RESTRICT`, rempli par déclencheur depuis la classe), `statut_eleve` (IPT ou PAR, **copié de la fiche à la saisie** : un changement de statut ultérieur ne réécrit pas l'historique), `eleve_id` (FK **RESTRICT**), `classe_id` de saisie (contexte, FK `on delete set null`), date, type (`avec_eleve` / `pour_eleve`), cours, motif, début, fin, `presence`, `concerne`, `texte` (commun, copié), `pistes`, `note` (individuelle), `etiquettes` (`smallint[]`, facultatif, copiées comme le texte commun : D21), `lot_import_id`, créateur, dernier modificateur |
| `ar_suivi_entree_accomp` | Accompagnants d'une entrée : `user_id` nullable, `initiales` |
| `ar_suivi_etiquettes` | Catalogue **unique** des étiquettes (D21) : code 1 à 5, libellé, couleur, forme, description, `archivee`. Lecture : comptes ayant accès au suivi ; écriture : admins du Pôle seuls ; jamais supprimée si une entrée la porte (`RESTRICT`), archivée ; modifications au journal |
| `ar_suivi_lots_import` | Lot : école, classe, année, empreinte du fichier, compteurs, `annule_le` |
| `ar_suivi_journal` | Écritures : qui, quand, action, élève. Jamais le contenu. Ajout seul |
| `ar_suivi_journal_sorties` | Documents et exports : qui, quand, périmètre. Jamais le contenu |
| `ar_suivi_stats_periodes` | Statistiques **agrégées et figées** à chaque génération : PO, année scolaire, **date de génération**, statut (IPT/PAR), compteurs (interventions-élèves, durée). Aucune donnée individuelle. Écrite par la fonction de génération (qui sert de gel) ; lisible par l'admin seul |

Une absence d'un élève non concerné est une entrée sans texte (`concerne = false`, `presence` ≠ `oui`). Un élève présent et non concerné n'a pas d'entrée.

Contraintes en base : longueurs de textes, cours obligatoire pour « avec l'élève », absent ou en activité extérieure non concerné pour « avec l'élève » (déclencheur), `classe_id` = classe de la fiche `eleve_id` au moment de la saisie (déclencheur), `eleve_id` et `classe_id` immuables après création, date future refusée sauf réunion planifiée, `etiquettes` : codes présents au catalogue et non archivés à l'écriture, sans doublon, 5 au plus (déclencheur).

### Fonctions d'accès (nouvelles, distinctes des existantes)

`ar_can_read_ecole` et `ar_can_edit_ecole` donnent accès à la **direction** : elles ne servent **jamais** ici. Fonctions `security definer`, `set search_path = public`, droit d'exécution retiré à `public` et `anon` :

- `ar_suivi_ecole_active(ecole)` : l'interrupteur est actif.
- `ar_suivi_eleve_courant(eleve)` : suit `eleve_precedent_id` en sens inverse (successeur unique) jusqu'à la fiche la plus récente. Chaîne courte (un maillon par année) ; **performance à mesurer** (la politique s'évalue par ligne).
- `ar_suivi_peut_lire_eleve(eleve)` : admin ; ou, pour la **fiche courante** de l'élève, école active ET [référent PLAI rattaché à son école, via `ar_profils_acces` ET `ar_profils_acces_ecoles` comme `ar_can_edit_ecole`] OU [agent PLAI coché sur sa classe courante dans `ar_suivi_accompagnants`]. Direction : toujours faux. Un élève sans fiche dans l'année active n'est lisible que par l'admin.
- **Pas de frontière de PO** (JF, 2026-12-09). Les fonctions d'accès ne regardent que l'école actuelle de l'élève, sans condition sur son PO. Le PO d'une école, s'il est ajouté plus tard, ne change pas les droits de lecture.
- `ar_suivi_peut_ecrire_classe(classe)` : mêmes conditions sur la classe de saisie (écriture = classes accessibles de l'année active).
- `ar_suivi_peut_cocher(classe)` : admin ou référent PLAI de l'école.

Alternative écartée : colonne ou table « dossier » stable copiée à la reprise. Elle exigerait de modifier `ar_reprendre_eleve`, déjà redéfinie par une migration ultérieure (`20261012`) : fragile.

## 5. Matrice des droits (cible)

| Action | Admin | Référent PLAI | Agent | Direction | Enseignant (lien) |
|---|---|---|---|---|---|
| Voir l'onglet Suivi | oui | oui | si coché sur une classe | non | non |
| Lire le suivi d'un élève (**tout son historique**, y compris saisi dans une autre classe ou école) | tous | élèves dont la classe actuelle est dans ses écoles | élèves de ses classes cochées | non | non |
| Saisir, modifier, supprimer une entrée | toutes écoles | classes de ses écoles | classes cochées | non | non |
| Cocher les accompagnants | oui | oui | non | non | non |
| Document de réunion, export pseudonymisé | oui | oui | élèves de ses classes cochées | non | non |
| Poser ou modifier les étiquettes d'une entrée | toutes écoles | classes de ses écoles | classes cochées | non | non |
| Lire l'aperçu des 5 dernières et l'historique de classe | oui | classes de ses écoles | classes cochées | non | non |
| Gérer le catalogue d'étiquettes | oui | non | non | non | non |
| Importer l'Excel, activer l'école, listes cours/motifs, annuler un lot, liste de revue des transferts | oui | non | non | non | non |

Un compte révoqué (`ar_profils_acces` supprimé) perd l'accès immédiatement : les fonctions relisent `ar_profils_acces` à chaque appel, jamais le jeton. Portée de l'historique inter-écoles : D14.

## 6. Points d'attention propres au code existant

1. **Cascades.** Aujourd'hui supprimer une classe ou un élève supprime en cascade tout ce qui en dépend, avec les droits propriétaires, donc **sans RLS**. Une direction (qui peut supprimer une classe) effacerait des interventions qu'elle ne peut pas lire. → FK en `RESTRICT` : la suppression d'une classe ou d'un élève qui a des interventions est refusée avec un message clair ; seule la purge du 30 septembre (fonction dédiée) ou l'admin après export les supprime. Changement de comportement à annoncer.
2. **Archive des suppressions** (`ar_archiver_classe`, 30 jours) : le suivi n'y est pas inclus. La purge du 30 septembre n'archive pas (sinon la règle D1 serait contournée de 30 jours).
3. **Profil de classe, liens enseignants, snapshots, `/api/*`** utilisent le service role : aucune requête de ces chemins ne doit toucher `ar_suivi_*`. Verrouillé par un test de non-régression (voir audit).
4. **Sauvegardes Supabase** : les données supprimées au 30 septembre subsistent dans les sauvegardes du fournisseur. À consigner au registre RGPD avec le DPO.
5. **Réutilisation de l'existant** : interrupteur d'école et lecture des rôles sur le modèle de `ar_activations` et des fonctions `ar_*` ; rôle et onglets : `src/domain/droits.js` (source unique, avec `preuve` par capacité), `src/pages/administration/onglets.js`.
6. **Chaîne d'une année à l'autre (vérifiée dans le code le 2026-12-09).** Le suivi dépend de `eleve_precedent_id`. **Vérifié** : la file des transferts (`FileTransferts.jsx`, `useReprise.js` → `ar_reprendre_eleve`, version de `20261012`) crée la nouvelle fiche avec `eleve_precedent_id = source`, vers n'importe quelle classe d'une autre implantation ; la chaîne est donc conservée, y compris entre PO. Elle ne se rompt que si un élève est **recréé à la main** (aucun lien) : contrôle d'audit et message dans la liste de revue admin (élève actif sans prédécesseur alors qu'une fiche homonyme existe l'année précédente).
7. **Changement de classe en cours d'année** (`ar_changer_classe_eleve`, `20261003b`) : vérifié, la fiche reste **la même ligne** (`update classe_id`), dans la même année, et **peut changer d'implantation** (droits requis sur les deux écoles). L'accès suit la classe courante. Les entrées déjà saisies gardent leur classe et leur école de saisie, sans effet sur le droit de lecture. Pour que ces entrées survivent à la suppression d'une ancienne classe devenue vide, chaque entrée porte l'**`ecole_id` de saisie** ; `classe_id` d'entrée est un simple contexte (`on delete set null`) ; seule la FK `eleve_id` est en `RESTRICT`.
8. **Suppression d'une classe contenant des élèves suivis** : refusée (`RESTRICT`). La purge du 30 septembre ne supprime que des entrées, jamais des fiches `ar_eleves`.
9. **Transfert entre PO** (courant) : le suivi suit l'élève tant qu'il reste dans une école coopérante ; la chaîne `eleve_precedent_id` doit donc être conservée aussi entre PO. À vérifier dans l'écran de reprise et, pour le fondamental, que cette version partage la table `ar_eleves` : sinon l'historique ne franchit pas fondamental vers secondaire.

## 7. Pseudonymisation : règles

Libellé affiché : **« pseudonymisé, pas anonyme »**. L'application n'appelle aucune IA : l'agent copie le texte lui-même.

Règles de la maquette (lues, **non exécutées**) : prénoms d'élèves → « Élève N » stable ; dates → mois ; dates `JJ/MM/AAAA` dans le texte → `[date]` ; téléphones et courriels → `[téléphone]` / `[courriel]` ; nom d'école et de classe → `[école]` / `[classe]` ; initiales d'accompagnants → « Accompagnant » ; contenu d'une intervention où l'élève n'est ni présent ni concerné → non affiché.

Lacunes relevées dans le code de la maquette, à corriger dans la version réelle :
- Correspondance sensible à la casse et aux accents (`LÉA`, `léa`, `Lea` ne sont pas remplacés).
- Prénoms composés ou à tiret, noms de famille complets, surnoms, parents, fratrie, enseignants, intervenants extérieurs : non couverts.
- Dates sous forme `12 octobre`, `lundi 5/10`, `12-10-2026` : non couvertes.
- Téléphones au format `+32 4…` : couverture incertaine.
- Deux élèves de même prénom : désambiguïsation par initiale seulement si elle est écrite.
- Informations rares (maladie, événement familial) : indétectables par règle.
- **Élève désigné par son initiale seule** (`Y a eu 0`, `Y reçoit`), observé dans un fichier réel : l'initiale se confond avec le pronom « y » (`il y a`). Règle proposée : ne remplacer une initiale isolée que si elle est en majuscule, hors début de locution connue, **et** proposée à l'écran pour validation ; jamais en automatique silencieux. Résidu assumé et affiché dans l'aperçu.

Réponse prévue : correspondance insensible à casse et accents, tri du plus long au plus court, liste complémentaire « mots à masquer » (enseignants, parents, intervenants) saisie à l'aperçu, mise en évidence de chaque remplacement, relecture obligatoire (case « J'ai relu » avant « Copier »), jeu de tests avec corpus piégé (voir audit). Calcul dans le navigateur : les noms ne quittent pas l'appareil. Version réelle sans `innerHTML` : surbrillance construite avec des nœuds React.

### 7.1 Statistiques anonymisées par PO

**Besoin (JF, 2026-12-09).** Chaque PO a signé une convention avec le Pôle ; le Pôle livre des statistiques anonymisées de ses interventions et veille à ce que ses actions soient proportionnellement réparties entre les PO.

Règles de conception :
- **Agrégats seulement** : aucun nom, identifiant, texte libre, classe ni implantation dans le livrable. Niveau : PO × année scolaire × **cumul à la date de génération** × statut (IPT / PAR). Pas de ventilation par mois, type ni motif (D18).
- **Attribution** au PO de l'école de **saisie** de l'entrée (via `ecole_id` de l'entrée puis `ar_ecoles.po_id`), pas au PO actuel de l'élève : un élève qui change de PO ne déplace pas les interventions passées d'un PO à l'autre.
- **Les statistiques doivent survivre à la purge.** Les entrées d'un élève qui quitte les écoles coopérantes disparaissent au 30/09 ; sans précaution, les chiffres de l'année passée baisseraient. Chaque **génération** (en général fin juin) enregistre ses agrégats avec sa date dans `ar_suivi_stats_periodes` : c'est le **gel**. La purge de l'année close est refusée sans au moins une génération de cette année ; si des entrées sont datées après la dernière génération, un avertissement invite à régénérer avant la purge. L'année en cours se calcule à la demande.
- **Comptage** : indicateur principal = « interventions-élèves » (une entrée avec `concerne = true`), stable et comparable ; **durée** (début/fin) avec part de lignes sans horaire affichée. Les absences enregistrées (`concerne = false`) ne comptent pas. Élèves distincts et interventions distinctes (`groupe_id`) : non retenus.
- **Proportionnalité** : dénominateurs tirés de `ar_eleves` (élèves en IPT et PAR par PO, année active), **jamais** du suivi. Indicateurs **retenus** : interventions-élèves par élève, par statut ; part du PO dans le total des interventions comparée à sa part des élèves ; heures par élève.
- **Anonymisation par petits effectifs** : masquer toute cellule sous un seuil, avec masquage complémentaire pour que la différence avec un total ne la révèle pas. **Seuil non fixé** : décision du Pôle à l'intégration des écoles fondamentales. Le code prend le seuil en paramètre ; **aucun livrable n'est envoyé à un PO tant qu'il n'est pas fixé**. Un PO à une seule implantation ou à très peu d'élèves est le cas le plus exposé.
- **Accès** : tables de statistiques lisibles par l'admin seul ; les PO ne reçoivent qu'un livrable (document), sans compte. Chaque génération est journalisée.
- **Livrable** : représentation graphique, dans l'esprit du tableau de bord PLAI (`plai-dashboard`, page HTML hors ligne générée par `generate.py` depuis des Excel, avec une vue « Évolution des demandes par Pouvoir Organisateur » et un détail par type d'intervention). Deux voies, à trancher en phase 9 : (a) écran dans AménagActif avec graphiques, export en page autonome ; (b) fichier d'agrégats anonymisés qui alimente le tableau de bord existant. Dans les deux cas, seuls des agrégats sortent de l'application.
- **Limite à dire** : des agrégats ne garantissent pas l'anonymat à eux seuls ; la décision finale relève du Pôle (AIPD comprise).

### 7.2 Conséquences des réunions avec les familles

Les suivis nourrissent les réunions avec parents, tuteurs et élèves majeurs : les textes saisis peuvent être lus par la famille. À prévoir à l'écran de saisie : rappel « ce texte peut être lu par la famille » sous chaque champ de texte (inchangé ; **non répété** dans la page d'historique, décision JF 2026-12-11 : un texte n'est jamais communiqué à une famille sans l'aval du référent, risque jugé quasi nul ; règle de procédure, sans contrôle technique) ; le document de réunion d'un élève (jamais d'autre élève nommé) est le support naturel. Une demande d'accès d'une famille à tout ce qui concerne son enfant se traite avec ce même document sur tout l'historique ; la procédure relève du Pôle.

### 7.3 Aperçu des dernières interventions et historique de classe (D22)

**Besoin.** Dans l'Excel, l'agent voit d'un coup d'œil les derniers commentaires avant d'écrire les siens. Reproduire cet atout sans exposer plus que le droit de lecture.

- **Aperçu** : les **5 dernières interventions de la classe**, tous accompagnants confondus, à côté du formulaire de l'onglet Saisir (au-dessus sur écran étroit). Par ligne : date, type, cours ou motif, accompagnants, élèves, étiquettes, extrait de 2 lignes ; un clic déplie le texte, les pistes et les élèves. Pas de sélecteur d'élève ; **pas de bouton « reprendre ce texte »** (principe 80/20 : l'agent écrit avec ses mots).
- **Historique complet** : bouton « Voir tout l'historique de la classe », lien normal `target="_blank"` (avec `rel="noopener noreferrer"`) vers `/suivi/classe/:classeId` : le formulaire reste intact dans le premier onglet. Filtres : élève, type, accompagnant, période, étiquettes (au moins une de / toutes / sans), recherche dans les textes ; pagination.
- **Droits** : mêmes fonctions de lecture `ar_suivi_*` que le reste ; aucun droit nouveau. L'aperçu charge **5 entrées au plus** (pas tout l'historique pour n'en afficher que 5).
- **Portée de « la classe » (confirmée par JF, 2026-12-11).** Le droit suit l'élève (D1, D14) : l'aperçu et l'historique de classe affichent les entrées des **élèves actuellement dans la classe**, y compris saisies ailleurs ; jamais celles d'un élève parti, même saisies dans cette classe, ni d'une classe non cochée. Avec une saisie sur plusieurs classes (D20), chaque classe a son historique.
- **Deux onglets** : la déconnexion ou le changement de compte dans un onglet vide le cache et verrouille l'autre. Le signal inter-onglets ne transporte aucune donnée de suivi (audit 3.6). L'adresse ne contient que l'identifiant de la classe.

### 7.4 Étiquettes (D21)

**Besoin.** Une demande d'agent : colorer certains mots des commentaires et trier par couleur. **Retenu en v1 : étiquettes** posées sur l'intervention entière, comme les catégories de l'agenda auxquelles les agents sont habitués. **Mots colorés : différés** (hors v1).

- **Catalogue unique**, identique pour tous les agents et toutes les écoles, **sens fixé par le Pôle** : 5 étiquettes (libellé, couleur, forme, description). Modifiable par les admins du Pôle seuls ; archivage, jamais de suppression si utilisée ; modifications journalisées. **Palette et sens à définir** (la maquette en montre cinq fictives).
- **Facultatives** : `type` et `cours/motif` classent déjà chaque entrée ; une étiquette obligatoire ferait doublon.
- **Plusieurs par intervention**, copiées sur chaque entrée d'une saisie pour N élèves (D15), comme le texte commun.
- **Affichage** : forme + nom + couleur, **jamais la couleur seule** (daltonisme, impression noir et blanc, dyslexie) ; légende visible sous le champ.
- **Tri et filtre** : au moins une de (OU), toutes (ET), sans étiquette ; tri possible. Colonne `etiquettes` avec index GIN.
- **Aucun indicateur sur un élève** n'est déduit des étiquettes ; elles n'entrent pas dans les statistiques par PO (D18 : ventilation par statut seulement).
- **Sorties** (document de réunion, export pseudonymisé) : étiquettes conservées (par leur nom, pas en couleur seule) ou retirées : **à décider** (JF). Le catalogue ne contient aucun texte libre sur un élève.
- **Import Excel** : aucune étiquette importée ; couleurs de cellules ignorées.
- **Mots colorés, si repris plus tard** : exigences de sécurité à reprendre telles quelles : texte brut ; plages `{début, fin, couleur}` validées en base (couleur parmi 5 codes, bornes, sans chevauchement, plafond) ; colonne de tri calculée par déclencheur, jamais fournie par le client ; positions en points de code Unicode (NFC) côté client et base ; rendu par nœuds React ; aucun HTML stocké ; aucun éditeur riche ; recalcul à l'export pseudonymisé. Même palette et même sens que les étiquettes.

## 8. Décisions et propositions

| # | Sujet | État |
|---|---|---|
| D1 | Conservation par élève actif (écoles coopérantes, tous PO confondus) | **Décidée** (section 2) |
| D2 | « Tous mes élèves » à l'import | **Décidée** (JF, 2026-12-09) : élèves en IPT de la classe choisie, décochage possible (3.1, point 8). Un nom de PAR écrit explicitement dans une ligne est rapproché normalement |
| D3 | Accès référent PLAI | **Décidée** (JF, 2026-12-09) : le référent d'une école est concerné par **tous les élèves de l'école** |
| D4 | Trace des corrections | Proposé : dernier modificateur + `ar_suivi_journal` en ajout seul (écart avec la proposition : le journal est nouveau, utile à l'audit) |
| D5 | Accompagnants sur le document par élève | Initiales conservées |
| D6 | Dates futures | Refusées, sauf réunion planifiée |
| D7 | Journal des sorties | Qui, quand, périmètre, jamais le contenu |
| D8 | Entrées supprimées à la main | Archive admin 30 jours ; **pas** d'archive pour la purge du 30/09 |
| D9 | Listes cours/motifs | Modifiables par l'admin seul |
| D10 | Élève qui change de classe | **Remplacée par D1** : le droit de lecture suit l'élève (fiche la plus récente) |
| D11 | Export annuel | **Close** : sans objet avec D1 révisée |
| D12 | Information de classe ; élèves concernés | **Close** : il n'y a pas d'information de classe. À l'import, « tous » = IPT. Dans l'application, un agent peut aussi cocher des élèves en PAR de la classe, au cas par cas (aucun défaut « tous ») |
| D13 | Purge | **OK à ce stade**, adaptée (section 2) |
| D14 | Portée de l'historique | **Décidée** (JF, 2026-12-09) : seuls les agents concernés, comme pour les dossiers SharePoint. Agents : ceux cochés sur la classe actuelle de l'élève. Référents PLAI : tous les élèves de leur école. Changement d'implantation : seul le nouvel agent concerné a accès, l'ancien perd tout accès. Direction et enseignants : aucun accès |
| D15 | Stockage par élève (une entrée par élève, `groupe_id`) | **Décidée** (JF, 2026-12-09) |
| D16 | Plusieurs PO | **Décidée** : le suivi suit l'élève dans toutes les écoles coopérantes, tous PO confondus. **La notion de PO est à ajouter** (migration 0 : `ar_pos`, `ar_ecoles.po_id`) pour les statistiques par PO, sans effet sur les droits de lecture |
| D17 | Portée de l'administrateur | **Décidée** (JF, 2026-12-09) : le Pôle est responsable de traitement ; les admins (3 aujourd'hui, tous du Pôle, dont la direction du Pôle, qui valide ou interdit toute modification de l'application) sont choisis par le Pôle. Admin global conservé. Contrôles compensatoires retenus : lectures de contenu journalisées (qui, quand, élève, jamais le contenu), comptes admin nominatifs, revue périodique du journal. Le nombre d'admins doit rester connu et limité |
| D18 | Statistiques par PO | **Décidée** (Pôle, 2026-12-09) : 1. indicateurs proposés retenus ; 2. période = **cumul depuis le 1er septembre jusqu'à la date de génération** (YTD, en général fin juin) ; 3. ventilation **par statut (IPT / PAR) uniquement** ; 4. **seuil de masquage : à fixer à l'intégration des écoles fondamentales** (impact sur les PO) ; 5. livrable = **représentation graphique**, dans l'esprit du tableau de bord PLAI |
| D19 | **Interventions pour les élèves en PAR** : suivi demandé probablement dès la rentrée prochaine (2027-2028) | **Décidée : prévu** (« prévoir, c'est gouverner », JF). Entrées pour IPT et PAR dès la v1 ; statut figé dans chaque entrée ; statistiques ventilées par statut ; volumes PAR à tester. Plus de confirmation FWB requise pour concevoir |
| D20 | **Classes groupées** : un fichier ou une saisie peut couvrir plusieurs classes (ex. `P6V - P6EL`) | **Décidée** (JF, 2026-12-09). L'import et la saisie acceptent plusieurs classes de la même école et de la même année ; une **fiche groupée** (`ar_fiches_groupees`) sert de raccourci de sélection. **Elle n'est jamais une unité de droits** : l'accès reste par classe (agent coché sur chaque classe), car une fiche groupée est lisible par toute personne qui lit l'école, direction comprise. Cocher une fiche groupée coche chacune de ses classes. « Tous les élèves » = élèves IPT de l'ensemble des classes choisies (**confirmé** par JF, 2026-12-09) |
| D21 | **Étiquettes** (demande d'agent : mots colorés et tri par couleur) | **Décidée** (JF, 2026-12-11) : étiquettes en v1, catalogue unique de 5, sens fixé par le Pôle, facultatives, jamais la couleur seule ; mots colorés **différés**. **Reste à définir** : les 5 couleurs et leur sens ; étiquettes conservées ou retirées dans les sorties |
| D22 | Aperçu des dernières interventions et historique de classe | **Décidée** (JF, 2026-12-11) : aperçu des 5 dernières de la **classe**, tous accompagnants confondus, pas de sélecteur d'élève ; historique complet en nouvel onglet. « Classe » = **élèves actuels de la classe**, y compris pour leurs entrées saisies ailleurs (**confirmé**, section 7.3) |
| D23 | Rappel « lu par la famille » dans l'historique | **Décidée** (JF, 2026-12-11) : non répété ; la communication à une famille exige l'aval du référent (procédure) |

## 9. Hors périmètre de cette étape

Aucune IA appelée par l'application. Pas d'export annuel nominatif (sans objet depuis D1 révisée). Pas de mots colorés dans les textes en v1 (section 7.4). Pas d'export Excel (sinon : neutraliser `=`, `+`, `-`, `@` en début de cellule). Pas de stockage de fichiers. Pas d'accès direction, enseignant ni élève. Aucune modification de la fiche élève, de la fiche classe, des liens enseignants ni du profil transmis.

## 10. Limites à dire à l'utilisateur

L'outil ne remplace pas la relecture humaine de l'export. La pseudonymisation par règles ne garantit pas l'anonymat. Il ne dit rien de l'efficacité d'une intervention : il enregistre. Aucune affirmation scientifique n'est inscrite dans l'application dans cette étape (pas de référence RISS à vérifier).
