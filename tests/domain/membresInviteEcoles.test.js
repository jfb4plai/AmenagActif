// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

process.env.AMENAG_TOKEN_SECRET = 'secret-de-test-au-moins-32-caracteres-xx';

const rec = vi.hoisted(() => ({ upserts: [], ecolesConnues: [], generateLink: 0 }));
const mkDb = () => ({
  auth: {
    getUser: async () => ({ data: { user: { id: 'admin1', email: 'admin@plai.be' } }, error: null }),
    admin: { generateLink: async () => { rec.generateLink += 1; return { data: { user: { id: 'nouveau' } }, error: null }; } },
  },
  from: (table) => ({
    select: () => ({
      eq: () => ({ maybeSingle: async () => ({ data: { role: 'admin' } }) }),
      in: async (_col, ids) => ({ data: rec.ecolesConnues.filter((id) => ids.includes(id)).map((id) => ({ id })), error: null }),
    }),
    upsert: async (rows, opts) => { rec.upserts.push({ table, rows, opts }); return { error: null }; },
  }),
});
vi.mock('../../api/_lib/supabaseAdmin.js', () => ({ supabaseAdmin: () => mkDb() }));
vi.mock('../../api/_lib/email.js', () => ({ envoyerEmail: async () => {} }));

const { default: handler } = await import('../../api/membres.js');

const reponse = () => {
  const r = { statusCode: 0, body: undefined };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
};
const inviter = (body) => { const res = reponse(); return handler({ method: 'POST', headers: { authorization: 'Bearer x' }, body: { action: 'invite', email: 'dir@ecole.be', nom: 'D', ...body } }, res).then(() => res); };

describe('api/membres invite : plusieurs implantations', () => {
  beforeEach(() => { rec.upserts = []; rec.ecolesConnues = ['e1', 'e2', 'e3']; rec.generateLink = 0; });

  it('rattache la personne à toutes les implantations cochées, la première devient l\'école de base', async () => {
    const res = await inviter({ role: 'direction', ecoleIds: ['e2', 'e3', 'e2'] });
    expect(res.statusCode).toBe(200);
    const profil = rec.upserts.find((u) => u.table === 'ar_profils_acces');
    expect(profil.rows.ecole_id).toBe('e2');
    const liens = rec.upserts.find((u) => u.table === 'ar_profils_acces_ecoles');
    expect(liens.rows).toEqual([{ user_id: 'nouveau', ecole_id: 'e2' }, { user_id: 'nouveau', ecole_id: 'e3' }]);
  });

  it('refuse un rôle d\'école sans aucune implantation, avant de créer le compte', async () => {
    const res = await inviter({ role: 'agent_plai', ecoleIds: [] });
    expect(res.statusCode).toBe(400);
    expect(rec.generateLink).toBe(0);
  });

  it('refuse une implantation inconnue, avant de créer le compte', async () => {
    const res = await inviter({ role: 'referent_plai', ecoleIds: ['e1', 'zzz'] });
    expect(res.statusCode).toBe(400);
    expect(rec.generateLink).toBe(0);
  });

  it('accepte encore l\'ancien format ecoleId', async () => {
    const res = await inviter({ role: 'direction', ecoleId: 'e1' });
    expect(res.statusCode).toBe(200);
    expect(rec.upserts.find((u) => u.table === 'ar_profils_acces_ecoles').rows).toEqual([{ user_id: 'nouveau', ecole_id: 'e1' }]);
  });
});
