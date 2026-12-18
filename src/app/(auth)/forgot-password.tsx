import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { authService } from '@/services/authService';
import { ForgotPasswordFormValues, forgotPasswordSchema } from '@/validation/authSchemas';
import { useThemeColors } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

export default function ForgotPasswordScreen() {
  const colors = useThemeColors();
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setSubmitting(true);
    try {
      await authService.sendPasswordResetEmail(values.email);
      setSent(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send reset email';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Forgot Password</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Enter your registered email to receive a password reset link
        </Text>
      </View>

      <Card>
        {sent ? (
          <View style={styles.sentBox}>
            <Ionicons name="checkmark-circle" size={44} color={colors.success} />
            <Text style={[styles.sentTitle, { color: colors.text }]}>Reset Email Sent</Text>
            <Text style={[styles.sentBody, { color: colors.textSecondary }]}>
              Check your inbox and follow the link to set a new password.
            </Text>
            <Button
              title="Back to Sign In"
              onPress={() => router.replace('/(auth)/login')}
              style={styles.fullWidth}
            />
          </View>
        ) : (
          <>
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  label="Email Address"
                  placeholder="player@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.email?.message}
                  leftIcon={<Ionicons name="mail-outline" size={18} color={colors.textMuted} />}
                />
              )}
            />
            <Button
              title="Send Reset Link"
              onPress={handleSubmit(onSubmit)}
              loading={submitting}
              style={styles.btn}
            />
            <Button
              title="Back to Sign In"
              variant="ghost"
              onPress={() => router.back()}
            />
          </>
        )}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center' },
  header: { marginBottom: Spacing.xl },
  title: { ...Typography.h2, marginBottom: Spacing.xs },
  subtitle: { ...Typography.body },
  btn: { marginBottom: Spacing.sm },
  sentBox: { alignItems: 'center', paddingVertical: Spacing.md },
  sentTitle: { ...Typography.h3, marginTop: Spacing.md, marginBottom: Spacing.xs },
  sentBody: { ...Typography.body, textAlign: 'center', marginBottom: Spacing.lg },
  fullWidth: { width: '100%' },
});
