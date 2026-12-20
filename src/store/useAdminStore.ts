import { create } from 'zustand';
import type { SafeAdminUser } from '../types/admin.ts';

interface AdminState {
  admin: SafeAdminUser | null;
  initialized: boolean;
  sidebarCollapsed: boolean;
  toast: { id: number; message: string; undoLabel?: string; onUndo?: () => void } | null;

  setAdmin: (admin: SafeAdminUser | null) => void;
  setInitialized: (ready: boolean) => void;
  toggleSidebar: () => void;
  showAdminToast: (message: string, undo?: { label: string; onUndo: () => void }) => void;
  clearAdminToast: () => void;
}

export const useAdminStore = create<AdminState>((set) => ({
  admin: null,
  initialized: false,
  sidebarCollapsed: false,
  toast: null,

  setAdmin: (admin) => set({ admin, initialized: true }),
  setInitialized: (initialized) => set({ initialized }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  showAdminToast: (message, undo) =>
    set({
      toast: {
        id: Date.now(),
        message,
        undoLabel: undo?.label,
        onUndo: undo?.onUndo,
      },
    }),
  clearAdminToast: () => set({ toast: null }),
}));
