import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useFicheEleve } from '../hooks/useFicheEleve.js';
import FicheEleveView from '../components/fiche/FicheEleveView.jsx';
import { imprimerFiche, nomPdfFiche, piedFicheEleve } from '../lib/imprimerFiche.js';
import { copierLien, copierPourExcel } from '../lib/copierLien.js';

export default function FicheElevePage() {
  const { eleveId } = useParams();
  const { data: vm, isLoading, error } = useFicheEleve(eleveId);
  const [copie, setCopie] = useState(null); // null | 'riche' | 'texte' | 'echec'
  if (isLoading) return <div className="plai-section">Chargement…</div>;
  if (error) return <div className="plai-section"><p className="plai-error">{error.message}</p></div>;

  // Libellé = nom de l'élève tel qu'encodé (nom complet, à défaut prénom + initiale).
  const libelle = `Fiche AU/AR ${vm.eleveComplet}`;
  async function copier() {
    setCopie(await copierLien(window.location.href, libelle));
  }

  return (
    <div className="plai-section space-y-3">
      <div className="flex flex-wrap items-center gap-3 no-print">
        <button className="plai-btn" onClick={() => imprimerFiche(piedFicheEleve(vm), nomPdfFiche(vm))}>Imprimer / Enregistrer en PDF</button>
        <button className="plai-btn" onClick={copier}>Copier le lien « {libelle} »</button>
        <button className="plai-btn" onClick={async () => setCopie(await copierPourExcel(window.location.href, libelle))}>Copier pour Excel</button>
        <span role="status" className="text-sm">
          {copie === 'excel' && 'Formule copiée : collez-la dans une cellule Excel, elle affichera « ' + libelle + ' » en lien cliquable.'}
          {copie === 'riche' && 'Lien copié : collez-le dans un mail ou un document, il s’affichera sous le nom « ' + libelle + ' ».'}
          {copie === 'texte' && 'Lien copié en texte : « ' + libelle + ' : adresse ». Le nom cliquable n’est pas possible dans ce navigateur.'}
          {copie === 'echec' && <span className="plai-error">Copie impossible. Copiez l’adresse du navigateur.</span>}
        </span>
      </div>
      <p className="text-sm no-print">Le lien ne s’ouvre que pour les personnes connectées de l’école avec un rôle de lecture.</p>
      <FicheEleveView vm={vm} />
    </div>
  );
}
