import { describe, it, expect } from 'vitest';
import { computeFichesElevesEcole } from '../../src/domain/projections/fichesElevesEcole.js';
import * as f from '../../src/test/fixtures/sample.js';

const catalogue = { amenagements: f.amenagements, chapitres: f.chapitres };

describe('computeFichesElevesEcole', () => {
  it('produit une fiche par élève, avec la classe et l\'implantation', () => {
    const grille = {
      classes: [{ id: 'cl-5la', nom: '5LA' }, { id: 'cl-3tp', nom: '3TP' }],
      eleves: [...f.eleves, { id: 'e4', classe_id: 'cl-3tp', prenom: 'Noah', initiale_nom: 'P', commentaire: '', statut: 'PAR' }],
      selectionsAR: f.selectionsAR, auClasse: f.auClasse, libres: f.libres, modesDispositifs: [],
    };
    const fiches = computeFichesElevesEcole({ ecoleNom: 'Implantation X', grille, catalogue });
    expect(fiches.map((v) => v.eleve)).toEqual(['Emilie D.', 'Karim B.', 'Lea M.', 'Noah P.']);
    expect(fiches.map((v) => v.classeNom)).toEqual(['5LA', '5LA', '5LA', '3TP']);
    expect(fiches.every((v) => v.ecoleNom === 'Implantation X')).toBe(true);
  });

  it('applique les AU de la classe de l\'élève seulement', () => {
    const grille = {
      classes: [{ id: 'cl-5la', nom: '5LA' }, { id: 'cl-3tp', nom: '3TP' }],
      eleves: [f.eleves[0], { id: 'e4', classe_id: 'cl-3tp', prenom: 'Noah', initiale_nom: 'P', commentaire: '', statut: 'PAR' }],
      selectionsAR: [], auClasse: f.auClasse, libres: [], modesDispositifs: [],
    };
    const [emilie, noah] = computeFichesElevesEcole({ ecoleNom: 'X', grille, catalogue });
    expect(emilie.pourTous.map((a) => a.libelle)).toEqual(['Mise en page']);
    expect(noah.pourTous).toEqual([]);
  });

  it('école sans classe ni élève : aucune fiche', () => {
    expect(computeFichesElevesEcole({ ecoleNom: 'X', grille: { classes: [], eleves: [] }, catalogue })).toEqual([]);
    expect(computeFichesElevesEcole({ ecoleNom: 'X', grille: undefined, catalogue })).toEqual([]);
  });
});
