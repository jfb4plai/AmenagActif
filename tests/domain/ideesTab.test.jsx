import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import IdeesTab, { construireDocument } from '../../src/pages/administration/IdeesTab.jsx';

afterEach(cleanup);

const rendre = (chemin = '/administration/idees') => render(
  <MemoryRouter initialEntries={[chemin]}><IdeesTab /></MemoryRouter>,
);

describe('Idées de développement futur', () => {
  it('affiche le chapitre et charge la proposition dans un cadre isolé', async () => {
    rendre();
    expect(screen.getByText('Idées de développement futur')).toBeTruthy();
    expect(screen.getByText('Suivi des interventions')).toBeTruthy();
    const cadre = await screen.findByTitle('Suivi des interventions : Proposition et logigrammes');
    expect(cadre.getAttribute('sandbox')).toBe('allow-scripts');
    expect(cadre.getAttribute('sandbox')).not.toContain('allow-same-origin');
    expect(cadre.getAttribute('srcdoc')).toContain('Les parcours, schéma par schéma');
    expect(cadre.getAttribute('srcdoc')).not.toContain('claude.ai/artifact');
  });

  it('ouvre la maquette par l\'adresse et par le bouton', async () => {
    rendre('/administration/idees?vue=maquette');
    const cadre = await screen.findByTitle('Suivi des interventions : Maquette cliquable');
    expect(cadre.getAttribute('srcdoc')).toContain('Maquette : données fictives');
    expect(screen.getByRole('button', { name: 'Maquette cliquable' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Proposition et logigrammes' }));
    expect(await screen.findByTitle('Suivi des interventions : Proposition et logigrammes')).toBeTruthy();
  });

  it('construit un document complet en thème clair', () => {
    const doc = construireDocument('<title>x</title><main>y</main>');
    expect(doc.startsWith('<!doctype html><html lang="fr" data-theme="light">')).toBe(true);
    expect(doc).toContain('<main>y</main>');
    expect(doc.endsWith('</html>')).toBe(true);
  });
});
