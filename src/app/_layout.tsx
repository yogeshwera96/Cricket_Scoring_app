import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from '@/store/useAuthStore';
import { useIsDarkTheme, useThemeStore } from '@/store/useThemeStore';

export default function RootLayout() {
  const isDark = useIsDarkTheme();
  const loadTheme = useThemeStore((s) => s.loadTheme);
  const initializeAuth = useAuthStore((s) => s.initialize);

  useEffect(() => {
    loadTheme();
    let unsubscribe: (() => void) | undefined;
    initializeAuth().then((unsub) => {
      unsubscribe = unsub;
    });
    return () => {
      unsubscribe?.();
    };
  }, [initializeAuth, loadTheme]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false }} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
