import { create } from 'zustand';

const TOKEN_KEY = 'edunotes_auth_token';
const USER_KEY = 'edunotes_auth_user';
const GUEST_KEY = 'edunotes_guest_id';

function loadOrCreateGuestId() {
  if (typeof window === 'undefined') return 'guest_ssr';
  try {
    let id = localStorage.getItem(GUEST_KEY);
    if (!id) {
      id = `guest_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(GUEST_KEY, id);
    }
    return id;
  } catch {
    return 'guest_local';
  }
}

function loadStoredAuth() {
  if (typeof window === 'undefined') return { token: null, user: null };
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const rawUser = localStorage.getItem(USER_KEY);
    return {
      token: token || null,
      user: rawUser ? JSON.parse(rawUser) : null,
    };
  } catch {
    return { token: null, user: null };
  }
}

const initial = loadStoredAuth();

export const useAuthStore = create((set) => ({
  accessToken: initial.token,
  user: initial.user,
  guestId: loadOrCreateGuestId(),
  googleClientId: import.meta.env?.VITE_GOOGLE_CLIENT_ID || '',
  googleEnabled: Boolean(import.meta.env?.VITE_GOOGLE_CLIENT_ID),

  setAuthConfig: ({ googleClientId, googleEnabled }) =>
    set({
      googleClientId: googleClientId || '',
      googleEnabled: Boolean(googleEnabled),
    }),

  setSession: ({ accessToken, user }) => {
    try {
      localStorage.setItem(TOKEN_KEY, accessToken);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      // Ignore storage failures
    }
    set({ accessToken, user });
  },

  signOut: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      // Ignore storage failures
    }
    set({ accessToken: null, user: null });
  },
}));
