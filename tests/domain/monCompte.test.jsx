import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

afterEach(cleanup);

const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), updateUser: vi.fn() }));
vi.mock('../../src/lib/supabase.js', () => ({ supabase: { auth } }));
vi.mock('../../src/lib/auth.jsx', () => ({ useAuth: () => ({ session: { user: { email: 'jean@ecole.be' } }, ready: true }) }));

const { default: MonCompte } = await import('../../src/pages/MonCompte.jsx');

const saisir = (ancien, nouveau, confirmation) => {
  fireEvent.change(screen.getByLabelText('Mot de passe actuel'), { target: { value: ancien } });
  fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), { target: { value: nouveau } });
  fireEvent.change(screen.getByLabelText('Confirmer le nouveau mot de passe'), { target: { value: confirmation } });
  fireEvent.click(screen.getByRole('button', { name: 'Changer le mot de passe' }));
};

describe('Mon compte : changer son mot de passe', () => {
  beforeEach(() => { auth.signInWithPassword.mockReset(); auth.updateUser.mockReset(); });

  it('vérifie l\'ancien mot de passe puis enregistre le nouveau', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    auth.updateUser.mockResolvedValue({ error: null });
    render(<MonCompte />);
    saisir('ancienMdp1', 'nouveauMdp2', 'nouveauMdp2');
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Mot de passe changé/));
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'jean@ecole.be', password: 'ancienMdp1' });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'nouveauMdp2' });
  });

  it('ancien mot de passe faux : rien n\'est modifié', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    render(<MonCompte />);
    saisir('faux', 'nouveauMdp2', 'nouveauMdp2');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/ancien mot de passe est incorrect/));
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('confirmation différente : aucun appel réseau', () => {
    render(<MonCompte />);
    saisir('ancienMdp1', 'nouveauMdp2', 'autreChose9');
    expect(screen.getByRole('alert').textContent).toMatch(/diffèrent/);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});
