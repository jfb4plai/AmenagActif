import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase.js';

/** Catalogue AU/AR (aménagements + chapitres) nécessaire pour projeter des fiches élèves en lot. */
export function useCatalogueFiche(enabled = true) {
  return useQuery({
    queryKey: ['catalogue-fiche'],
    enabled,
    queryFn: async () => {
      const [cat, chap] = await Promise.all([
        supabase.from('ar_amenagements').select('id, chapitre_id, ordre, libelle, type'),
        supabase.from('ar_chapitres').select('id, ordre, titre, est_dispositif').order('ordre'),
      ]);
      if (cat.error) throw cat.error;
      if (chap.error) throw chap.error;
      return { amenagements: cat.data, chapitres: chap.data };
    },
  });
}
