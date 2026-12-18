import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { OptionItem, OptionSelector } from '@/components/ui/OptionSelector';
import { useAuthStore } from '@/store/useAuthStore';
import { profileService } from '@/services/profileService';
import { ProfileSetupFormValues, profileSetupSchema } from '@/validation/authSchemas';
import { BattingStyle, BowlingStyle, PlayingRole } from '@/types/database';
import { useThemeColors } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

const ROLE_OPTIONS: OptionItem<PlayingRole>[] = [
  { label: 'Batsman', value: 'batsman' },
  { label: 'Bowler', value: 'bowler' },
  { label: 'All-Rounder', value: 'all_rounder' },
  { label: 'Wicketkeeper', value: 'wicketkeeper' },
];

const BATTING_OPTIONS: OptionItem<BattingStyle>[] = [
  { label: 'Right Hand', value: 'right_hand' },
  { label: 'Left Hand', value: 'left_hand' },
];

const BOWLING_OPTIONS: OptionItem<BowlingStyle>[] = [
  { label: 'None', value: 'none' },
  { label: 'RA Fast', value: 'right_arm_fast' },
  { label: 'RA Medium', value: 'right_arm_medium' },
  { label: 'RA Off Spin', value: 'right_arm_off_spin' },
  { label: 'RA Leg Spin', value: 'right_arm_leg_spin' },
  { label: 'LA Fast', value: 'left_arm_fast' },
  { label: 'LA Medium', value: 'left_arm_medium' },
  { label: 'LA Orthodox', value: 'left_arm_orthodox' },
  { label: 'LA Chinaman', value: 'left_arm_chinaman' },
];

export default function ProfileSetupScreen() {
  const colors = useThemeColors();
  const { user, profile, updateProfile, setNeedsProfileSetup } = useAuthStore();
  const [avatarUri, setAvatarUri] = useState<string | null>(profile?.avatar_url ?? null);
  const [saving, setSaving] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfileSetupFormValues>({
    resolver: zodResolver(profileSetupSchema),
    defaultValues: {
      fullName: profile?.full_name ?? '',
      city: profile?.city ?? '',
      dateOfBirth: profile?.date_of_birth ?? '',
      playingRole: profile?.playing_role ?? 'all_rounder',
      battingStyle: profile?.batting_style ?? 'right_hand',
      bowlingStyle: profile?.bowling_style ?? 'none',
      preferredJerseyNumber:
        profile?.preferred_jersey_number !== null && profile?.preferred_jersey_number !== undefined
          ? String(profile.preferred_jersey_number)
          : '',
      bio: profile?.bio ?? '',
    },
  });

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Please grant photo library access to upload an avatar.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setAvatarUri(result.assets[0].uri);
    }
  };

  const onSubmit = async (values: ProfileSetupFormValues) => {
    if (!user) return;
    setSaving(true);
    try {
      let finalAvatarUrl = profile?.avatar_url ?? null;
      if (avatarUri && avatarUri !== profile?.avatar_url && !avatarUri.startsWith('http')) {
        finalAvatarUrl = await profileService.uploadAvatar(user.id, avatarUri);
      }

      await updateProfile({
        full_name: values.fullName,
        avatar_url: finalAvatarUrl,
        city: values.city || null,
        date_of_birth: values.dateOfBirth || null,
        playing_role: values.playingRole,
        batting_style: values.battingStyle,
        bowling_style: values.bowlingStyle,
        preferred_jersey_number:
          values.preferredJerseyNumber !== '' ? Number(values.preferredJerseyNumber) : null,
        bio: values.bio || null,
      });

      setNeedsProfileSetup(false);
      router.replace('/(drawer)/home');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save profile';
      Alert.alert('Save Failed', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Player Profile Setup</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Player ID: {profile?.public_id ?? 'Generating...'}
        </Text>
      </View>

      <Pressable onPress={handlePickImage} style={styles.avatarPicker}>
        <Avatar uri={avatarUri} name={profile?.full_name} size={88} />
        <View style={[styles.cameraBadge, { backgroundColor: colors.primary }]}>
          <Ionicons name="camera" size={16} color="#FFFFFF" />
        </View>
      </Pressable>

      <Card style={styles.card}>
        <Controller
          control={control}
          name="fullName"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Full Name *"
              placeholder="Your name"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.fullName?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="playingRole"
          render={({ field: { onChange, value } }) => (
            <OptionSelector
              label="Playing Role"
              options={ROLE_OPTIONS}
              value={value}
              onChange={onChange}
            />
          )}
        />

        <Controller
          control={control}
          name="battingStyle"
          render={({ field: { onChange, value } }) => (
            <OptionSelector
              label="Batting Style"
              options={BATTING_OPTIONS}
              value={value}
              onChange={onChange}
            />
          )}
        />

        <Controller
          control={control}
          name="bowlingStyle"
          render={({ field: { onChange, value } }) => (
            <OptionSelector
              label="Bowling Style"
              options={BOWLING_OPTIONS}
              value={value}
              onChange={onChange}
            />
          )}
        />

        <Controller
          control={control}
          name="preferredJerseyNumber"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Preferred Jersey Number"
              placeholder="e.g. 18"
              keyboardType="number-pad"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.preferredJerseyNumber?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="city"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="City"
              placeholder="e.g. Mumbai"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.city?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="dateOfBirth"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Date of Birth (Optional)"
              placeholder="YYYY-MM-DD"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.dateOfBirth?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="bio"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Short Biography"
              placeholder="Tell teammates about your cricket journey..."
              multiline
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.bio?.message}
            />
          )}
        />

        <Button
          title="Save & Continue"
          onPress={handleSubmit(onSubmit)}
          loading={saving}
          style={styles.saveBtn}
        />

        <Button
          title="Skip for Now"
          variant="ghost"
          onPress={() => {
            setNeedsProfileSetup(false);
            router.replace('/(drawer)/home');
          }}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', marginBottom: Spacing.lg },
  title: { ...Typography.h2 },
  subtitle: { ...Typography.caption, marginTop: 4, fontWeight: '600' },
  avatarPicker: { alignSelf: 'center', marginBottom: Spacing.lg },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  card: { marginBottom: Spacing.xl },
  saveBtn: { marginTop: Spacing.sm, marginBottom: Spacing.xs },
});
