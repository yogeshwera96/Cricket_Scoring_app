import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { authService } from '@/services/authService';
import { useThemeColors } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

export default function VerifyEmailScreen() {
  const colors = useThemeColors();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const [resending, setResending] = useState(false);

  const handleResend = async () => {
    if (!email) {
      Alert.alert('Email Required', 'Please return to login and enter your email.');
      return;
    }
    setResending(true);
    try {
      await authService.resendVerificationEmail(email);
      Alert.alert('Verification Sent', `A new verification link was sent to ${email}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resend verification email';
      Alert.alert('Error', msg);
    } finally {
      setResending(false);
    }
  };

  return (
    <ScreenContainer contentContainerStyle={styles.container}>
      <Card style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="mail-unread-outline" size={38} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>Verify Your Email</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          We sent a verification link to{' '}
          <Text style={{ fontWeight: '700', color: colors.text }}>{email || 'your email'}</Text>.
          Open the link on your device to activate your InningsPro account.
        </Text>

        {email ? (
          <Button
            title="Resend Verification Email"
            variant="outline"
            onPress={handleResend}
            loading={resending}
            style={styles.btn}
          />
        ) : null}

        <Button
          title="Back to Sign In"
          onPress={() => router.replace('/(auth)/login')}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
  },
  card: {
    alignItems: 'center',
  },
  iconBox: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    ...Typography.h2,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  body: {
    ...Typography.body,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  btn: {
    width: '100%',
    marginBottom: Spacing.md,
  },
});
