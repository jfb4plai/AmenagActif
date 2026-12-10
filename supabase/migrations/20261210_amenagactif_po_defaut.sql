-- AménagActif — le PO par défaut d'une école ne dépend plus du libellé « Commune de Liège ».
-- Avant : le déclencheur retrouvait le PO par son nom (un renommage depuis l'écran des PO aurait cassé la création d'école).
-- Après : s'il n'existe qu'un seul PO, il est utilisé ; sinon la création sans po_id est refusée avec un message clair.
-- L'application envoie toujours po_id (choix obligatoire dans l'écran Écoles). À exécuter à la main dans le SQL Editor. Idempotent.
begin;

create or replace function ar_ecoles_po_defaut() returns trigger
language plpgsql set search_path = public as $$
declare n int;
begin
  if new.po_id is null then
    select count(*) into n from ar_pos;
    if n = 1 then
      select id into new.po_id from ar_pos;
    else
      raise exception 'po_id obligatoire : plusieurs PO existent, choisir le PO de l''école' using errcode = '23502';
    end if;
  end if;
  return new;
end $$;

commit;
