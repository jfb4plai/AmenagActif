import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

// Idées de développement futur : pages HTML autonomes, lues dans un cadre isolé (iframe sandbox, sans accès à la session ni à Supabase).
// Les fichiers de src/idees/ sont des copies de docs/maquettes/ (la proposition perd son lien externe vers la maquette).
// Chargées à la demande (import dynamique) : le texte n'est téléchargé que lorsqu'un administrateur ouvre l'onglet.
const IDEES = [
  {
    id: 'suivi-interventions',
    titre: 'Suivi des interventions',
    resume: "Remplacer la fiche Excel de suivi des élèves par classe par une saisie dans AménagActif : élèves cochés, présence, historique conservé par élève, document de réunion, export pseudonymisé, statistiques anonymisées par PO. Proposition révisée le 9 décembre 2026.",
    vues: [
      { id: 'proposition', libelle: 'Proposition et logigrammes', auto: true, charger: () => import('../../idees/suivi-interventions/proposition.html?raw') },
      { id: 'maquette', libelle: 'Maquette cliquable', auto: false, charger: () => import('../../idees/suivi-interventions/maquette.html?raw') },
    ],
  },
];

// Force le thème clair (la page hôte est claire) et ajoute le doctype ; la hauteur est envoyée au parent par postMessage.
export function construireDocument(html) {
  const entete = '<!doctype html><html lang="fr" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
  const sonde = '<script>new ResizeObserver(function(){parent.postMessage({idees:"hauteur",h:document.documentElement.scrollHeight},"*")}).observe(document.documentElement)</script>';
  return `${entete}${html}${sonde}</html>`;
}

function Cadre({ idee, vue }) {
  const [html, setHtml] = useState(null);
  const [erreur, setErreur] = useState(false);
  const [hauteur, setHauteur] = useState(700);
  const ref = useRef(null);

  useEffect(() => {
    let actif = true;
    setHtml(null);
    setErreur(false);
    vue.charger().then((m) => { if (actif) setHtml(m.default); }, () => { if (actif) setErreur(true); });
    return () => { actif = false; };
  }, [vue]);

  useEffect(() => {
    if (!vue.auto) return undefined;
    const ecouter = (ev) => {
      if (ev.source !== ref.current?.contentWindow) return;
      if (ev.data?.idees === 'hauteur' && Number.isFinite(ev.data.h)) setHauteur(Math.max(400, Math.ceil(ev.data.h) + 8));
    };
    window.addEventListener('message', ecouter);
    return () => window.removeEventListener('message', ecouter);
  }, [vue]);

  if (erreur) return <p className="plai-error">Chargement impossible, réessayez.</p>;
  if (!html) return <p>Chargement…</p>;
  return (
    <iframe
      ref={ref}
      title={`${idee.titre} : ${vue.libelle}`}
      srcDoc={construireDocument(html)}
      sandbox="allow-scripts"
      allow="clipboard-write"
      className="w-full border border-[color:var(--border)] rounded-lg bg-white"
      style={{ height: vue.auto ? hauteur : 'max(560px, calc(100vh - 230px))' }}
    />
  );
}

export default function IdeesTab() {
  const [params, setParams] = useSearchParams();
  const idee = IDEES[0];
  const vue = idee.vues.find((v) => v.id === params.get('vue')) ?? idee.vues[0];
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Idées de développement futur</h2>
      <p className="text-sm text-[color:var(--text2)]">
        Pages de réflexion réservées aux administrateurs. Rien de ce qui est montré ici n'est construit dans l'application : les données sont fictives.
      </p>
      <section className="plai-card space-y-3" aria-labelledby={`idee-${idee.id}`}>
        <h3 id={`idee-${idee.id}`} className="font-semibold text-base">{idee.titre}</h3>
        <p className="text-sm">{idee.resume}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Vues de cette idée">
          {idee.vues.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`plai-btn ${v.id === vue.id ? 'font-semibold' : ''}`}
              aria-pressed={v.id === vue.id}
              onClick={() => setParams({ vue: v.id })}
            >
              {v.libelle}
            </button>
          ))}
        </div>
        <Cadre idee={idee} vue={vue} />
      </section>
    </div>
  );
}
