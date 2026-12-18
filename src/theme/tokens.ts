export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  card: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primaryLight: string;
  accent: string;
  danger: string;
  warning: string;
  success: string;
  info: string;
  border: string;
  divider: string;
  liveBadge: string;
  cricketPitch: string;
  cricketOutfield: string;
  cricketBoundary: string;
}

export const LightColors: ThemeColors = {
  background: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceElevated: '#F9FBFA',
  card: '#FFFFFF',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  primary: '#0A6E46',
  primaryDark: '#064E32',
  primaryLight: '#E6F4EE',
  accent: '#F59E0B',
  danger: '#DC2626',
  warning: '#D97706',
  success: '#16A34A',
  info: '#0284C7',
  border: '#E2E8F0',
  divider: '#F1F5F9',
  liveBadge: '#EF4444',
  cricketPitch: '#D9B382',
  cricketOutfield: '#1E7E45',
  cricketBoundary: '#FFFFFF',
};

export const DarkColors: ThemeColors = {
  background: '#090F0D',
  surface: '#111C18',
  surfaceElevated: '#182722',
  card: '#13201B',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#64748B',
  primary: '#10B981',
  primaryDark: '#059669',
  primaryLight: '#064E3B',
  accent: '#FBBF24',
  danger: '#F87171',
  warning: '#FBBF24',
  success: '#4ADE80',
  info: '#38BDF8',
  border: '#1E322B',
  divider: '#172620',
  liveBadge: '#EF4444',
  cricketPitch: '#C49A6C',
  cricketOutfield: '#14532D',
  cricketBoundary: '#E2E8F0',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radii = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  full: 9999,
} as const;

export const Typography = {
  h1: { fontSize: 28, fontWeight: '700' as const, lineHeight: 34 },
  h2: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  h3: { fontSize: 18, fontWeight: '600' as const, lineHeight: 24 },
  subtitle: { fontSize: 15, fontWeight: '600' as const, lineHeight: 20 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '400' as const, lineHeight: 16 },
  label: { fontSize: 11, fontWeight: '600' as const, lineHeight: 14, letterSpacing: 0.5 },
  scoreHero: { fontSize: 34, fontWeight: '800' as const, lineHeight: 40 },
} as const;
