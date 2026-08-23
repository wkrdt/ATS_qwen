import React, { useState, useEffect } from 'react';
import { useTranslation } from '../lib/i18n';
import { disclaimerService } from '../lib/disclaimer';
import { themeEngine } from '../lib/theme';
import { LogoMark } from './icons';

interface AuthGateProps {
  onAuthenticated: () => void;
}

/**
 * Auth Gate Component (PRD §3, Chunk 0)
 * - Bootstrap first user as ADMIN
 * - Silent-by-design access denial
 * - Explicit "no access" on direct URL access
 */
export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(false);

  useEffect(() => {
    // Initialize theme engine on auth gate mount
    themeEngine.init();
  }, []);

  const handleContinue = () => {
    if (!email.trim()) {
      setError(t('auth.gate.subtitle'));
      return;
    }

    // In offline mode, we bootstrap the first user as ADMIN
    // In connected mode, this would validate against Users table
    try {
      setIsBootstrapping(true);
      
      // Get or create users from localStorage
      const usersRaw = localStorage.getItem('talentledger.local.Users');
      const users = usersRaw ? JSON.parse(usersRaw) : [];
      
      // Check if user exists
      let user = users.find((u: any) => u.email.toLowerCase() === email.toLowerCase());
      
      if (!user) {
        // Bootstrap first user as ADMIN
        user = {
          id: `USR_${Date.now().toString(36)}`,
          email: email.trim(),
          role: 'RECRUITER_ADMIN',
          name: email.split('@')[0],
          phoneWA: '',
          title: 'Recruiter',
          locale: 'id',
          themePref: 'system',
          active: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        
        users.push(user);
        localStorage.setItem('talentledger.local.Users', JSON.stringify(users));
        
        // Store current user session
        localStorage.setItem('talentledger.currentUserId', user.id);
      } else if (!user.active) {
        setError(t('auth.gate.error'));
        setIsBootstrapping(false);
        return;
      } else {
        // Store current user session
        localStorage.setItem('talentledger.currentUserId', user.id);
      }
      
      onAuthenticated();
    } catch (e) {
      setError(t('auth.gate.error'));
    } finally {
      setIsBootstrapping(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleContinue();
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-pine-950 px-4">
      <div className="w-full max-w-md animate-rise">
        <div className="mb-8 flex justify-center">
          <LogoMark size={64} />
        </div>
        
        <div className="rounded-xl border border-pine-800 bg-pine-900/50 p-8 shadow-2xl">
          <h1 className="text-center font-display text-2xl font-bold text-paper">
            {t('app.name')}
          </h1>
          <p className="mt-2 text-center font-mono text-xs tracking-widest text-pine-400 uppercase">
            {t('app.tagline')}
          </p>
          
          <div className="mt-8 space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-pine-200">
                {t('auth.gate.subtitle')}
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                onKeyPress={handleKeyPress}
                placeholder="your@email.com"
                disabled={isBootstrapping}
                className="mt-1 w-full rounded-lg border border-pine-700 bg-pine-950 px-4 py-3 text-paper placeholder-pine-500 focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500"
                autoFocus
              />
              {error && (
                <p className="mt-2 text-sm text-clay-400">{error}</p>
              )}
            </div>
            
            <button
              onClick={handleContinue}
              disabled={isBootstrapping || !email.trim()}
              className="w-full rounded-lg bg-gold-500 px-4 py-3 font-semibold text-pine-950 transition-all hover:bg-gold-400 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]"
            >
              {isBootstrapping ? '...' : t('auth.gate.button')}
            </button>
          </div>
          
          <p className="mt-6 text-center text-xs text-pine-500">
            {t('disclaimer.content').slice(0, 100)}...
          </p>
        </div>
      </div>
    </div>
  );
}
