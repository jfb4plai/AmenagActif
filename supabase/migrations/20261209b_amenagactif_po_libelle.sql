-- AménagActif — correctif du libellé du PO : « Ville de Liège » (hypothèse de la migration 20261209) devient « Commune de Liège »
-- (confirmé par JF le 2026-12-09). À exécuter à la main dans le SQL Editor Supabase. Idempotent.
-- Le déclencheur retrouvait le PO par son libellé : il est réécrit pour le nouveau libellé, sinon une école créée
-- ensuite échouerait (po_id obligatoire).
begin;

update ar_pos set nom = 'Commune de Liège' where nom = 'Ville de Liège';

create or replace function ar_ecoles_po_defaut() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.po_id is null then
    select id into new.po_id from ar_pos where nom = 'Commune de Liège';
  end if;
  return new;
end $$;

commit;

-- Vérifications :
-- select nom from ar_pos;                                   -- « Commune de Liège »
-- select count(*) from ar_ecoles where po_id is null;       -- 0
