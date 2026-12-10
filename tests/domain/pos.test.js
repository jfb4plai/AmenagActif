import { describe, it, expect } from 'vitest';
import { normaliserNomPo, cleNomPo, validerNomPo, compterEcolesParPo, poParDefaut } from '../../src/domain/pos.js';

const pos = [{ id: 'p1', nom: 'Commune de Liège' }, { id: 'p2', nom: 'WBE' }];

describe('PO : règles pures', () => {
  it('normalise les espaces', () => {
    expect(normaliserNomPo('  Commune   de  Liège ')).toBe('Commune de Liège');
    expect(normaliserNomPo(null)).toBe('');
  });
  it('compare sans accents ni casse', () => {
    expect(cleNomPo('Commune de Liège')).toBe(cleNomPo(' commune  de LIEGE '));
  });
  it('refuse un nom vide, trop long ou en doublon', () => {
    expect(validerNomPo('   ', pos).ok).toBe(false);
    expect(validerNomPo('x'.repeat(121), pos).ok).toBe(false);
    expect(validerNomPo('commune de liege', pos).erreur).toMatch(/existe déjà/);
  });
  it('accepte un nouveau nom, normalisé', () => {
    expect(validerNomPo('  Ville  de Huy ', pos)).toEqual({ ok: true, nom: 'Ville de Huy' });
  });
  it('un PO renommé n\'est pas comparé à lui-même', () => {
    expect(validerNomPo('Commune de Liège', pos, 'p1').ok).toBe(true);
    expect(validerNomPo('WBE', pos, 'p1').ok).toBe(false);
  });
  it('compte les écoles par PO', () => {
    expect(compterEcolesParPo([{ po_id: 'p1' }, { po_id: 'p1' }, { po_id: 'p2' }])).toEqual({ p1: 2, p2: 1 });
    expect(compterEcolesParPo(undefined)).toEqual({});
  });
  it('propose un PO par défaut seulement s\'il n\'y en a qu\'un', () => {
    expect(poParDefaut([pos[0]])).toBe('p1');
    expect(poParDefaut(pos)).toBe('');
    expect(poParDefaut([])).toBe('');
  });
});

import { trierPos } from '../../src/domain/pos.js';
describe('PO : ordre alphabétique', () => {
  it('trie les huit PO de Liège sans tenir compte des accents', () => {
    const noms = ['Liège', 'Seraing', 'Trooz', 'Sprimont', 'Beyne-Heusay', 'Grâce-Hollogne', 'Chaudfontaine', 'Neupré'].map((n, i) => ({ id: String(i), nom: `Commune de ${n}` }));
    expect(trierPos(noms).map((p) => p.nom.replace('Commune de ', ''))).toEqual(
      ['Beyne-Heusay', 'Chaudfontaine', 'Grâce-Hollogne', 'Liège', 'Neupré', 'Seraing', 'Sprimont', 'Trooz']);
    expect(noms[0].nom).toBe('Commune de Liège');
  });
});
