-- AménagActif — suivi des interventions. Accord de JF le 2026-12-09. À exécuter à la main dans le SQL Editor Supabase, dans l'ordre des fichiers (20261209c, d, e). NON rejouable.
-- Suppose la migration A appliquée. Cascades : seul eleve_id/ecole_id en RESTRICT ; classe_id = contexte (set null).
begin;

create table ar_suivi_lots_import (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references ar_ecoles(id) on delete restrict,
  annee_id uuid not null references ar_annees(id) on delete restrict,
  classe_ids uuid[] not null default '{}',            -- contexte (classes groupées), sans FK : une classe supprimée ne bloque rien
  empreinte text not null check (length(empreinte) = 64),   -- SHA-256 du fichier ; le fichier lui-même n'est jamais conservé
  nb_lignes_lues int not null default 0,
  nb_entrees int not null default 0,
  nb_ignorees int not null default 0,
  cree_par uuid references auth.users(id) on delete set null,
  cree_le timestamptz not null default now(),
  annule_le timestamptz,
  annule_par uuid references auth.users(id) on delete set null
);

create table ar_suivi_entrees (
  id uuid primary key default gen_random_uuid(),
  groupe_id uuid not null,                             -- relie les entrées d'une même saisie
  eleve_id uuid not null references ar_eleves(id) on delete restrict,
  ecole_id uuid not null references ar_ecoles(id) on delete restrict,   -- école de saisie (rempli par déclencheur)
  classe_id uuid references ar_classes(id) on delete set null,          -- classe de saisie (contexte)
  statut_eleve text not null check (statut_eleve in ('IPT', 'PAR')),    -- copié de la fiche à la saisie
  date_intervention date not null,
  type text not null check (type in ('avec_eleve', 'pour_eleve')),
  cours text check (cours is null or length(cours) <= 120),
  motif text check (motif is null or length(motif) <= 120),
  debut time,
  fin time,
  presence text not null check (presence in ('present', 'absent', 'exterieur')),
  concerne boolean not null,
  texte text check (texte is null or length(texte) <= 2000),
  pistes text check (pistes is null or length(pistes) <= 2000),
  note text check (note is null or length(note) <= 2000),
  lot_import_id uuid references ar_suivi_lots_import(id) on delete restrict,
  cree_par uuid references auth.users(id) on delete set null,
  modifie_par uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (concerne or presence <> 'present'),           -- présent et non concerné : pas d'entrée
  check (fin is null or debut is null or fin > debut),
  check (type <> 'avec_eleve' or (cours is not null and length(btrim(cours)) > 0))
);
create index ar_suivi_entrees_eleve_idx  on ar_suivi_entrees(eleve_id, date_intervention);
create index ar_suivi_entrees_groupe_idx on ar_suivi_entrees(groupe_id);
create index ar_suivi_entrees_ecole_idx  on ar_suivi_entrees(ecole_id, date_intervention);
create index ar_suivi_entrees_classe_idx on ar_suivi_entrees(classe_id);
create index ar_suivi_entrees_lot_idx    on ar_suivi_entrees(lot_import_id) where lot_import_id is not null;

