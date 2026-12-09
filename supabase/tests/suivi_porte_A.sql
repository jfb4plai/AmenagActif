-- TEST MANUEL de la porte A (NON exécuté automatiquement). À jouer dans le SQL Editor Supabase APRÈS les migrations
-- 00 à 03 des brouillons, sur une base de TEST (ou en transaction : le ROLLBACK final défait tout, y compris les faux comptes).
-- Chaque ligne du résultat final doit avoir ok = true. Une ligne false = porte A fermée.
-- Règle d'audit : chaque contrôle doit d'abord être vu ROUGE sur une version volontairement cassée (ex. politique ouverte à la direction).
begin;

-- ===== Fixtures (inventées) =====
create temp table _r (n int generated always as identity, nom text, ok boolean);
grant all on _r to authenticated; grant usage on sequence _r_n_seq to authenticated;

insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000000' || v)::uuid, 'test-' || v || '@example.invalid'
  from (values ('a1'),('a2'),('a3'),('a4'),('a5'),('a6'),('a7'),('a8')) t(v);
-- a1 admin ; a2 référent école A ; a3 agent coché sur A1 ; a4 agent NON coché ; a5 direction école A ;
-- a6 référent école B ; a7 agent coché sur B1 ; a8 agent révoqué (coché mais profil supprimé)
create temp table _u as select
  '00000000-0000-0000-0000-0000000000a1'::uuid adm, '00000000-0000-0000-0000-0000000000a2'::uuid ref_a,
  '00000000-0000-0000-0000-0000000000a3'::uuid ag_ok, '00000000-0000-0000-0000-0000000000a4'::uuid ag_non,
  '00000000-0000-0000-0000-0000000000a5'::uuid dir_a, '00000000-0000-0000-0000-0000000000a6'::uuid ref_b,
  '00000000-0000-0000-0000-0000000000a7'::uuid ag_b, '00000000-0000-0000-0000-0000000000a8'::uuid ag_rev;
grant select on _u to authenticated;

insert into ar_ecoles (id, nom) values ('00000000-0000-0000-0000-00000000e0a1', 'ZZ Test A'), ('00000000-0000-0000-0000-00000000e0b1', 'ZZ Test B');
insert into ar_annees (id, libelle, active) values ('00000000-0000-0000-0000-00000000a0a1', 'ZZ-ancienne', false)
  on conflict do nothing;
create temp table _c as select
  (select id from ar_annees where active limit 1) an, '00000000-0000-0000-0000-00000000a0a1'::uuid an_old,
  '00000000-0000-0000-0000-00000000e0a1'::uuid ea, '00000000-0000-0000-0000-00000000e0b1'::uuid eb;
grant select on _c to authenticated;

insert into ar_classes (id, ecole_id, annee_id, nom) values
  ('00000000-0000-0000-0000-0000000c0a01', (select ea from _c), (select an from _c), 'A1'),
  ('00000000-0000-0000-0000-0000000c0a02', (select ea from _c), (select an from _c), 'A2'),
  ('00000000-0000-0000-0000-0000000c0b01', (select eb from _c), (select an from _c), 'B1'),
  ('00000000-0000-0000-0000-0000000c0a0f', (select ea from _c), (select an_old from _c), 'A1-ancienne');
-- Fiches : F_OLD (année passée) -> F_A1 (A1, IPT) ; F_A2 (A2, PAR) ; F_B1 (B1, IPT)
insert into ar_eleves (id, classe_id, prenom, statut, eleve_precedent_id) values
  ('00000000-0000-0000-0000-000000e10001', '00000000-0000-0000-0000-0000000c0a0f', 'Eleve-test-0', 'IPT', null),
  ('00000000-0000-0000-0000-000000e10002', '00000000-0000-0000-0000-0000000c0a01', 'Eleve-test-1', 'IPT', '00000000-0000-0000-0000-000000e10001'),
  ('00000000-0000-0000-0000-000000e10003', '00000000-0000-0000-0000-0000000c0a02', 'Eleve-test-2', 'PAR', null),
  ('00000000-0000-0000-0000-000000e10004', '00000000-0000-0000-0000-0000000c0b01', 'Eleve-test-3', 'IPT', null);

