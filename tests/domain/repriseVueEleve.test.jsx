// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import EtapeEleves from '../../src/components/reprise/EtapeEleves.jsx';

const d = {
  classesSource: [{ id: 'a', nom: '3A', ecole_id: 'e' }, { id: 'b', nom: '3B', ecole_id: 'e' }],
  classesCible: [{ id: 'x', nom: '4A', ecole_id: 'e' }],
  eleves: [{ id: '1', classe_id: 'a', prenom: 'Zoé', initiale_nom: 'A.' }, { id: '2', classe_id: 'b', prenom: 'Amir', initiale_nom: 'B.' }],
  dejaRepris: [],
};

afterEach(cleanup);

describe('Reprise, vue par élève', () => {
  it('liste tous les élèves par prénom avec leur classe actuelle', () => {
    render(<EtapeEleves d={d} ecoleId="e" ecoles={[]} isAdmin={false} mapping={{}} exceptions={{}}
      setExceptions={() => {}} choix={{ 1: { type: 'none' }, 2: { type: 'none' } }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Par élève' }));
    const lignes = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(lignes[0]).toContain('Amir B.de 3B');
    expect(lignes[1]).toContain('Zoé A.de 3A');
  });
});
