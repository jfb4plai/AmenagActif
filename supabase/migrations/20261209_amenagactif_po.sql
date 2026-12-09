-- AménagActif — notion de PO (statistiques par PO seulement, jamais les droits de lecture). Accord de JF le 2026-12-09.
-- À exécuter à la main dans le SQL Editor Supabase. Idempotent. Libellé du PO à confirmer (modifiable ensuite : update ar_pos set nom = ...).
begin;

create table if not exists ar_pos (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique check (length(nom) between 1 and 120),
  created_at timestamptz not null default now()
);

alter table ar_pos enable row level security;
revoke all on ar_pos from anon;
grant select on ar_pos to authenticated;
grant insert, update, delete on ar_pos to authenticated;   -- filtré par les politiques (admin seul)
grant select, insert, update, delete on ar_pos to service_role;

create policy ar_pos_read  on ar_pos for select to authenticated using (true);
create policy ar_pos_write on ar_pos for all    to authenticated using (ar_is_admin()) with check (ar_is_admin());

insert into ar_pos (nom) values ('Ville de Liège') on conflict (nom) do nothing;   -- A CONFIRMER : libellé exact du PO

alter table ar_ecoles add column if not exists po_id uuid references ar_pos(id) on delete restrict;

-- Les écoles existantes sont toutes du PO de Liège (secondaire). Les écoles créées ensuite sans po_id
-- reçoivent ce PO par défaut (déclencheur) : le code existant de création d'école ne casse pas.
update ar_ecoles set po_id = (select id from ar_pos where nom = 'Ville de Liège') where po_id is null;

create or replace function ar_ecoles_po_defaut() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.po_id is null then
    select id into new.po_id from ar_pos where nom = 'Ville de Liège';
  end if;
  return new;
end $$;
drop trigger if exists ar_ecoles_po_defaut_tg on ar_ecoles;
create trigger ar_ecoles_po_defaut_tg before insert on ar_ecoles for each row execute function ar_ecoles_po_defaut();

alter table ar_ecoles alter column po_id set not null;
create index if not exists ar_ecoles_po_idx on ar_ecoles(po_id);

commit;

-- Vérifications :
-- select count(*) from ar_ecoles where po_id is null;                 -- 0
-- select e.nom, p.nom from ar_ecoles e join ar_pos p on p.id = e.po_id;