insert into ar_profils_acces (user_id, role, ecole_id, nom) select adm, 'admin', null, 'T admin' from _u
  union all select ref_a, 'referent_plai', (select ea from _c), 'T ref A' from _u
  union all select ag_ok, 'agent_plai', (select ea from _c), 'T agent ok' from _u
  union all select ag_non, 'agent_plai', (select ea from _c), 'T agent non' from _u
  union all select dir_a, 'direction', (select ea from _c), 'T direction A' from _u
  union all select ref_b, 'referent_plai', (select eb from _c), 'T ref B' from _u
  union all select ag_b, 'agent_plai', (select eb from _c), 'T agent B' from _u
  union all select ag_rev, 'agent_plai', (select ea from _c), 'T agent revoque' from _u;
insert into ar_profils_acces_ecoles (user_id, ecole_id)
  select ref_a, (select ea from _c) from _u union all select dir_a, (select ea from _c) from _u union all select ref_b, (select eb from _c) from _u;

-- Interrupteurs : A actif, B actif ; école C (inactive) testée plus bas
insert into ar_suivi_ecoles (ecole_id, actif) select ea, true from _c union all select eb, true from _c;
insert into ar_suivi_accompagnants (classe_id, user_id) values
  ('00000000-0000-0000-0000-0000000c0a01', '00000000-0000-0000-0000-0000000000a3'),
  ('00000000-0000-0000-0000-0000000c0b01', '00000000-0000-0000-0000-0000000000a7'),
  ('00000000-0000-0000-0000-0000000c0a01', '00000000-0000-0000-0000-0000000000a8');

-- Entrées de départ (insérées en postgres : le déclencheur dérive école, classe, statut)
insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne, texte, note) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000e10001', current_date - 200, 'avec_eleve', 'Français', 'present', true, 'TEXTE-ANCIEN', 'NOTE-ANCIENNE'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-000000e10002', current_date - 5,   'avec_eleve', 'Maths',    'present', true, 'TEXTE-A1', 'NOTE-A1'),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-000000e10003', current_date - 5,   'avec_eleve', 'Maths',    'present', true, 'TEXTE-A1', 'NOTE-A2'),
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-000000e10004', current_date - 3,   'avec_eleve', 'Sciences', 'present', true, 'TEXTE-B1', 'NOTE-B1');

-- Fonctions d'aide aux assertions (exécutées avec les droits du rôle courant)
create function _qui(u uuid) returns void language plpgsql as $f$
begin perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); end $f$;
create function _refus(nom text, req text) returns void language plpgsql as $f$
begin
  begin execute req; insert into _r(nom, ok) values (nom, false);   -- aucune erreur = échec du contrôle
  exception when others then insert into _r(nom, ok) values (nom, true); end;
end $f$;
create function _n(req text) returns bigint language plpgsql as $f$
declare k bigint; begin execute 'select count(*) from (' || req || ') q' into k; return k; end $f$;
create function _aucune_ligne(nom text, req text) returns void language plpgsql as $f$
declare k bigint;
begin
  begin execute req; get diagnostics k = row_count; insert into _r(nom, ok) values (nom, k = 0);
  exception when others then insert into _r(nom, ok) values (nom, true); end;
end $f$;
grant execute on function _qui(uuid), _refus(text, text), _n(text), _aucune_ligne(text, text) to authenticated;

set local role authenticated;

