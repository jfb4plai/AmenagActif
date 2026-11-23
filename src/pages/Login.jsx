import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import ChampMotDePasse from '../components/ChampMotDePasse.jsx';

export default function Login() {
  const { session, ready } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [erreur, setErreur] = useState(null);
  const [info, setInfo] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  // Retour à la page demandée avant la connexion (posée par RequireAuth) ; chemin interne uniquement.
  const from = location.state?.from;
  const retour = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && from !== '/connexion' ? from : '/';
  if (ready && session) return <Navigate to={retour} replace />;

  async function soumettre(e) {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    setInfo(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password: mdp });
    setEnvoi(false);
    if (error) setErreur("Connexion impossible. Vérifiez l'adresse et le mot de passe.");
  }

  async function motDePasseOublie() {
    setErreur(null);
    setInfo(null);
    if (!email) { setErreur("Entrez d'abord votre adresse e-mail ci-dessus."); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/nouveau-mot-de-passe`,
    });
    if (error) setErreur("Envoi impossible. Réessayez plus tard.");
    else setInfo("Si un compte existe pour cette adresse, un e-mail vient d'être envoyé.");
  }

  return (
    <div className="plai-section max-w-md mx-auto">
      <h1 className="text-xl font-semibold mb-4">Connexion — AménagActif</h1>
      <form onSubmit={soumettre} className="space-y-4">
        <div>
          <label htmlFor="email" className="block font-medium">Adresse e-mail</label>
          <input id="email" type="email" required className="plai-input w-full"
            placeholder="prenom.nom@ecole.be" value={email}
            onChange={(e) => setEmail(e.target.value)} />
          <p className="text-sm text-[color:var(--text3)]">Votre adresse professionnelle. Le compte est créé par l'équipe PLAI.</p>
        </div>
        <div>
          <label htmlFor="mdp" className="block font-medium">Mot de passe</label>
          <ChampMotDePasse id="mdp" required autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)} />
        </div>
        {erreur && <p className="plai-error">{erreur}</p>}
        {info && <p className="plai-success">{info}</p>}
        <button type="submit" className="plai-btn" disabled={envoi}>
          {envoi ? 'Connexion…' : 'Se connecter'}
        </button>
        <button type="button" className="block text-sm underline text-teal" onClick={motDePasseOublie}>
          Mot de passe oublié ?
        </button>
      </form>
      <p className="text-sm text-[color:var(--text3)] mt-6">
        Première connexion ou message d'erreur ?{' '}
        <a href="/modes-emploi/se-connecter.html" target="_blank" rel="noopener noreferrer" className="underline text-teal">
          Lire le guide « Se connecter »
        </a>
      </p>
    </div>
  );
}
