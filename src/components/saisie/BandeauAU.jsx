import { messageConfirmationRetraitAU } from '../../domain/dispositifs.js';

function normaliser(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/**
 * Aménagements universels : cochés UNE fois par classe (pas par élève).
 * Alimentent le bloc « Aménagements Universels applicables à toute la classe » de la fiche. Affiché en carte, au-dessus
 * de la grille des AR (qui, elle, est par élève). Scopé à la classe
 * sélectionnée dans le flux de saisie.
 */
export default function BandeauAU({ classe, auCatalogue, chapitres, auClasse, onToggle, peutRetirer = true, filtre }) {
  const estCoche = (amId) => auClasse.some((x) => x.amenagement_id === amId);

  const chapOrdre = new Map(chapitres.map((c) => [c.id, c.ordre]));
  const chapCourt = (chapId) => {
    const t = chapitres.find((c) => c.id === chapId)?.titre ?? '';
    return t.replace(/^\d+\.\s*/, '').split(',')[0].trim();
  };
  const auTries = [...auCatalogue].sort(
    (a, b) => (chapOrdre.get(a.chapitre_id) ?? 99) - (chapOrdre.get(b.chapitre_id) ?? 99) || a.ordre - b.ordre
  );
  const nbCoches = auTries.filter((a) => estCoche(a.id)).length;

  // Même recherche par mots-clés que les AR (voir ChapitreAR.jsx) : ne masque pas la carte,
  // seulement les items qui ne correspondent pas — le bloc AU est unique, pas une liste de chapitres.
  const recherche = normaliser(filtre ?? '').trim();
  const enRecherche = recherche.length > 0;
  const auAffiches = enRecherche ? auTries.filter((a) => normaliser(a.libelle).includes(recherche)) : auTries;

  return (
    <section className="plai-card p-4" style={{ borderColor: 'var(--teal)', background: 'rgba(10,147,112,0.05)' }}>
      <h2 className="font-semibold text-teal">Aménagements universels de la classe</h2>
      <p className="text-sm text-[color:var(--text3)] mb-3">
        S'appliquent à <strong>tous les élèves</strong> de la classe. Cochés ici une seule fois — ils forment le bloc « Aménagements Universels applicables à toute la classe » de la fiche.
        Les aménagements <strong>par élève</strong> sont dans les chapitres ci-dessous.
      </p>
      {!peutRetirer && (
        <p className="text-sm bg-orange/10 border border-orange text-[color:var(--text)] rounded p-2 mb-3">
          En tant qu'agent accompagnant, vous pouvez <strong>ajouter</strong> un aménagement universel à cette classe, mais pas en <strong>retirer</strong> un déjà coché
          — cette action est réservée au référent PLAI, à la direction ou à l'administrateur : signalez-le-leur si un retrait est nécessaire.
        </p>
      )}
      <div className="font-medium mb-1">
        {classe.nom} <span className="text-[color:var(--text3)] font-normal">
          — {enRecherche ? `${auAffiches.length} résultat(s)` : `${nbCoches} AU coché(s)`}
        </span>
      </div>
      {enRecherche && auAffiches.length === 0 && (
        <p className="text-sm text-[color:var(--text3)]">Aucun aménagement universel ne correspond.</p>
      )}
      <ul className="space-y-1">
        {auAffiches.map((a) => (
          <li key={a.id}>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={estCoche(a.id)}
                disabled={!peutRetirer && estCoche(a.id)}
                title={!peutRetirer && estCoche(a.id) ? "Retrait réservé au référent PLAI, à la direction ou à l'administrateur" : undefined}
                onChange={(e) => {
                  const actif = e.target.checked;
                  // Décocher un AU de classe touche tous les enseignants : confirmation expliquant les conséquences.
                  if (!actif && !window.confirm(messageConfirmationRetraitAU(a.libelle))) return;
                  onToggle({ classeId: classe.id, amenagementId: a.id, actif });
                }}
              />
              <span>
                {a.libelle}
                {auClasse.find((x) => x.amenagement_id === a.id)?.a_confirmer && <span className="text-xs text-[#9a3412] font-medium"> · à confirmer</span>}
                <span className="text-xs text-[color:var(--text3)]"> · {chapCourt(a.chapitre_id)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