-- ===== 1. Lecture : matrice rôle x élève =====
select _qui((select adm from _u));
insert into _r(nom, ok) select '1.1 admin lit tout (4 fiches + ancienne = 4 entrées)', _n('select 1 from ar_suivi_entrees') = 4;
select _qui((select ref_a from _u));
insert into _r(nom, ok) select '1.2 référent A lit les élèves de ses classes et l''historique de F_OLD (3 entrées)', _n('select 1 from ar_suivi_entrees') = 3;
insert into _r(nom, ok) select '1.3 référent A ne lit rien de l''école B', _n($$select 1 from ar_suivi_entrees where texte = 'TEXTE-B1'$$) = 0;
select _qui((select ag_ok from _u));
insert into _r(nom, ok) select '1.4 agent coché sur A1 : lit F_A1 et son historique, pas A2 (2 entrées)', _n('select 1 from ar_suivi_entrees') = 2;
insert into _r(nom, ok) select '1.5 agent coché ne voit pas la note de A2', _n($$select 1 from ar_suivi_entrees where note = 'NOTE-A2'$$) = 0;
select _qui((select ag_non from _u));
insert into _r(nom, ok) select '1.6 agent NON coché : 0 entrée', _n('select 1 from ar_suivi_entrees') = 0;
select _qui((select dir_a from _u));
insert into _r(nom, ok) select '1.7 DIRECTION : 0 entrée', _n('select 1 from ar_suivi_entrees') = 0;
insert into _r(nom, ok) select '1.8 direction : peut_lire_eleve = false sur sa propre école', not ar_suivi_peut_lire_eleve('00000000-0000-0000-0000-000000e10002');
insert into _r(nom, ok) select '1.9 direction : peut_ecrire_classe = false', not ar_suivi_peut_ecrire_classe('00000000-0000-0000-0000-0000000c0a01');
insert into _r(nom, ok) select '1.10 direction : 0 case, 0 liste, 0 interrupteur visibles',
  _n('select 1 from ar_suivi_accompagnants') = 0 and _n('select 1 from ar_suivi_ecoles') = 0 and _n('select 1 from ar_suivi_listes') = 0;
select _qui((select ref_b from _u));
insert into _r(nom, ok) select '1.11 référent B : seulement l''école B (1 entrée)', _n('select 1 from ar_suivi_entrees') = 1;
select _qui((select ag_rev from _u));
reset role; delete from ar_profils_acces where user_id = (select ag_rev from _u); set local role authenticated;
select _qui((select ag_rev from _u));
insert into _r(nom, ok) select '1.12 agent révoqué (case encore posée) : 0 entrée', _n('select 1 from ar_suivi_entrees') = 0;

-- ===== 2. Écriture =====
select _qui((select dir_a from _u));
select _refus('2.1 direction ne peut pas insérer une entrée',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'X', 'present', true)$$);
select _qui((select ag_non from _u));
select _refus('2.2 agent non coché ne peut pas insérer',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'X', 'present', true)$$);
select _qui((select ag_ok from _u));
select _refus('2.3 agent coché ne peut pas écrire sur A2', 
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10003', current_date, 'avec_eleve', 'X', 'present', true)$$);
insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne, texte)
  values ('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'Histoire', 'present', true, 'TEXTE-NEUF');
insert into _r(nom, ok) select '2.4 agent coché écrit sur A1 ; statut copié de la fiche (IPT)', (select statut_eleve from ar_suivi_entrees where texte = 'TEXTE-NEUF') = 'IPT';
select _refus('2.5 classe_id falsifiée refusée',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, classe_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', '00000000-0000-0000-0000-0000000c0a02', current_date, 'avec_eleve', 'X', 'present', true)$$);
select _refus('2.6 avec l''élève : absent concerné refusé',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'X', 'absent', true)$$);
select _refus('2.7 présent et non concerné : pas d''entrée',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'X', 'present', false)$$);
select _refus('2.8 avec l''élève sans cours refusé',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'present', true)$$);
select _refus('2.9 date future refusée hors réunion',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date + 3, 'avec_eleve', 'X', 'present', true)$$);
select _refus('2.10 texte > 2000 caractères refusé',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne, texte) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'X', 'present', true, repeat('x', 2001))$$);
select _refus('2.11 eleve_id immuable', $$update ar_suivi_entrees set eleve_id = '00000000-0000-0000-0000-000000e10003' where texte = 'TEXTE-NEUF'$$);
select _refus('2.12 statut_eleve immuable', $$update ar_suivi_entrees set statut_eleve = 'PAR' where texte = 'TEXTE-NEUF'$$);
select _refus('2.13 ecole_id immuable', $$update ar_suivi_entrees set ecole_id = (select eb from _c) where texte = 'TEXTE-NEUF'$$);
update ar_suivi_entrees set texte = 'TEXTE-CORRIGE' where texte = 'TEXTE-NEUF';
insert into _r(nom, ok) select '2.14 modification autorisée (texte) et modificateur noté', (select modifie_par from ar_suivi_entrees where texte = 'TEXTE-CORRIGE') = (select ag_ok from _u);

