-- AménagActif — transfert d'un élève vers une autre implantation (même vers un autre PO) initié par l'école de DÉPART seule.
-- Principe de confidentialité : chacun ne voit que ce qui le concerne. Le référent/la direction de l'implantation de départ
-- déclenche le transfert ; il ne lit ni n'écrit rien dans l'implantation d'arrivée. Après le transfert, l'élève et ses AR
-- (« à confirmer ») apparaissent dans l'implantation d'arrivée, dont le référent les relit.
-- Avant : droit « structure » exigé sur les DEUX implantations (20261003b). Maintenant : sur l'implantation de départ seulement.
-- À exécuter APRÈS 20261003b. Idempotent. Rien d'autre ne change (même signature, mêmes messages d'erreur).
--  * ar_changer_classe_eleve passe en SECURITY DEFINER : la RLS d'écriture de ar_eleves exigerait sinon le droit sur la classe
--    d'arrivée. Le droit est donc contrôlé explicitement dans la fonction (admin, ou référent/direction de l'école de départ).
--  * ar_destinations_transfert : liste minimale des classes d'accueil (id, nom, niveau, implantation) — aucune donnée d'élève,
--    réservée aux comptes qui peuvent éditer la structure d'au moins une école (pas l'agent accompagnant).

begin;

create or replace function ar_destinations_transfert(p_annee uuid)
returns table (id uuid, nom text, niveau text, ecole_id uuid, ecole_nom text)
language sql stable security definer set search_path = public as $$
  select c.id, c.nom::text, c.niveau::text, c.ecole_id, coalesce(nullif(e.implantation_nom, ''), e.nom)::text
  from ar_classes c
  join ar_ecoles e on e.id = c.ecole_id
  where c.annee_id = p_annee
    and e.actif
    and exists (select 1 from ar_ecoles x where x.actif and ar_can_editer_structure_ecole(x.id))
  order by 5, c.nom;
$$;

create or replace function ar_changer_classe_eleve(p_eleve uuid, p_classe_cible uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_src record;
  v_cib record;
  v_conflits text[];
begin
  select c.id, c.nom, c.ecole_id, c.annee_id into v_src
  from ar_eleves e join ar_classes c on c.id = e.classe_id
  where e.id = p_eleve;
  if not found then
    raise exception 'eleve_introuvable' using errcode = 'P0002';
  end if;

  -- Droit sur l'implantation de départ seulement (rien n'est exigé sur celle d'arrivée).
  if not ar_can_editer_structure_ecole(v_src.ecole_id) then
    raise exception 'droit_insuffisant' using errcode = '42501';
  end if;

  select c.id, c.ecole_id, c.annee_id into v_cib
  from ar_classes c join ar_ecoles e on e.id = c.ecole_id
  where c.id = p_classe_cible and e.actif;
  if not found then
    raise exception 'classe_cible_introuvable' using errcode = 'P0002';
  end if;

  if v_src.id = v_cib.id then
    raise exception 'meme_classe' using errcode = 'P0001';
  end if;
  if v_src.annee_id <> v_cib.annee_id then
    raise exception 'annee_differente' using errcode = 'P0001';
  end if;

  select array_agg(c.titre) into v_conflits from ar_conflits_dispositif(p_eleve, p_classe_cible) as c(titre);
  if v_conflits is not null then
    raise exception 'dispositif_incompatible: %', array_to_string(v_conflits, ' | ') using errcode = 'P0001';
  end if;

  update ar_eleves
     set classe_id = p_classe_cible, classe_changee_le = now(), classe_precedente_nom = v_src.nom
   where id = p_eleve;
  update ar_selections          set a_confirmer = true where eleve_id = p_eleve;
  update ar_amenagements_libres set a_confirmer = true where eleve_id = p_eleve;
end $$;

revoke all on function ar_destinations_transfert(uuid)        from public, anon;
revoke all on function ar_changer_classe_eleve(uuid, uuid)    from public, anon;
grant execute on function ar_destinations_transfert(uuid)     to authenticated;
grant execute on function ar_changer_classe_eleve(uuid, uuid) to authenticated;

commit;

-- Vérifications :
--   select proname, prosecdef from pg_proc where proname in ('ar_destinations_transfert', 'ar_changer_classe_eleve');  -- prosecdef = true pour les deux
--   Test réel : en référent de l'école A uniquement, changer un élève vers une classe de l'école B doit réussir ;
--   en référent de l'école B uniquement (élève de A), le même appel doit échouer avec « droit_insuffisant ».
