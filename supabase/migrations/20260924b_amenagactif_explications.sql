-- Explication pédagogique par aménagement (affichée à la demande dans le catalogue public).
-- Colonnes nullables : les aménagements existants n'en ont pas tant que le texte n'est pas relu.
-- RLS/GRANT inchangés : la politique ar_ref_write_amgt (ar_is_plai()) couvre déjà toute la table.
alter table ar_amenagements
  add column if not exists explication text,
  add column if not exists explication_refs text;

comment on column ar_amenagements.explication is
  'Pourquoi cet aménagement aide (mécanisme, sans étiquette diagnostique). Non exhaustif.';
comment on column ar_amenagements.explication_refs is
  'Références scientifiques (une par ligne), vérifiées dans le corpus RISS. Optionnel.';
