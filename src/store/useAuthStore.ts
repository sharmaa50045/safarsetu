import { create } from 'zustand';
import type { SafeUserProfile } from '../types/auth.ts';

export type AuthModalMode = 'login' | 'signup' | 'otp' | 'forgot' | 'verify';

interface AuthState {
  user: SafeUserProfile | null;
  initialized: boolean;
  loading: boolean;
  redirectAfterAuth: string | null;
  modalMode: AuthModalMode;
  sessionExpiredNotice: boolean;

  setUser: (user: SafeUserProfile | null) => void;
  setInitialized: (ready: boolean) => void;
  setLoading: (loading: boolean) => void;
  setRedirectAfterAuth: (path: string | null) => void;
  setModalMode: (mode: AuthModalMode) => void;
  setSessionExpiredNotice: (show: boolean) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  initialized: false,
  loading: false,
  redirectAfterAuth: null,
  modalMode: 'login',
  sessionExpiredNotice: false,

  setUser: (user) => set({ user, initialized: true, sessionExpiredNotice: false }),
  setInitialized: (initialized) => set({ initialized }),
  setLoading: (loading) => set({ loading }),
  setRedirectAfterAuth: (redirectAfterAuth) => set({ redirectAfterAuth }),
  setModalMode: (modalMode) => set({ modalMode }),
  setSessionExpiredNotice: (sessionExpiredNotice) => set({ sessionExpiredNotice }),
  clearAuth: () => set({ user: null, initialized: true }),
}));
