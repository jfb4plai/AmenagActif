/**
 * Ouvre la boîte d'impression du navigateur. L'utilisateur choisit
 * « Enregistrer au format PDF » ou une imprimante. Le CSS @media print
 * (plai-style.css) masque nav / pied de page / boutons et met la fiche en A4.
 *
 * pied (optionnel) : { gauche, dateEdition } — injecte un @page temporaire qui remplace
 * le pied par défaut (« Page n / N » centré) : gauche = implantation + classe(s),
 * droite = date d'édition + « Page n / N ». Le CSS statique ne peut pas lire ces textes,
 * d'où l'injection au moment d'imprimer (retirée à la fin).
 */
export function imprimerFiche(pied, nomPdf) {
  // nomPdf (optionnel) : le navigateur propose document.title comme nom du fichier PDF ;
  // on le remplace le temps de l'impression, puis on le restaure (afterprint).
  let retirerTitre = () => {};
  if (typeof nomPdf === 'string' && nomPdf) {
    const titreAvant = document.title;
    document.title = nomPdf;
    retirerTitre = () => {
      document.title = titreAvant;
      window.removeEventListener('afterprint', retirerTitre);
    };
    window.addEventListener('afterprint', retirerTitre);
  }
  // appelé aussi comme onClick={imprimerFiche} : l'argument est alors un événement, pas un pied
  if (!pied || typeof pied.gauche !== 'string') {
    window.print();
    return;
  }
  const style = document.createElement('style');
  style.setAttribute('data-pied-fiche', '');
  const base = 'font-family: Arial, sans-serif; font-size: 9pt; color: #555;';
  style.textContent = `@page {
    @bottom-left { content: ${chaineCss(pied.gauche)}; ${base} text-align: left; }
    @bottom-center { content: ""; }
    @bottom-right { content: ${chaineCss(`Édité le ${pied.dateEdition ?? dateEdition()} · Page `)} counter(page) " / " counter(pages); ${base} text-align: right; }
  }`;
  document.head.appendChild(style);
  const retirer = () => {
    style.remove();
    window.removeEventListener('afterprint', retirer);
  };
  window.addEventListener('afterprint', retirer);
  window.print();
}

/** Pied d'une fiche élève : implantation · classe · nom de l'élève tel qu'encodé. */
export function piedFicheEleve(vm) {
  return { gauche: [vm.ecoleNom, vm.classeNom, vm.eleveComplet].filter(Boolean).join(' · '), dateEdition: dateEdition() };
}

/** Date du jour au format jj/mm/aaaa. */
export function dateEdition() {
  return new Date().toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Pied d'une fiche classe ou groupée : implantation · classe(s). */
export function piedFicheClasse(vm) {
  const classes = vm.classesSources?.length ? vm.classesSources.join(', ') : vm.classeNom;
  return { gauche: [vm.ecoleNom, classes].filter(Boolean).join(' · '), dateEdition: dateEdition() };
}

/**
 * Nom du PDF d'une fiche classe ou élève : AménagActif-école-AR-AU-classe(-élève).
 * Le « / » de « AR/AU » est interdit dans un nom de fichier : remplacé par « - ».
 */
export function nomPdfFiche(vm) {
  return nomPdf(vm.ecoleNom, 'AR-AU', vm.classeNom, vm.eleveComplet);
}

/** AménagActif-… : assemble les parties non vides, sans caractère interdit dans un nom de fichier. */
export function nomPdf(...parties) {
  const propre = (s) => String(s ?? '').replace(/[\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  return ['AménagActif', ...parties.map(propre)].filter(Boolean).join('-');
}

/** Littéral de chaîne CSS sûr (guillemets, antislash, retours ligne). */
function chaineCss(s) {
  return `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ')}"`;
}
