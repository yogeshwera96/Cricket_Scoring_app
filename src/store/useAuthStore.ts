import { create } from 'zustand';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/services/supabase';
import { authService } from '@/services/authService';
import { profileService, UpdateProfileInput } from '@/services/profileService';
import { Profile } from '@/types/database';

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isInitialized: boolean;
  isLoading: boolean;
  needsProfileSetup: boolean;
  initialize: () => Promise<() => void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: UpdateProfileInput) => Promise<Profile>;
  signOut: (scope?: 'local' | 'global') => Promise<void>;
  setNeedsProfileSetup: (value: boolean) => void;
}

function isProfileIncomplete(profile: Profile | null): boolean {
  if (!profile) return true;
  return !profile.city && !profile.bio && profile.preferred_jersey_number === null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  profile: null,
  isInitialized: false,
  isLoading: false,
  needsProfileSetup: false,

  initialize: async () => {
    set({ isLoading: true });
    try {
      const { data } = await supabase.auth.getSession();
      const session = data.session ?? null;
      const user = session?.user ?? null;

      let profile: Profile | null = null;
      if (user) {
        const fallbackName =
          (user.user_metadata?.full_name as string | undefined) ||
          user.email?.split('@')[0] ||
          'Cricket Player';
        profile = await profileService.ensureProfile(user.id, fallbackName);
      }

      set({
        session,
        user,
        profile,
        needsProfileSetup: user ? isProfileIncomplete(profile) : false,
        isInitialized: true,
        isLoading: false,
      });
    } catch {
      set({
        session: null,
        user: null,
        profile: null,
        isInitialized: true,
        isLoading: false,
      });
    }

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      const newUser = newSession?.user ?? null;
      if (!newUser) {
        set({ session: null, user: null, profile: null, needsProfileSetup: false });
        return;
      }

      try {
        const fallbackName =
          (newUser.user_metadata?.full_name as string | undefined) ||
          newUser.email?.split('@')[0] ||
          'Cricket Player';
        const profile = await profileService.ensureProfile(newUser.id, fallbackName);
        set({
          session: newSession,
          user: newUser,
          profile,
          needsProfileSetup: isProfileIncomplete(profile),
        });
      } catch {
        set({ session: newSession, user: newUser });
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  },

  refreshProfile: async () => {
    const user = get().user;
    if (!user) return;
    const profile = await profileService.getProfile(user.id);
    set({ profile, needsProfileSetup: isProfileIncomplete(profile) });
  },

  updateProfile: async (updates: UpdateProfileInput) => {
    const user = get().user;
    if (!user) throw new Error('Not authenticated');
    const updated = await profileService.updateProfile(user.id, updates);
    set({ profile: updated, needsProfileSetup: false });
    return updated;
  },

  signOut: async (scope = 'local') => {
    set({ isLoading: true });
    try {
      await authService.signOut(scope);
      set({
        session: null,
        user: null,
        profile: null,
        needsProfileSetup: false,
      });
    } finally {
      set({ isLoading: false });
    }
  },

  setNeedsProfileSetup: (value: boolean) => set({ needsProfileSetup: value }),
}));
