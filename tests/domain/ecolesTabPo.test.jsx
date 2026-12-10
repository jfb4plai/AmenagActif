import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';

afterEach(cleanup);

const ajouterPo = { mutate: vi.fn() };
const renommerPo = { mutate: vi.fn() };
const ajouterEcole = { mutate: vi.fn() };
const majEcole = { mutate: vi.fn() };
let pos;
vi.mock('../../src/hooks/useAdmin.js', () => ({
  usePos: () => ({ data: pos }),
  useEcolesAdmin: () => ({ data: [
    { id: 'e1', nom: 'École test', implantation: null, implantation_nom: null, actif: true, po_id: 'p1' },
    { id: 'e2', nom: 'Autre école', implantation: null, implantation_nom: null, actif: true, po_id: 'p1' },
  ] }),
  useAdminMutations: () => ({ ajouterPo, renommerPo, ajouterEcole, majEcole }),
}));

const { default: EcolesTab } = await import('../../src/pages/administration/EcolesTab.jsx');

beforeEach(() => {
  pos = [{ id: 'p1', nom: 'Commune de Liège' }];
  [ajouterPo, renommerPo, ajouterEcole, majEcole].forEach((m) => m.mutate.mockClear());
});

describe('Écoles : gestion des PO', () => {
  it('affiche les PO avec leur nombre d\'écoles et précise que le PO ne touche pas aux droits', () => {
    render(<EcolesTab />);
    expect(screen.getByText('Pouvoirs organisateurs (PO)')).toBeTruthy();
    expect(screen.getByText('2 écoles')).toBeTruthy();
    expect(screen.getByText(/jamais aux droits d'accès/)).toBeTruthy();
  });

  it('refuse un PO en doublon (sans accents ni casse) et n\'appelle pas la base', () => {
    render(<EcolesTab />);
    fireEvent.change(screen.getByLabelText('Nom du nouveau PO'), { target: { value: 'commune de liege' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le PO' }));
    expect(screen.getByRole('alert').textContent).toMatch(/existe déjà/);
    expect(ajouterPo.mutate).not.toHaveBeenCalled();
  });

  it('ajoute un PO normalisé', () => {
    render(<EcolesTab />);
    fireEvent.change(screen.getByLabelText('Nom du nouveau PO'), { target: { value: '  WBE  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter le PO' }));
    expect(ajouterPo.mutate.mock.calls[0][0]).toBe('WBE');
  });

  it('renomme un PO au départ du champ', () => {
    render(<EcolesTab />);
    const champ = screen.getByLabelText('Nom du PO Commune de Liège');
    fireEvent.change(champ, { target: { value: 'Ville de Liège' } });
    fireEvent.blur(champ);
    expect(renommerPo.mutate.mock.calls[0][0]).toEqual({ id: 'p1', nom: 'Ville de Liège' });
  });

  it('un seul PO : il est présélectionné et l\'école est créée avec lui', () => {
    render(<EcolesTab />);
    fireEvent.change(screen.getByLabelText(/^Nom$/), { target: { value: 'Nouvelle école' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(ajouterEcole.mutate.mock.calls[0][0]).toMatchObject({ nom: 'Nouvelle école', poId: 'p1' });
  });

  it('plusieurs PO : le choix est obligatoire avant d\'ajouter une école', () => {
    pos = [{ id: 'p1', nom: 'Commune de Liège' }, { id: 'p2', nom: 'WBE' }];
    render(<EcolesTab />);
    fireEvent.change(screen.getByLabelText(/^Nom$/), { target: { value: 'Nouvelle école' } });
    expect(screen.getByRole('button', { name: 'Ajouter' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('PO'), { target: { value: 'p2' } });
    expect(screen.getByRole('button', { name: 'Ajouter' }).disabled).toBe(false);
  });

  it('change le PO d\'une école existante', () => {
    pos = [{ id: 'p1', nom: 'Commune de Liège' }, { id: 'p2', nom: 'WBE' }];
    render(<EcolesTab />);
    fireEvent.change(screen.getByLabelText('PO de École test'), { target: { value: 'p2' } });
    expect(majEcole.mutate.mock.calls[0][0]).toEqual({ id: 'e1', poId: 'p2' });
  });
});
