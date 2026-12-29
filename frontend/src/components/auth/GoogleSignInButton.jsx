import React, { useEffect, useRef, useState } from 'react';
import { LogOut, UserCircle2, X } from 'lucide-react';
import { fetchAuthConfig, signInWithGoogleCredential } from '../../api/client.js';
import { useAuthStore } from '../../store/authStore.js';

function loadGoogleScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.accounts?.id) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector('script[data-google-gsi="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.id)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleGsi = 'true';
    script.onload = () => resolve(Boolean(window.google?.accounts?.id));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export function GoogleSignInButton({ onAuthChange }) {
  const user = useAuthStore((s) => s.user);
  const googleClientId = useAuthStore((s) => s.googleClientId);
  const googleEnabled = useAuthStore((s) => s.googleEnabled);
  const setAuthConfig = useAuthStore((s) => s.setAuthConfig);
  const setSession = useAuthStore((s) => s.setSession);
  const signOut = useAuthStore((s) => s.signOut);

  const btnRef = useRef(null);
  const [showSetupHint, setShowSetupHint] = useState(false);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchAuthConfig()
      .then((cfg) => {
        if (!active) return;
        const resolvedId = cfg.google_client_id || import.meta.env?.VITE_GOOGLE_CLIENT_ID || '';
        setAuthConfig({
          googleClientId: resolvedId,
          googleEnabled: Boolean(resolvedId),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [setAuthConfig]);

  useEffect(() => {
    if (user || !googleEnabled || !googleClientId || !btnRef.current) return undefined;
    let active = true;

    loadGoogleScript().then((loaded) => {
      if (!active || !loaded || !btnRef.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          try {
            setAuthError(null);
            const auth = await signInWithGoogleCredential(response.credential);
            setSession({ accessToken: auth.access_token, user: auth.user });
            onAuthChange?.();
          } catch (err) {
            setAuthError(err.message || 'Google Sign-In failed');
          }
        },
      });
      btnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 232,
        shape: 'pill',
        text: 'signin_with',
      });
    });

    return () => {
      active = false;
    };
  }, [user, googleEnabled, googleClientId, setSession, onAuthChange]);

  if (user) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white/80 px-2.5 py-2 dark:border-[#3A2E24] dark:bg-[#261E18]">
        <div className="flex min-w-0 items-center gap-2.5">
          {user.picture_url ? (
            <img
              src={user.picture_url}
              alt={user.name}
              className="h-8 w-8 shrink-0 rounded-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <UserCircle2 className="h-8 w-8 shrink-0 text-amber-800 dark:text-amber-400" />
          )}
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-stone-900 dark:text-[#F3EAE0]">
              {user.name}
            </div>
            <div className="truncate text-[11px] text-stone-500 dark:text-[#B5A495]">
              {user.email}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            signOut();
            onAuthChange?.();
          }}
          title="Sign out"
          aria-label="Sign out"
          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/70 hover:text-stone-900 dark:text-[#B5A495] dark:hover:bg-[#342920] dark:hover:text-[#F3EAE0]"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {googleEnabled ? (
        <div ref={btnRef} className="flex min-h-[40px] items-center justify-center" />
      ) : (
        <button
          type="button"
          onClick={() => setShowSetupHint((v) => !v)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 shadow-2xs transition-colors hover:bg-stone-50 dark:border-[#3A2E24] dark:bg-[#261E18] dark:text-[#F3EAE0] dark:hover:bg-[#31261E]"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
            <path
              fill="#EA4335"
              d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.66 2.84C5.82 6.86 8.66 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.94 3.71-8.7z"
            />
            <path
              fill="#FBBC05"
              d="M4.95 14.55A6.99 6.99 0 0 1 4.58 12c0-.88.16-1.74.37-2.55L1.29 6.61A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.66-2.84z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.34 0-6.18-1.86-7.05-4.82l-3.66 2.84C3.26 21.31 7.31 24 12 24z"
            />
          </svg>
          <span>Sign in with Google</span>
        </button>
      )}

      {showSetupHint && (
        <div className="relative rounded-xl border border-amber-200 bg-amber-50/90 p-2.5 text-[11px] leading-relaxed text-amber-950 dark:border-amber-800/50 dark:bg-[#2C2117] dark:text-amber-100">
          <button
            type="button"
            onClick={() => setShowSetupHint(false)}
            aria-label="Close Google Sign-In note"
            className="absolute right-1.5 top-1.5 rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
          <p className="pr-4 font-medium">Google OAuth Client ID needed</p>
          <p className="mt-0.5 opacity-85">
            Set <code className="font-mono">GOOGLE_CLIENT_ID</code> in <code className="font-mono">backend/.env</code> to enable Google Sign-In. Guest history is saved automatically in the meantime.
          </p>
        </div>
      )}

      {authError && (
        <p className="text-[11px] text-red-600 dark:text-red-400">{authError}</p>
      )}
    </div>
  );
}
