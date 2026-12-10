-- AménagActif — liste des PO du Pôle de Liège (donnée par JF le 2026-12-10). Ajoute les PO manquants ; ne supprime ni ne renomme rien.
-- À exécuter à la main dans le SQL Editor Supabase. Idempotent. « Commune de Liège » existe déjà (migration 20261209b).
-- Les écoles existantes restent rattachées à Liège ; le PO de chaque autre école se choisit dans Administration > Écoles.
begin;

insert into ar_pos (nom) values
  ('Commune de Beyne-Heusay'),
  ('Commune de Chaudfontaine'),
  ('Commune de Grâce-Hollogne'),
  ('Commune de Liège'),
  ('Commune de Neupré'),
  ('Commune de Seraing'),
  ('Commune de Sprimont'),
  ('Commune de Trooz')
on conflict (nom) do nothing;

commit;

-- Vérification : 8 lignes
-- select nom from ar_pos order by nom;
