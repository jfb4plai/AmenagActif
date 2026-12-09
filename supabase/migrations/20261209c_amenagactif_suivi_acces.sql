-- AménagActif — suivi des interventions. Accord de JF le 2026-12-09. À exécuter à la main dans le SQL Editor Supabase, dans l'ordre des fichiers (20261209c, d, e). NON rejouable.
-- Exigences : direction et enseignants EXCLUS ; ar_can_read_ecole / ar_can_edit_ecole ne sont jamais utilisées.
-- Aucune vue, aucune publication realtime. Fonctions security definer, search_path figé, exécution retirée à public/anon.
begin;

-- ===== Tables =====
create table ar_suivi_ecoles (
  ecole_id uuid primary key references ar_ecoles(id) on delete cascade,
  actif boolean not null default false,
  active_par uuid references auth.users(id) on delete set null,
  active_le timestamptz
);

create table ar_suivi_listes (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references ar_ecoles(id) on delete cascade,
  genre text not null check (genre in ('cours', 'motif')),
  libelle text not null check (length(btrim(libelle)) between 1 and 80),
  ordre int not null default 0,
  actif boolean not null default true,
  unique (ecole_id, genre, libelle)
);

create table ar_suivi_cours_classe (
  id uuid primary key default gen_random_uuid(),
  classe_id uuid not null references ar_classes(id) on delete cascade,
  libelle text not null check (length(btrim(libelle)) between 1 and 80),
  ordre int not null default 0,
  actif boolean not null default true,
  unique (classe_id, libelle)
);

create table ar_suivi_accompagnants (
  classe_id uuid not null references ar_classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  pose_par uuid references auth.users(id) on delete set null,
  pose_le timestamptz not null default now(),
  primary key (classe_id, user_id)
);
create index ar_suivi_accomp_user_idx on ar_suivi_accompagnants(user_id);

-- ===== Fonctions d'accès =====
-- Membre PLAI (référent ou agent) d'une école. Relit ar_profils_acces à chaque appel : un compte révoqué perd tout accès.
-- DIRECTION VOLONTAIREMENT ABSENTE.
create or replace function ar_suivi_membre(ecole uuid, uid uuid, roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ar_profils_acces p
    where p.user_id = uid and p.role = any (roles)
      and (p.ecole_id = ecole or exists (
        select 1 from ar_profils_acces_ecoles pe where pe.user_id = p.user_id and pe.ecole_id = ecole))
  );
$$;

create or replace function ar_suivi_ecole_active(ecole uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select actif from ar_suivi_ecoles where ecole_id = ecole), false);
$$;

