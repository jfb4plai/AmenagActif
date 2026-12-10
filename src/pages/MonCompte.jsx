import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import ChampMotDePasse from '../components/ChampMotDePasse.jsx';
import { messageErreurChangementMdp } from '../domain/erreurMotDePasse.js';

/** Changer son mot de passe sans passer par « Mot de passe oublié » : ancien mot de passe vérifié, puis nouveau. */
export default function MonCompte() {
  const { session } = useAuth();
  const email = session?.user?.email ?? '';
  const [ancien, setAncien] = useState('');
  const [mdp, setMdp] = useState('');
  const [mdp2, setMdp2] = useState('');
  const [erreur, setErreur] = useState(null);
  const [fait, setFait] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(e) {
    e.preventDefault();
    setErreur(null);
    setFait(false);
    if (mdp.length < 8) { setErreur('8 caractères minimum.'); return; }
    if (mdp !== mdp2) { setErreur('Les deux mots de passe diffèrent.'); return; }
    if (mdp === ancien) { setErreur("Le nouveau mot de passe doit différer de l'actuel."); return; }
    setEnvoi(true);
    try {
      // Vérifie l'ancien mot de passe : une session laissée ouverte sur un poste partagé ne suffit pas pour le changer.
      const { error: eVerif } = await supabase.auth.signInWithPassword({ email, password: ancien });
      if (eVerif) { setErreur("L'ancien mot de passe est incorrect."); return; }
      const { error } = await supabase.auth.updateUser({ password: mdp });
      if (error) { setErreur(messageErreurChangementMdp(error)); return; }
      setAncien(''); setMdp(''); setMdp2('');
      setFait(true);
    } catch {
      setErreur("Changement impossible. Réessayez ; si le problème persiste, utilisez « Mot de passe oublié ? » sur la page de connexion.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="plai-section max-w-md mx-auto">
      <h1 className="text-xl font-semibold mb-1">Mon compte</h1>
      <p className="text-sm text-[color:var(--text3)] mb-4">Compte : <strong>{email}</strong></p>
      <h2 className="font-semibold mb-2">Changer mon mot de passe</h2>
      <form onSubmit={soumettre} className="space-y-4">
        <div>
          <label htmlFor="mdp-ancien" className="block font-medium">Mot de passe actuel</label>
          <ChampMotDePasse id="mdp-ancien" required autoComplete="current-password" value={ancien} onChange={(e) => setAncien(e.target.value)} />
        </div>
        <div>
          <label htmlFor="mdp-nouveau" className="block font-medium">Nouveau mot de passe</label>
          <ChampMotDePasse id="mdp-nouveau" required minLength={8} autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} />
          <p className="text-sm text-[color:var(--text3)]">8 caractères minimum.</p>
        </div>
        <div>
          <label htmlFor="mdp-confirmer" className="block font-medium">Confirmer le nouveau mot de passe</label>
          <ChampMotDePasse id="mdp-confirmer" required autoComplete="new-password" value={mdp2} onChange={(e) => setMdp2(e.target.value)} />
        </div>
        {erreur && <p role="alert" className="plai-error">{erreur}</p>}
        {fait && <p role="status" className="plai-success">Mot de passe changé. Utilisez-le à votre prochaine connexion.</p>}
        <button type="submit" className="plai-btn" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Changer le mot de passe'}</button>
      </form>
      <p className="text-sm text-[color:var(--text3)] mt-6">
        Mot de passe actuel oublié ? Déconnectez-vous, puis utilisez « Mot de passe oublié ? » sur la page de connexion.
      </p>
    </div>
  );
}