select _aucune_ligne('2.15 D-A4 : l''agent ne modifie pas une entrée saisie dans une autre classe (ancienne année)', $$update ar_suivi_entrees set texte = 'X' where texte = 'TEXTE-ANCIEN'$$);
select _aucune_ligne('2.16 D-A4 : l''agent ne supprime pas une entrée saisie dans une autre classe', $$delete from ar_suivi_entrees where texte = 'TEXTE-ANCIEN'$$);
select _qui((select adm from _u));
update ar_suivi_entrees set texte = 'TEXTE-ANCIEN-CORR' where texte = 'TEXTE-ANCIEN';
insert into _r(nom, ok) select '2.17 D-A4 : l''admin corrige une entrée d''une année passée (école active)', _n($$select 1 from ar_suivi_entrees where texte = 'TEXTE-ANCIEN-CORR'$$) = 1;
select _qui((select ag_ok from _u));

select _refus('2.18 un auteur ne peut pas effacer sa trace (cree_par = null)', $$update ar_suivi_entrees set cree_par = null where texte = 'TEXTE-CORRIGE'$$);
select _refus('2.19 un auteur ne peut pas se faire passer pour un autre (cree_par)', $$update ar_suivi_entrees set cree_par = (select adm from _u) where texte = 'TEXTE-CORRIGE'$$);

-- ===== 3. Cases, listes, interrupteur =====
select _qui((select ag_ok from _u));
select _refus('3.1 un agent ne peut pas se cocher une autre classe',
  $$insert into ar_suivi_accompagnants (classe_id, user_id) values ('00000000-0000-0000-0000-0000000c0a02', (select ag_ok from _u))$$);
select _aucune_ligne('3.2 un agent ne peut pas couper un interrupteur (0 ligne modifiée)', $$update ar_suivi_ecoles set actif = false$$);
select _refus('3.3 un agent ne peut pas écrire une liste', $$insert into ar_suivi_listes (ecole_id, genre, libelle) values ((select ea from _c), 'cours', 'Test')$$);
select _qui((select ref_a from _u));
insert into ar_suivi_accompagnants (classe_id, user_id) values ('00000000-0000-0000-0000-0000000c0a02', (select ag_non from _u));
insert into _r(nom, ok) select '3.4 référent A coche un agent de son école sur A2', true;
select _refus('3.5 référent A ne peut pas cocher un compte direction',
  $$insert into ar_suivi_accompagnants (classe_id, user_id) values ('00000000-0000-0000-0000-0000000c0a02', (select dir_a from _u))$$);
select _refus('3.6 référent A ne coche pas une classe de l''école B',
  $$insert into ar_suivi_accompagnants (classe_id, user_id) values ('00000000-0000-0000-0000-0000000c0b01', (select ag_non from _u))$$);
select _qui((select ag_non from _u));
insert into _r(nom, ok) select '3.7 la case posée donne aussitôt accès à A2 (1 entrée)', _n('select 1 from ar_suivi_entrees') = 1;

-- ===== 4. Interrupteur coupé =====
reset role; update ar_suivi_ecoles set actif = false where ecole_id = (select ea from _c); set local role authenticated;
select _qui((select ref_a from _u));
insert into _r(nom, ok) select '4.1 école A coupée : le référent ne lit plus rien', _n('select 1 from ar_suivi_entrees') = 0;
select _qui((select adm from _u));
insert into _r(nom, ok) select '4.2 école A coupée : l''admin lit encore (revue)', _n('select 1 from ar_suivi_entrees') >= 4;
select _refus('4.3 école A coupée : même l''admin n''écrit pas',
  $$insert into ar_suivi_entrees (groupe_id, eleve_id, date_intervention, type, cours, presence, concerne) values (gen_random_uuid(), '00000000-0000-0000-0000-000000e10002', current_date, 'avec_eleve', 'X', 'present', true)$$);
