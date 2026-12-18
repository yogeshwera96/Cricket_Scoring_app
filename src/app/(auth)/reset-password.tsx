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
import { ResetPasswordFormValues, resetPasswordSchema } from '@/validation/authSchemas';
import { useThemeColors } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

export default function ResetPasswordScreen() {
  const colors = useThemeColors();
  const [submitting, setSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setSubmitting(true);
    try {
      await authService.updatePassword(values.password);
      Alert.alert('Password Updated', 'Your password has been changed successfully.', [
        { text: 'Continue', onPress: () => router.replace('/') },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update password';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Set New Password</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Choose a strong password for your InningsPro account
        </Text>
      </View>

      <Card>
        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="New Password"
              placeholder="Min 8 chars, 1 uppercase, 1 number"
              isPassword
              autoCapitalize="none"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.password?.message}
              leftIcon={<Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} />}
            />
          )}
        />
        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Confirm New Password"
              placeholder="Re-enter new password"
              isPassword
              autoCapitalize="none"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.confirmPassword?.message}
              leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={colors.textMuted} />}
            />
          )}
        />
        <Button
          title="Update Password"
          onPress={handleSubmit(onSubmit)}
          loading={submitting}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center' },
  header: { marginBottom: Spacing.xl },
  title: { ...Typography.h2, marginBottom: Spacing.xs },
  subtitle: { ...Typography.body },
});
