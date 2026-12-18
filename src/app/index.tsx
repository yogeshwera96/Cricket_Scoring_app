import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

export default function IndexScreen() {
  const colors = useThemeColors();
  const { isInitialized, session, needsProfileSetup } = useAuthStore();

  useEffect(() => {
    if (!isInitialized) return;
    if (!session) {
      router.replace('/(auth)/login');
    } else if (needsProfileSetup) {
      router.replace('/(auth)/profile-setup');
    } else {
      router.replace('/(drawer)/home');
    }
  }, [isInitialized, session, needsProfileSetup]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.primary }]}>InningsPro</Text>
      <ActivityIndicator size="large" color={colors.primary} style={styles.spinner} />
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        Loading your cricket workspace...
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  title: {
    ...Typography.h1,
    marginBottom: Spacing.md,
  },
  spinner: {
    marginBottom: Spacing.md,
  },
  subtitle: {
    ...Typography.body,
  },
});
