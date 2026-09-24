// Convertit docs/explications-amenagements-brouillon.md en migration SQL.
// Clé de jointure : (ordre du chapitre, ordre de l'aménagement) ET libellé identique,
// pour ne pas écraser une ligne déplacée ou renommée depuis l'écran d'administration.
// Usage : node scripts/explications-md-vers-sql.mjs > supabase/migrations/AAAAMMJJ_amenagactif_explications_seed.sql
import { readFileSync } from 'node:fs';

const md = readFileSync(new URL('../docs/explications-amenagements-brouillon.md', import.meta.url), 'utf8');
const seed = readFileSync(new URL('../supabase/seed/seed_catalogue.sql', import.meta.url), 'utf8');
// Libellés exacts du seed (apostrophes typographiques, etc.) indexés par « chapitre.ordre ».
const libellesSeed = new Map();
for (const r of seed.matchAll(/insert into ar_amenagements \(chapitre_id, ordre, libelle, type\) select id, (\d+), '((?:[^']|'')*)', '(AU|AR)' from ar_chapitres where ordre = (\d+)/g)) {
  libellesSeed.set(`${r[4]}.${r[1]}`, { libelle: r[2].replace(/''/g, "'"), type: r[3] });
}
const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const q = (s) => `'${s.replace(/'/g, "''")}'`;
const blocs = md.split(/^### /m).slice(1);
const out = ['-- Généré par scripts/explications-md-vers-sql.mjs — ne pas éditer à la main', 'begin;'];
let n = 0;
for (const b of blocs) {
  const [titre, ...reste] = b.split('\n');
  const m = titre.match(/^(\d+)\.(\d+) · (AU|AR) · (.+)$/);
  if (!m) throw new Error(`Titre illisible : ${titre}`);
  const ref = libellesSeed.get(`${m[1]}.${m[2]}`);
  if (!ref || ref.type !== m[3] || norm(ref.libelle) !== norm(m[4])) throw new Error(`Titre différent du seed : ${titre}`);
  const texte = reste.join('\n').split(/\n---/)[0].trim().replace(/\s*\n\s*/g, ' ');
  if (!texte) throw new Error(`Explication vide : ${titre}`);
  out.push(
    `update ar_amenagements a set explication = ${q(texte)} from ar_chapitres c ` +
    `where c.id = a.chapitre_id and c.ordre = ${m[1]} and a.ordre = ${m[2]} and a.libelle = ${q(ref.libelle)};`
  );
  n++;
}
out.push('commit;', `-- ${n} explications`);
console.log(out.join('\n'));
