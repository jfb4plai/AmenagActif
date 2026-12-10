import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase.js';

/**
 * Classes d'accueil possibles pour l'année (nom, niveau, implantation : aucune donnée d'élève) et modes AU des dispositifs
 * des classes que l'utilisateur peut lire (la RLS filtre les modes des autres implantations). Sert de liste de destinations pour « Changer de classe ».
 * Les modes sont filtrés sur pour_toute_la_classe = true (seuls ces modes comptent) et rattachés aux classes côté client :
 * un `.in('classe_id', …)` de plusieurs centaines d'identifiants dépasserait la longueur d'URL de PostgREST.
 */
export function useClassesCibles(anneeId) {
  return useQuery({
    queryKey: ['classes-cibles', anneeId],
    enabled: !!anneeId,
    queryFn: async () => {
      // Liste des classes d'accueil : noms seulement, y compris celles d'implantations que l'on ne lit pas (fonction SQL
      // ar_destinations_transfert, migration 20261210c). Si la migration n'est pas encore passée, repli sur les classes lisibles.
      let classes;
      const dest = await supabase.rpc('ar_destinations_transfert', { p_annee: anneeId });
      if (!dest.error) {
        classes = dest.data;
      } else {
        const { data, error } = await supabase
          .from('ar_classes').select('id, nom, niveau, ecole_id').eq('annee_id', anneeId).order('nom');
        if (error) throw error;
        classes = data;
      }
      const { data: modes, error: em } = await supabase
        .from('ar_classe_dispositifs').select('classe_id, chapitre_id, pour_toute_la_classe').eq('pour_toute_la_classe', true);
      if (em) throw em;
      const ids = new Set(classes.map((c) => c.id));
      return { classes, modes: modes.filter((m) => ids.has(m.classe_id)) };
    },
  });
}
