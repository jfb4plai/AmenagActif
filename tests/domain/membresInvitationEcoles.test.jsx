import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

afterEach(cleanup);

const inviterMutate = vi.fn();
const mutation = () => ({ mutate: vi.fn(), isPending: false, isError: false, isSuccess: false });
vi.mock('../../src/hooks/useMembres.js', () => ({
  useMembres: () => ({ data: [], isLoading: false, error: null }),
  useMembresMutations: () => ({
    inviter: { mutate: inviterMutate, isPending: false, isError: false, isSuccess: false },
    changerRole: mutation(), retirer: mutation(), assignerEcole: mutation(), retirerEcole: mutation(),
  }),
}));
vi.mock('../../src/hooks/useAdmin.js', () => ({
  useEcoles: () => ({ data: [{ id: 'e1', nom: 'Implantation A' }, { id: 'e2', nom: 'Implantation B' }, { id: 'e3', nom: 'Implantation C' }] }),
  useAnneeActive: () => ({ id: 'a1', libelle: '2026-2027', active: true }),
}));
vi.mock('../../src/hooks/useNiveauxEcoles.js', () => ({ useNiveauxEcoles: () => ({ data: [] }) }));

const { default: MembresTab } = await import('../../src/pages/administration/MembresTab.jsx');

function remplir() {
  fireEvent.change(screen.getByLabelText('Adresse e-mail'), { target: { value: 'dir@ecole.be' } });
  fireEvent.change(screen.getByLabelText('Rôle'), { target: { value: 'direction' } });
}

describe('Invitation : cases à cocher des implantations', () => {
  it('envoie toutes les implantations cochées', () => {
    inviterMutate.mockClear();
    render(<MembresTab />);
    remplir();
    fireEvent.click(screen.getByLabelText('Implantation A'));
    fireEvent.click(screen.getByLabelText('Implantation C'));
    fireEvent.click(screen.getByRole('button', { name: 'Inviter' }));
    expect(inviterMutate).toHaveBeenCalledTimes(1);
    expect(inviterMutate.mock.calls[0][0]).toMatchObject({ email: 'dir@ecole.be', role: 'direction', ecoleIds: ['e1', 'e3'] });
  });

  it('refuse d\'inviter un rôle d\'école sans aucune implantation cochée', () => {
    inviterMutate.mockClear();
    render(<MembresTab />);
    remplir();
    fireEvent.click(screen.getByRole('button', { name: 'Inviter' }));
    expect(inviterMutate).not.toHaveBeenCalled();
  });

  it('décocher retire l\'implantation', () => {
    inviterMutate.mockClear();
    render(<MembresTab />);
    remplir();
    fireEvent.click(screen.getByLabelText('Implantation A'));
    fireEvent.click(screen.getByLabelText('Implantation B'));
    fireEvent.click(screen.getByLabelText('Implantation A'));
    fireEvent.click(screen.getByRole('button', { name: 'Inviter' }));
    expect(inviterMutate.mock.calls[0][0].ecoleIds).toEqual(['e2']);
  });
});
