import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase.js';
import { trierPos } from '../domain/pos.js';

export function useEcoles() {
  return useQuery({
    queryKey: ['ecoles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ar_ecoles').select('id, nom, implantation, implantation_nom').eq('actif', true).order('nom');
      if (error) throw error;
      return data;
    },
  });
}

/** Toutes les écoles, actives et désactivées — réservé à l'écran admin (SectionEcoles). */
export function useEcolesAdmin() {
  return useQuery({
    queryKey: ['ecoles-admin'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ar_ecoles').select('id, nom, implantation, implantation_nom, actif, po_id').order('nom');
      if (error) throw error;
      return data;
    },
  });
}

/** PO (pouvoirs organisateurs) : lecture pour tout compte connecté, écriture admin (RLS). */
export function usePos() {
  return useQuery({
    queryKey: ['pos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ar_pos').select('id, nom');
      if (error) throw error;
      return trierPos(data);
    },
  });
}

export function useAnnees() {
  return useQuery({
    queryKey: ['annees'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ar_annees').select('id, libelle, active').order('libelle', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

/** Charge tout ce qu'il faut pour la grille d'une école/année. */
export function useEcoleGrid(ecoleId, anneeId) {
  return useQuery({
    queryKey: ['grille', ecoleId, anneeId],
    enabled: !!ecoleId && !!anneeId,
    queryFn: async () => {
      const { data: classes, error: ec } = await supabase
        .from('ar_classes').select('id, nom, niveau, referent_plai_nom, commentaire, commentaire_modifie_le').eq('ecole_id', ecoleId).eq('annee_id', anneeId).order('nom');
      if (ec) throw ec;
      const classeIds = classes.map((c) => c.id);
      if (classeIds.length === 0) return { classes, eleves: [], selectionsAR: [], auClasse: [], libres: [], modesDispositifs: [] };

      const { data: eleves, error: ee } = await supabase
        .from('ar_eleves').select('id, classe_id, prenom, nom_famille, initiale_nom, commentaire, statut, classe_changee_le, classe_precedente_nom').in('classe_id', classeIds).order('prenom');
      if (ee) throw ee;
      const eleveIds = eleves.map((e) => e.id);

      const [{ data: auClasse, error: e1 }, sel, lib, modes] = await Promise.all([
        supabase.from('ar_amenagements_classe').select('classe_id, amenagement_id, cree_le, a_confirmer').in('classe_id', classeIds),
        eleveIds.length
          ? supabase.from('ar_selections').select('eleve_id, amenagement_id, cree_le, a_confirmer').in('eleve_id', eleveIds)
          : Promise.resolve({ data: [], error: null }),
        eleveIds.length
          ? supabase.from('ar_amenagements_libres').select('id, eleve_id, chapitre_id, texte, a_confirmer').in('eleve_id', eleveIds)
          : Promise.resolve({ data: [], error: null }),
        supabase.from('ar_classe_dispositifs').select('classe_id, chapitre_id, pour_toute_la_classe').in('classe_id', classeIds),
      ]);
      if (e1) throw e1;
      if (sel.error) throw sel.error;
      if (lib.error) throw lib.error;
      if (modes.error) throw modes.error;

      return { classes, eleves, selectionsAR: sel.data, auClasse, libres: lib.data, modesDispositifs: modes.data };
    },
  });
}