reset role; update ar_suivi_ecoles set actif = true where ecole_id = (select ea from _c); set local role authenticated;

-- ===== 5. Changement de classe en cours d'année (même fiche, autre école) =====
reset role;
update ar_eleves set classe_id = '00000000-0000-0000-0000-0000000c0b01' where id = '00000000-0000-0000-0000-000000e10002';
set local role authenticated;
select _qui((select ag_ok from _u));
insert into _r(nom, ok) select '5.1 ancien agent (école A) ne voit plus rien de l''élève déplacé', _n($$select 1 from ar_suivi_entrees where eleve_id in ('00000000-0000-0000-0000-000000e10001','00000000-0000-0000-0000-000000e10002')$$) = 0;
select _qui((select ag_b from _u));
insert into _r(nom, ok) select '5.2 nouvel agent (école B) voit tout l''historique : ancienne année + 2 saisies faites en A + B1 (4 entrées)', _n('select 1 from ar_suivi_entrees') = 4;
select _aucune_ligne('5.3 D-A4 : le nouvel agent ne modifie pas les entrées saisies en école A', $$update ar_suivi_entrees set texte = 'X' where texte = 'TEXTE-A1'$$);
select _aucune_ligne('5.4 D-A4 : le nouvel agent ne supprime pas les entrées saisies en école A', $$delete from ar_suivi_entrees where texte = 'TEXTE-A1'$$);
reset role;
update ar_eleves set classe_id = '00000000-0000-0000-0000-0000000c0a01' where id = '00000000-0000-0000-0000-000000e10002';
set local role authenticated;

-- ===== 6. Suppressions (cascades) =====
reset role;
create temp table _sup as select
  (select count(*) from ar_suivi_entrees) avant;
grant select on _sup to authenticated;
set local role authenticated;
select _qui((select adm from _u));
select _refus('6.1 supprimer un élève qui a des entrées : refusé (RESTRICT)', $$delete from ar_eleves where id = '00000000-0000-0000-0000-000000e10002'$$);
select _refus('6.2 supprimer une classe dont les élèves ont des entrées : refusé', $$delete from ar_classes where id = '00000000-0000-0000-0000-0000000c0a01'$$);
select _refus('6.3 supprimer une école qui a des entrées : refusé', $$delete from ar_ecoles where id = (select ea from _c)$$);
insert into _r(nom, ok) select '6.4 aucune entrée perdue par ces tentatives', _n('select 1 from ar_suivi_entrees') = (select avant from _sup);

-- ===== 7. Journaux et statistiques =====
select _qui((select adm from _u));
insert into _r(nom, ok) select '7.1 l''admin lit le journal', _n('select 1 from ar_suivi_journal') > 0;
select _refus('7.2 journal : modification refusée', $$update ar_suivi_journal set action = 'creer'$$);
select _refus('7.3 journal : suppression d''une ligne récente refusée', $$delete from ar_suivi_journal$$);
reset role;
insert into ar_suivi_journal (ts, action) values (now() - interval '13 months', 'creer');
insert into ar_suivi_journal_sorties (ts, type) values (now() - interval '13 months', 'export');
set local role authenticated;
select _qui((select ref_a from _u));
select _refus('7.3b purge du journal refusée à un non-admin', $$select ar_suivi_purger_journal()$$);
select _qui((select adm from _u));
insert into _r(nom, ok) select '7.3c purge du journal : supprime les lignes de plus de 12 mois (2), garde les récentes', ar_suivi_purger_journal() = 2
  and _n($$select 1 from ar_suivi_journal where ts < now() - interval '12 months'$$) = 0
  and _n($$select 1 from ar_suivi_journal where action = 'purge'$$) = 1;
select _refus('7.4 journal : insertion directe refusée', $$insert into ar_suivi_journal (action) values ('creer')$$);
insert into _r(nom, ok) select '7.5 le journal ne contient aucune colonne de contenu',
  (select count(*) from information_schema.columns where table_name = 'ar_suivi_journal' and column_name in ('texte', 'note', 'pistes', 'motif')) = 0;