-- Fiche la plus récente de la chaîne eleve_precedent_id (successeur unique : index ar_eleves_precedent_uniq).
create or replace function ar_suivi_eleve_courant(eleve uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with recursive ch(id, prof) as (
    select eleve, 0
    union all
    select e.id, ch.prof + 1 from ch join ar_eleves e on e.eleve_precedent_id = ch.id where ch.prof < 30
  )
  select id from ch order by prof desc limit 1;
$$;

-- Droit sur une CLASSE de l'année active dont le suivi est activé : référent PLAI de l'école, ou agent coché.
create or replace function ar_suivi_acces_classe(classe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ar_classes c
    join ar_annees a on a.id = c.annee_id and a.active
    where c.id = classe
      and ar_suivi_ecole_active(c.ecole_id)
      and (
        ar_suivi_membre(c.ecole_id, auth.uid(), array['referent_plai'])
        or (ar_suivi_membre(c.ecole_id, auth.uid(), array['agent_plai'])
            and exists (select 1 from ar_suivi_accompagnants ac where ac.classe_id = c.id and ac.user_id = auth.uid()))
      )
  );
$$;

-- Lecture du suivi d'un élève : admin ; sinon accès à la classe ACTUELLE de sa fiche courante. Aucune condition de PO.
-- Un élève sans fiche dans l'année active n'est lisible que par l'admin.
create or replace function ar_suivi_peut_lire_eleve(eleve uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select ar_is_admin() or exists (
    select 1 from ar_eleves e
    where e.id = ar_suivi_eleve_courant(eleve) and ar_suivi_acces_classe(e.classe_id)
  );
$$;

create or replace function ar_suivi_peut_ecrire_classe(classe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select ar_suivi_acces_classe(classe)
      or (ar_is_admin() and exists (
            select 1 from ar_classes c join ar_annees a on a.id = c.annee_id and a.active
            where c.id = classe and ar_suivi_ecole_active(c.ecole_id)));
$$;

create or replace function ar_suivi_peut_cocher(classe uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ar_classes c
    where c.id = classe and ar_suivi_ecole_active(c.ecole_id)
      and (ar_is_admin() or ar_suivi_membre(c.ecole_id, auth.uid(), array['referent_plai']))
  );
$$;

-- Accès à l'onglet / à l'école (listes de cours et motifs) : admin ou membre PLAI de l'école active. Pas la direction.
create or replace function ar_suivi_voit_ecole(ecole uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select ar_is_admin() or (ar_suivi_ecole_active(ecole)
         and ar_suivi_membre(ecole, auth.uid(), array['referent_plai', 'agent_plai']));
$$;

-- Le compte à cocher est-il un membre PLAI (agent ou référent) de l'école de la classe ? Refuse si l'appelant ne peut pas cocher.
create or replace function ar_suivi_compte_cochable(classe uuid, uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select ar_suivi_peut_cocher(classe) and exists (
    select 1 from ar_classes c
    where c.id = classe and ar_suivi_membre(c.ecole_id, uid, array['agent_plai', 'referent_plai']));
$$;

revoke execute on function
  ar_suivi_membre(uuid, uuid, text[]), ar_suivi_ecole_active(uuid), ar_suivi_eleve_courant(uuid),
  ar_suivi_acces_classe(uuid), ar_suivi_peut_lire_eleve(uuid), ar_suivi_peut_ecrire_classe(uuid),
  ar_suivi_peut_cocher(uuid), ar_suivi_voit_ecole(uuid), ar_suivi_compte_cochable(uuid, uuid)
  from public, anon;
grant execute on function
  ar_suivi_ecole_active(uuid), ar_suivi_peut_lire_eleve(uuid), ar_suivi_peut_ecrire_classe(uuid),
  ar_suivi_peut_cocher(uuid), ar_suivi_voit_ecole(uuid), ar_suivi_acces_classe(uuid), ar_suivi_compte_cochable(uuid, uuid)
  to authenticated;
-- ar_suivi_membre et ar_suivi_eleve_courant : jamais appelées directement par une politique ni par le client.
-- Les privilèges par défaut de Supabase donnent EXECUTE à authenticated : il faut le retirer explicitement, sinon tout compte
-- pourrait interroger les rôles et écoles de n'importe quel autre compte (membre) ou la fiche courante de n'importe quel élève.
-- Les fonctions security definer qui les appellent s'exécutent avec les droits du propriétaire : aucun droit à donner.
revoke execute on function ar_suivi_membre(uuid, uuid, text[]), ar_suivi_eleve_courant(uuid) from authenticated, service_role;

-- ===== RLS + GRANT =====
alter table ar_suivi_ecoles        enable row level security;
alter table ar_suivi_listes        enable row level security;
alter table ar_suivi_cours_classe  enable row level security;
alter table ar_suivi_accompagnants enable row level security;

-- revoke all aussi pour authenticated : les privilèges par défaut de Supabase peuvent accorder TRUNCATE, REFERENCES, TRIGGER (TRUNCATE ignore la RLS).
revoke all on ar_suivi_ecoles, ar_suivi_listes, ar_suivi_cours_classe, ar_suivi_accompagnants from anon, authenticated, service_role;
grant select, insert, update, delete on ar_suivi_ecoles, ar_suivi_listes, ar_suivi_cours_classe, ar_suivi_accompagnants to authenticated;

-- Interrupteur : lu par l'admin et les membres PLAI (pour afficher le lien) ; écrit par l'admin seul.
create policy ar_suivi_ecoles_read  on ar_suivi_ecoles for select to authenticated
  using (ar_suivi_voit_ecole(ecole_id));
create policy ar_suivi_ecoles_write on ar_suivi_ecoles for all to authenticated
  using (ar_is_admin()) with check (ar_is_admin());

create policy ar_suivi_listes_read  on ar_suivi_listes for select to authenticated using (ar_suivi_voit_ecole(ecole_id));
create policy ar_suivi_listes_write on ar_suivi_listes for all to authenticated
  using (ar_is_admin()) with check (ar_is_admin());

create policy ar_suivi_cours_read  on ar_suivi_cours_classe for select to authenticated using (ar_suivi_peut_ecrire_classe(classe_id));
create policy ar_suivi_cours_write on ar_suivi_cours_classe for all to authenticated
  using (ar_suivi_peut_cocher(classe_id)) with check (ar_suivi_peut_cocher(classe_id));

-- Cases : visibles par qui peut cocher, et par l'agent pour sa propre case. On ne coche qu'un compte PLAI de l'école.
create policy ar_suivi_accomp_read on ar_suivi_accompagnants for select to authenticated
  using (ar_suivi_peut_cocher(classe_id) or user_id = auth.uid());
create policy ar_suivi_accomp_write on ar_suivi_accompagnants for all to authenticated
  using (ar_suivi_peut_cocher(classe_id))
  with check (
    ar_suivi_peut_cocher(classe_id)
    and ar_suivi_compte_cochable(classe_id, user_id)
  );

commit;
