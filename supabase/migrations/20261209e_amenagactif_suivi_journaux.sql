-- AménagActif — suivi des interventions. Accord de JF le 2026-12-09. À exécuter à la main dans le SQL Editor Supabase, dans l'ordre des fichiers (20261209c, d, e). NON rejouable.
begin;

create table ar_suivi_journal (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  user_id uuid,                                       -- pas de FK : le journal survit à la suppression d'un compte
  action text not null check (action in ('creer', 'modifier', 'supprimer', 'lecture_admin', 'purge', 'import', 'annulation_lot')),
  eleve_id uuid,                                      -- pas de FK : survit à la purge
  ecole_id uuid,
  nb int not null default 1
);
create index ar_suivi_journal_ts_idx on ar_suivi_journal(ts);

create table ar_suivi_journal_sorties (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  user_id uuid,
  type text not null check (type in ('document', 'export')),
  eleve_id uuid,
  ecole_id uuid,
  perimetre text check (perimetre is null or length(perimetre) <= 200)   -- ex. « élève, 2026-09-01 à 2026-12-09 » ; jamais le contenu
);

create table ar_suivi_stats_periodes (
  id uuid primary key default gen_random_uuid(),
  po_id uuid not null references ar_pos(id) on delete restrict,
  annee_id uuid not null references ar_annees(id) on delete restrict,
  genere_le timestamptz not null default now(),       -- date de génération = gel
  genere_par uuid references auth.users(id) on delete set null,
  statut text not null check (statut in ('IPT', 'PAR')),
  nb_eleves int not null check (nb_eleves >= 0),
  nb_interventions_eleves int not null check (nb_interventions_eleves >= 0),
  duree_minutes int not null check (duree_minutes >= 0),
  nb_sans_horaire int not null default 0 check (nb_sans_horaire >= 0)
  -- agrégats seuls : aucune colonne d'élève, de classe, d'implantation ni de texte
);
create index ar_suivi_stats_idx on ar_suivi_stats_periodes(annee_id, po_id);

-- Journal en ajout seul, durée de vie 12 mois (décision JF 2026-12-09, option 1) :
--  - aucune modification, jamais ;
--  - suppression refusée sauf pour une ligne de plus de 12 mois (donc aucune suppression d'une ligne récente,
--    même par un compte qui aurait le droit DELETE) ; seule la fonction ar_suivi_purger_journal() le fait.
-- Sans cette échéance, les identifiants d'élèves purgés au 30 septembre resteraient indéfiniment dans le journal.
create or replace function ar_suivi_journal_immuable() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and old.ts < now() - interval '12 months' then return old; end if;
  raise exception 'journal en ajout seul (suppression possible après 12 mois)' using errcode = '42501';
end $$;
create trigger ar_suivi_journal_ro  before update or delete on ar_suivi_journal
  for each row execute function ar_suivi_journal_immuable();
create trigger ar_suivi_journal_s_ro before update or delete on ar_suivi_journal_sorties
  for each row execute function ar_suivi_journal_immuable();

-- Journal des écritures : déclencheur sur les entrées (security definer : l'appelant n'a aucun droit d'insertion).
create or replace function ar_suivi_journaliser_entree() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into ar_suivi_journal (user_id, action, eleve_id, ecole_id)
  values (auth.uid(),
          case tg_op when 'INSERT' then 'creer' when 'UPDATE' then 'modifier' else 'supprimer' end,
          coalesce(new.eleve_id, old.eleve_id), coalesce(new.ecole_id, old.ecole_id));
  return null;
end $$;
create trigger ar_suivi_entrees_journal after insert or update or delete on ar_suivi_entrees
  for each row execute function ar_suivi_journaliser_entree();

-- Lecture par un admin : journalisée par appel explicite de l'interface (limite assumée : la base ne peut pas
-- intercepter un SELECT). Décision à confirmer avec JF : voir proposition D-A1 du document de phase 1.
create or replace function ar_suivi_journaliser_lecture(eleve uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if ar_is_admin() and ar_suivi_peut_lire_eleve(eleve) then
    insert into ar_suivi_journal (user_id, action, eleve_id) values (auth.uid(), 'lecture_admin', eleve);
  end if;
end $$;

create or replace function ar_suivi_journaliser_sortie(p_type text, eleve uuid, p_perimetre text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if ar_suivi_peut_lire_eleve(eleve) then
    insert into ar_suivi_journal_sorties (user_id, type, eleve_id, perimetre)
    values (auth.uid(), p_type, eleve, left(p_perimetre, 200));
  end if;
end $$;

-- Purge du journal : admin seul, lignes de plus de 12 mois (journal des écritures et des sorties). Laisse une ligne « purge » avec le nombre.
create or replace function ar_suivi_purger_journal() returns int
language plpgsql security definer set search_path = public as $$
declare n1 int; n2 int;
begin
  if not ar_is_admin() then raise exception 'réservé aux administrateurs' using errcode = '42501'; end if;
  delete from ar_suivi_journal where ts < now() - interval '12 months' and action <> 'purge';
  get diagnostics n1 = row_count;
  delete from ar_suivi_journal_sorties where ts < now() - interval '12 months';
  get diagnostics n2 = row_count;
  insert into ar_suivi_journal (user_id, action, nb) values (auth.uid(), 'purge', n1 + n2);
  return n1 + n2;
end $$;
revoke execute on function ar_suivi_purger_journal() from public, anon, service_role;
grant execute on function ar_suivi_purger_journal() to authenticated;

revoke execute on function ar_suivi_journaliser_entree(), ar_suivi_journal_immuable(),
  ar_suivi_journaliser_lecture(uuid), ar_suivi_journaliser_sortie(text, uuid, text) from public, anon;
-- Fonctions de déclencheur : aucun appelant direct, retrait aussi pour authenticated et service_role (privilèges par défaut).
revoke execute on function ar_suivi_journaliser_entree(), ar_suivi_journal_immuable() from authenticated, service_role;
grant execute on function ar_suivi_journaliser_lecture(uuid), ar_suivi_journaliser_sortie(text, uuid, text) to authenticated;

alter table ar_suivi_journal         enable row level security;
alter table ar_suivi_journal_sorties enable row level security;
alter table ar_suivi_stats_periodes  enable row level security;
revoke all on ar_suivi_journal, ar_suivi_journal_sorties, ar_suivi_stats_periodes from anon, authenticated, service_role;
grant select on ar_suivi_journal, ar_suivi_journal_sorties, ar_suivi_stats_periodes to authenticated;   -- lecture admin seule (politiques)
create policy ar_suivi_journal_read  on ar_suivi_journal         for select to authenticated using (ar_is_admin());
create policy ar_suivi_journal_s_read on ar_suivi_journal_sorties for select to authenticated using (ar_is_admin());
create policy ar_suivi_stats_read    on ar_suivi_stats_periodes  for select to authenticated using (ar_is_admin());
-- Aucun droit d'écriture direct : l'écriture des statistiques passera par la fonction de génération (phases 6 et 9).

commit;
