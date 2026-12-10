import { computeFicheEleve } from './ficheEleve.js';

/**
 * Une fiche élève par élève de l'implantation, classes dans l'ordre de la grille, élèves dans l'ordre reçu.
 * grille : résultat de useEcoleGrid ; catalogue : { amenagements, chapitres }.
 * @returns {import('../types.js').FicheEleveVM[]}
 */
export function computeFichesElevesEcole({ ecoleNom, grille, catalogue }) {
  const { classes = [], eleves = [], selectionsAR = [], auClasse = [], libres = [], modesDispositifs = [] } = grille ?? {};
  return classes.flatMap((classe) =>
    eleves
      .filter((e) => e.classe_id === classe.id)
      .map((eleve) => computeFicheEleve({
        eleve,
        classeNom: classe.nom,
        ecoleNom,
        amenagements: catalogue.amenagements,
        chapitres: catalogue.chapitres,
        selectionsAR,
        libres,
        auClasse: auClasse.filter((a) => a.classe_id === classe.id),
        modesDispositifs: modesDispositifs.filter((m) => m.classe_id === classe.id),
      })));
}
