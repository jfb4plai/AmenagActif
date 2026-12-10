// Pouvoirs organisateurs (PO) : règles pures, sans accès base. Le PO sert aux statistiques, jamais aux droits de lecture.
export const LONGUEUR_MAX_PO = 120;

export function normaliserNomPo(nom) {
  return String(nom ?? '').replace(/\s+/g, ' ').trim();
}

/** Clé de comparaison : sans accents ni casse (« Commune de Liège » = « commune de liege »). */
export function cleNomPo(nom) {
  return normaliserNomPo(nom).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** idIgnore : le PO en cours de renommage, qui ne doit pas être comparé à lui-même. */
export function validerNomPo(nom, pos, idIgnore = null) {
  const n = normaliserNomPo(nom);
  if (!n) return { ok: false, erreur: 'Le nom du PO est obligatoire.' };
  if (n.length > LONGUEUR_MAX_PO) return { ok: false, erreur: `Le nom du PO ne peut pas dépasser ${LONGUEUR_MAX_PO} caractères.` };
  if ((pos ?? []).some((p) => p.id !== idIgnore && cleNomPo(p.nom) === cleNomPo(n))) {
    return { ok: false, erreur: 'Un PO de ce nom existe déjà.' };
  }
  return { ok: true, nom: n };
}

/** { [po_id]: nombre d'écoles } */
export function compterEcolesParPo(ecoles) {
  const r = {};
  for (const e of ecoles ?? []) r[e.po_id] = (r[e.po_id] ?? 0) + 1;
  return r;
}

/** PO proposé par défaut à la création d'une école : le seul s'il n'y en a qu'un, sinon aucun (choix obligatoire). */
export function poParDefaut(pos) {
  return (pos ?? []).length === 1 ? pos[0].id : '';
}

/** Ordre alphabétique français (accents et casse ignorés), sans modifier le tableau reçu. */
export function trierPos(pos) {
  return [...(pos ?? [])].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
}