select ar_suivi_journaliser_lecture('00000000-0000-0000-0000-000000e10004');
insert into _r(nom, ok) select '7.6 lecture admin journalisée', _n($$select 1 from ar_suivi_journal where action = 'lecture_admin'$$) = 1;
select _qui((select ref_a from _u));
insert into _r(nom, ok) select '7.7 référent : journal, sorties et statistiques illisibles',
  _n('select 1 from ar_suivi_journal') = 0 and _n('select 1 from ar_suivi_journal_sorties') = 0 and _n('select 1 from ar_suivi_stats_periodes') = 0;
select ar_suivi_journaliser_lecture('00000000-0000-0000-0000-000000e10004');
reset role;
insert into _r(nom, ok) select '7.8 lecture par un non-admin : rien journalisé', (select count(*) from ar_suivi_journal where action = 'lecture_admin') = 1;
set local role authenticated;
select _refus('7.9 statistiques : écriture directe refusée', $$insert into ar_suivi_stats_periodes (po_id, annee_id, statut, nb_eleves, nb_interventions_eleves, duree_minutes) select (select id from ar_pos limit 1), (select an from _c), 'IPT', 1, 1, 1$$);

-- ===== 8. Droits de rôles Postgres =====
reset role;
insert into _r(nom, ok) select '8.1 anon : aucun droit sur les tables de suivi',
  not exists (select 1 from information_schema.role_table_grants where grantee = 'anon' and table_name like 'ar\_suivi\_%');
insert into _r(nom, ok) select '8.2 service_role : aucun droit sur les tables de suivi',
  not exists (select 1 from information_schema.role_table_grants where grantee = 'service_role' and table_name like 'ar\_suivi\_%');
insert into _r(nom, ok) select '8.3 anon ne peut exécuter aucune fonction ar_suivi_*',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname like 'ar\_suivi\_%' and has_function_privilege('anon', p.oid, 'execute'));
insert into _r(nom, ok) select '8.4 toute fonction ar_suivi_* est security definer avec search_path figé, sauf les déclencheurs',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname like 'ar\_suivi\_%' and p.prorettype <> 'trigger'::regtype
                and (not p.prosecdef or p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')));
insert into _r(nom, ok) select '8.5 RLS actif sur toutes les tables ar_suivi_*',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'ar\_suivi\_%' and not c.relrowsecurity);
insert into _r(nom, ok) select '8.6 aucune vue ar_suivi_*',
  not exists (select 1 from information_schema.views where table_schema = 'public' and table_name like 'ar\_suivi\_%');
insert into _r(nom, ok) select '8.7 aucune table ar_suivi_* dans la publication realtime',
  not exists (select 1 from pg_publication_tables where tablename like 'ar\_suivi\_%');

insert into _r(nom, ok) select '8.8 authenticated ne peut exécuter ni ar_suivi_membre ni ar_suivi_eleve_courant',
  not has_function_privilege('authenticated', 'ar_suivi_membre(uuid, uuid, text[])', 'execute')
  and not has_function_privilege('authenticated', 'ar_suivi_eleve_courant(uuid)', 'execute');
insert into _r(nom, ok) select '8.9 authenticated n''a que select/insert/update/delete sur les tables de suivi (ni TRUNCATE, ni TRIGGER, ni REFERENCES)',
  not exists (select 1 from information_schema.role_table_grants where grantee = 'authenticated' and table_name like 'ar\_suivi\_%'
              and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES'));
insert into _r(nom, ok) select '8.10 journaux : authenticated n''a que select',
  not exists (select 1 from information_schema.role_table_grants where grantee = 'authenticated'
              and table_name in ('ar_suivi_journal', 'ar_suivi_journal_sorties', 'ar_suivi_stats_periodes') and privilege_type <> 'SELECT');

-- ===== Résultat =====
-- Le SQL Editor n'affiche que le dernier résultat : un seul tableau, les échecs d'abord, le total en dernière ligne.
select n, nom, ok from (
  select n, nom, ok from _r where not ok
  union all
  select 9999, 'TOTAL : ' || count(*) || ' contrôles, ' || count(*) filter (where not ok) || ' échec(s) (attendu : 0)', null from _r
) q order by n;
rollback;