create table ar_suivi_entree_accomp (
  id uuid primary key default gen_random_uuid(),
  entree_id uuid not null references ar_suivi_entrees(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  initiales text check (initiales is null or length(initiales) <= 12),
  check (user_id is not null or (initiales is not null and length(btrim(initiales)) > 0))
);
create index ar_suivi_entree_accomp_idx on ar_suivi_entree_accomp(entree_id);

-- ===== Déclencheurs =====
-- security definer : lit auth.users (existence du créateur) et ar_eleves sans dépendre des droits de l'appelant.
create or replace function ar_suivi_entrees_avant_ecriture() returns trigger
language plpgsql security definer set search_path = public as $$
declare f record; aujourdhui date := (now() at time zone 'Europe/Brussels')::date;
begin
  if tg_op = 'INSERT' then
    select e.statut, e.classe_id, c.ecole_id into f
      from ar_eleves e join ar_classes c on c.id = e.classe_id where e.id = new.eleve_id;
    if not found then raise exception 'élève introuvable' using errcode = '23503'; end if;
    if new.classe_id is not null and new.classe_id <> f.classe_id then
      raise exception 'la classe de saisie doit être la classe actuelle de l''élève' using errcode = '23514';
    end if;
    new.classe_id := f.classe_id; new.ecole_id := f.ecole_id; new.statut_eleve := f.statut;
    new.cree_par := coalesce(auth.uid(), new.cree_par);
    new.modifie_par := new.cree_par;
  else
    -- immuables ; classe_id peut seulement passer à null (action de la clé étrangère à la suppression d'une classe)
    if new.eleve_id <> old.eleve_id or new.ecole_id <> old.ecole_id or new.groupe_id <> old.groupe_id
       or new.statut_eleve <> old.statut_eleve
       -- cree_par ne passe à null que si le compte a réellement disparu (action set null) : sinon un auteur effacerait sa trace
       or (new.cree_par is distinct from old.cree_par
           and not (new.cree_par is null and not exists (select 1 from auth.users u where u.id = old.cree_par)))
       or new.lot_import_id is distinct from old.lot_import_id
       or (new.classe_id is distinct from old.classe_id and new.classe_id is not null) then
      raise exception 'champ immuable' using errcode = '23514';
    end if;
    new.modifie_par := coalesce(auth.uid(), new.modifie_par);
    new.updated_at := now();
  end if;
  if new.type = 'avec_eleve' and new.concerne and new.presence <> 'present' then
    raise exception 'un élève absent ou en activité extérieure ne peut pas être concerné (avec l''élève)' using errcode = '23514';
  end if;
  if new.date_intervention > aujourdhui and new.type <> 'pour_eleve' then
    raise exception 'date future refusée (sauf réunion planifiée)' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger ar_suivi_entrees_bw before insert or update on ar_suivi_entrees
  for each row execute function ar_suivi_entrees_avant_ecriture();

revoke execute on function ar_suivi_entrees_avant_ecriture() from public, anon, authenticated, service_role;

-- Messages clairs pour la suppression d'un élève ou d'une classe qui a des entrées (clé étrangère RESTRICT = code 23503).
-- La traduction côté interface se fonde sur ce code et sur le nom de contrainte ar_suivi_entrees_eleve_id_fkey.

-- ===== RLS + GRANT =====
alter table ar_suivi_lots_import   enable row level security;
alter table ar_suivi_entrees       enable row level security;
alter table ar_suivi_entree_accomp enable row level security;

-- service_role retiré : aucun chemin /api ne doit lire ni écrire le suivi.
revoke all on ar_suivi_lots_import, ar_suivi_entrees, ar_suivi_entree_accomp from anon, authenticated, service_role;   -- y compris TRUNCATE par défaut
grant select, insert, update, delete on ar_suivi_lots_import, ar_suivi_entrees, ar_suivi_entree_accomp to authenticated;

create policy ar_suivi_lots_admin on ar_suivi_lots_import for all to authenticated
  using (ar_is_admin()) with check (ar_is_admin());

create policy ar_suivi_entrees_read on ar_suivi_entrees for select to authenticated
  using (ar_suivi_peut_lire_eleve(eleve_id));
create policy ar_suivi_entrees_insert on ar_suivi_entrees for insert to authenticated
  with check (ar_suivi_peut_ecrire_classe(classe_id));       -- classe_id déjà imposé par le déclencheur
-- D-A4 (2026-12-09) : modifier ou supprimer = pouvoir lire l'élève ET écrire dans la classe où l'entrée a été saisie
-- (ou admin, dans une école dont le suivi est actif). L'historique saisi ailleurs reste en lecture seule pour l'agent.
create policy ar_suivi_entrees_update on ar_suivi_entrees for update to authenticated
  using (ar_suivi_peut_lire_eleve(eleve_id)
         and (ar_suivi_peut_ecrire_classe(classe_id) or (ar_is_admin() and ar_suivi_ecole_active(ecole_id))))
  with check (ar_suivi_peut_lire_eleve(eleve_id)
         and (ar_suivi_peut_ecrire_classe(classe_id) or (ar_is_admin() and ar_suivi_ecole_active(ecole_id))));
create policy ar_suivi_entrees_delete on ar_suivi_entrees for delete to authenticated
  using (ar_suivi_peut_lire_eleve(eleve_id)
         and (ar_suivi_peut_ecrire_classe(classe_id) or (ar_is_admin() and ar_suivi_ecole_active(ecole_id))));

-- Les lignes d'accompagnants suivent l'entrée : la sous-requête est elle-même filtrée par la RLS de ar_suivi_entrees.
create policy ar_suivi_ea_all on ar_suivi_entree_accomp for all to authenticated
  using (exists (select 1 from ar_suivi_entrees e where e.id = entree_id))
  with check (exists (select 1 from ar_suivi_entrees e where e.id = entree_id));

commit;
