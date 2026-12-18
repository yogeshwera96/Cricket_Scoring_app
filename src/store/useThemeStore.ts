import { create } from 'zustand';
import { useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { DarkColors, LightColors, ThemeColors } from '@/theme/tokens';

export type ThemeMode = 'system' | 'light' | 'dark';

const THEME_STORAGE_KEY = 'inningspro_theme_mode';

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => Promise<void>;
  loadTheme: () => Promise<void>;
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: 'system',
  setMode: async (mode: ThemeMode) => {
    set({ mode });
    try {
      await SecureStore.setItemAsync(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors on web/unsupported environments
    }
  },
  loadTheme: async () => {
    try {
      const saved = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        set({ mode: saved });
      }
    } catch {
      // Ignore
    }
  },
}));

export function useThemeColors(): ThemeColors {
  const systemScheme = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  const effective = mode === 'system' ? (systemScheme ?? 'light') : mode;
  return effective === 'dark' ? DarkColors : LightColors;
}

export function useIsDarkTheme(): boolean {
  const systemScheme = useColorScheme();
  const mode = useThemeStore((s) => s.mode);
  const effective = mode === 'system' ? (systemScheme ?? 'light') : mode;
  return effective === 'dark';
}
