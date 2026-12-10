import { useState } from 'react';
import { useEcolesAdmin, usePos, useAdminMutations } from '../../hooks/useAdmin.js';
import { validerNomPo, compterEcolesParPo, LONGUEUR_MAX_PO } from '../../domain/pos.js';

// Gestion des PO : liste, ajout, renommage. Pas de suppression (un PO rattaché à des écoles ou à des statistiques ne se supprime pas).
export default function PosSection() {
  const { data: pos = [] } = usePos();
  const { data: ecoles = [] } = useEcolesAdmin();
  const { ajouterPo, renommerPo } = useAdminMutations();
  const [nom, setNom] = useState('');
  const [erreur, setErreur] = useState('');
  const nb = compterEcolesParPo(ecoles);

  const ajouter = (e) => {
    e.preventDefault();
    const v = validerNomPo(nom, pos);
    if (!v.ok) { setErreur(v.erreur); return; }
    setErreur('');
    ajouterPo.mutate(v.nom, { onSuccess: () => setNom(''), onError: (er) => setErreur(er.message) });
  };

  const renommer = (po, valeur, champ) => {
    const v = validerNomPo(valeur, pos, po.id);
    if (!v.ok) { setErreur(v.erreur); champ.value = po.nom; return; }
    if (v.nom === po.nom) { setErreur(''); return; }
    setErreur('');
    renommerPo.mutate({ id: po.id, nom: v.nom }, { onError: (er) => { setErreur(er.message); champ.value = po.nom; } });
  };

  return (
    <section className="space-y-3" aria-labelledby="titre-pos">
      <h2 id="titre-pos" className="font-semibold">Pouvoirs organisateurs (PO)</h2>
      <p className="text-sm text-[color:var(--text3)]">
        Chaque école relève d'un PO. Le PO sert aux statistiques anonymisées livrées à chaque PO, jamais aux droits d'accès :
        les accès ne changent pas selon le PO. Un PO ne se supprime pas ; il peut être renommé.
      </p>
      <form className="flex flex-wrap gap-2 items-end" onSubmit={ajouter}>
        <label className="text-sm">Nom du nouveau PO
          <input className="plai-input block" placeholder="Fédération Wallonie-Bruxelles (WBE)" maxLength={LONGUEUR_MAX_PO}
            value={nom} onChange={(e) => setNom(e.target.value)} aria-describedby="aide-po" />
        </label>
        <button className="plai-btn" type="submit" disabled={!nom.trim()}>Ajouter le PO</button>
        <p id="aide-po" className="text-xs text-[color:var(--text3)] w-full">
          À ajouter avant de créer ou de rattacher une école de ce PO. Écrivez le nom tel qu'il apparaîtra dans les statistiques.
        </p>
      </form>
      {erreur && <p role="alert" className="text-sm text-red-700">{erreur}</p>}
      <ul className="divide-y divide-[color:var(--border)] border border-[color:var(--border)] rounded">
        {pos.map((p) => (
          <li key={p.id} className="flex items-center justify-between px-3 py-2 gap-3">
            <input className="plai-input flex-1" aria-label={`Nom du PO ${p.nom}`} defaultValue={p.nom} maxLength={LONGUEUR_MAX_PO}
              onBlur={(ev) => renommer(p, ev.target.value, ev.target)} />
            <span className="text-xs text-[color:var(--text3)]">{nb[p.id] ?? 0} école{(nb[p.id] ?? 0) > 1 ? 's' : ''}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
