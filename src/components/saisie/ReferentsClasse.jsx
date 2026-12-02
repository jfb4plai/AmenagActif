import { useState } from 'react';
import { useEquipeEcole } from '../../hooks/useAdmin.js';

const ROLES_PROPOSES = ['referent_plai', 'agent_plai', 'admin']; // pas la direction : elle figure dans la colonne PAR
const LIBELLE_ROLE = { referent_plai: 'Référent PLAI', agent_plai: 'Agent accompagnant', admin: 'Administrateur' };

const versListe = (texte) => (texte ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** Choix multiple des référents PLAI d'une classe parmi l'équipe de l'école.
 * Stockage inchangé : une chaîne « Mona, Julie » dans ar_classes.referent_plai_nom
 * (la fiche la découpe sur la virgule, voir domain/projections/ficheClasse.js). */
export default function ReferentsClasse({ classe, ecoleId, onChange }) {
  const { data: equipe = [], isLoading, error } = useEquipeEcole(ecoleId);
  const [choisis, setChoisis] = useState(() => versListe(classe.referent_plai_nom));

  const propositions = [...new Set(
    equipe.filter((p) => ROLES_PROPOSES.includes(p.role) && p.nom?.trim()).map((p) => p.nom.trim()),
  )].sort((a, b) => a.localeCompare(b, 'fr'));
  const roleDe = (nom) => LIBELLE_ROLE[equipe.find((p) => p.nom?.trim() === nom)?.role] ?? '';
  // Noms déjà saisis à la main avant ce choix : conservés, signalés, décochables.
  const horsListe = choisis.filter((n) => !propositions.includes(n));

  const enregistrer = (suite) => {
    setChoisis(suite);
    onChange(suite.join(', '));
  };
  const basculer = (nom) => enregistrer(choisis.includes(nom) ? choisis.filter((n) => n !== nom) : [...choisis, nom]);

  // Équipe illisible ou vide (droits, école sans comptes) : on garde la saisie libre plutôt que de bloquer.
  const resume = choisis.length ? choisis.join(', ') : 'Choisir dans l\'équipe de l\'école…';
  return (
    <details className="relative">
      <summary id="referent-plai-classe" className="plai-input w-full cursor-pointer list-none flex items-center justify-between gap-2">
        <span className={choisis.length ? '' : 'text-[color:var(--text3)]'}>{isLoading ? 'Chargement…' : resume}</span>
        <span aria-hidden="true">▾</span>
      </summary>
      <ul className="absolute z-40 mt-1 w-full bg-white border border-[color:var(--border)] rounded shadow-lg p-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-2">
        {error && <li className="col-span-full p-2 text-sm plai-error">Équipe de l'école illisible : {error.message}</li>}
        {!isLoading && !error && propositions.length === 0 && (
          <li className="col-span-full p-2 text-sm text-[color:var(--text2)]">
            Aucun référent PLAI ni agent accompagnant n'est rattaché à cette école. Rattachez des comptes à l'école (page Administration, ou « Mon école »), puis revenez ici.
          </li>
        )}
        {[...horsListe, ...propositions].map((nom) => {
          const estHorsListe = horsListe.includes(nom);
          return (
            <li key={nom}>
              <label className="flex items-center gap-2 p-2 rounded hover:bg-[color:var(--bg)] cursor-pointer text-base">
                <input type="checkbox" checked={choisis.includes(nom)} onChange={() => basculer(nom)} />
                <span>{nom}</span>
                <span className="text-xs text-[color:var(--text3)]">
                  {estHorsListe ? 'saisi à la main, absent de l\'équipe' : roleDe(nom)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
