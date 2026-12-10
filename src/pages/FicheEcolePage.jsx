import { useState, useEffect } from 'react';
import { useEcoles, useAnnees, useEcoleGrid } from '../hooks/useEcoleGrid.js';
import { useFicheClasse } from '../hooks/useFicheClasse.js';
import FicheClasseView from '../components/fiche/FicheClasseView.jsx';
import { imprimerFiche, nomPdf } from '../lib/imprimerFiche.js';
import FicheEleveView from '../components/fiche/FicheEleveView.jsx';
import { useCatalogueFiche } from '../hooks/useCatalogueFiche.js';
import { computeFichesElevesEcole } from '../domain/projections/fichesElevesEcole.js';
import { dateEdition } from '../lib/imprimerFiche.js';
import { useRole } from '../lib/auth.jsx';

function FicheUneClasse({ classeId, showStatutEleve }) {
  const { data: vm, isLoading, error } = useFicheClasse(classeId);
  if (isLoading) return <p>Chargement de la classe…</p>;
  if (error) return <p className="plai-error">{error.message}</p>;
  return <FicheClasseView vm={vm} showStatutEleve={showStatutEleve} />;
}

export default function FicheEcolePage() {
  const { isAdmin } = useRole();
  const { data: ecoles = [] } = useEcoles();
  const { data: annees = [] } = useAnnees();
  const ecoleUnique = !isAdmin && ecoles.length === 1 ? ecoles[0] : null;
  const [ecoleId, setEcoleId] = useState('');
  const [anneeId, setAnneeId] = useState('');
  const [vue, setVue] = useState('classes'); // 'classes' | 'eleves'

  useEffect(() => {
    if (ecoleUnique && ecoleId !== ecoleUnique.id) setEcoleId(ecoleUnique.id);
  }, [ecoleUnique, ecoleId]);
  useEffect(() => {
    if (anneeId) return;
    const active = annees.find((a) => a.active);
    if (active) setAnneeId(active.id);
  }, [annees, anneeId]);

  const ecoleActive = ecoleUnique?.id || ecoleId;
  const anneeActive = anneeId;
  const { data: grid } = useEcoleGrid(ecoleActive || null, anneeActive || null);
  const classes = grid?.classes ?? [];
  const ecole = ecoleActive ? ecoles.find((x) => x.id === ecoleActive) : null;
  const { data: catalogue, error: erreurCatalogue } = useCatalogueFiche(vue === 'eleves');
  const nomEcole = ecole?.implantation_nom || ecole?.nom || '';
  const fichesEleves = vue === 'eleves' && grid && catalogue
    ? computeFichesElevesEcole({ ecoleNom: nomEcole, grille: grid, catalogue })
    : [];
  const libelleAnnee = annees.find((a) => a.id === anneeActive)?.libelle;

  return (
    <div className="plai-section space-y-3">
      <h1 className="text-xl font-semibold no-print">Fiche — vue école complète</h1>
      <div className="flex gap-3 no-print">
        {!ecoleUnique && (
          <select className="plai-input" value={ecoleId} onChange={(e) => setEcoleId(e.target.value)}>
            <option value="">École…</option>
            {ecoles.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
          </select>
        )}
        <select className="plai-input" value={anneeId} onChange={(e) => setAnneeId(e.target.value)}>
          <option value="">Année…</option>
          {annees.map((a) => <option key={a.id} value={a.id}>{a.libelle}</option>)}
        </select>
        <select className="plai-input" aria-label="Type de fiches" value={vue} onChange={(e) => setVue(e.target.value)}>
          <option value="classes">Fiches de classe</option>
          <option value="eleves">Une fiche par élève</option>
        </select>
        {ecoleActive && anneeActive && vue === 'classes' && <button className="plai-btn" onClick={() => imprimerFiche(null, nomPdf(nomEcole, 'AR-AU', libelleAnnee))}>Imprimer / Enregistrer en PDF</button>}
        {ecoleActive && anneeActive && vue === 'eleves' && (
          <button className="plai-btn" disabled={fichesEleves.length === 0}
            onClick={() => imprimerFiche({ gauche: nomEcole, dateEdition: dateEdition() }, nomPdf(nomEcole, 'fiches-eleves', libelleAnnee))}>
            Imprimer toutes les fiches élèves ({fichesEleves.length})
          </button>
        )}
      </div>
      {vue === 'classes' && ecoleActive && anneeActive && ecole && <p className="font-semibold mb-2">{nomEcole}</p>}
      {vue === 'classes' && ecoleActive && anneeActive && classes.map((c) => <FicheUneClasse key={c.id} classeId={c.id} showStatutEleve />)}
      {vue === 'eleves' && erreurCatalogue && <p className="plai-error">{erreurCatalogue.message}</p>}
      {vue === 'eleves' && ecoleActive && anneeActive && grid && catalogue && fichesEleves.length === 0 && <p className="plai-empty no-print">Aucun élève dans cette implantation pour cette année.</p>}
      {fichesEleves.map((vm, i) => (
        <div key={i} className="fiche" style={i > 0 ? { breakBefore: 'page' } : undefined}><FicheEleveView vm={vm} /></div>
      ))}
    </div>
  );
}
