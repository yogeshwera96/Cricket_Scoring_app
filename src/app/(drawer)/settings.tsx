import React, { useState } from 'react';
import { Alert, Modal, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { OptionItem, OptionSelector } from '@/components/ui/OptionSelector';
import { supabase } from '@/services/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { ThemeMode, useThemeColors, useThemeStore } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

const THEME_OPTIONS: OptionItem<ThemeMode>[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

const LANGUAGE_OPTIONS: OptionItem<string>[] = [
  { label: 'English', value: 'en' },
  { label: 'Hindi', value: 'hi' },
  { label: 'Urdu', value: 'ur' },
  { label: 'Tamil', value: 'ta' },
  { label: 'Bengali', value: 'bn' },
];

export default function SettingsScreen() {
  const colors = useThemeColors();
  const { mode, setMode } = useThemeStore();
  const { user, profile, updateProfile, signOut } = useAuthStore();
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [termsVisible, setTermsVisible] = useState(false);

  const notifPrefs = profile?.notification_prefs ?? {
    match_updates: true,
    invitations: true,
    leaderboards: true,
  };
  const privacyPrefs = profile?.privacy_prefs ?? {
    profile_public: true,
    show_dob: false,
  };

  const toggleNotif = async (key: keyof typeof notifPrefs, value: boolean) => {
    try {
      await updateProfile({
        notification_prefs: { ...notifPrefs, [key]: value },
      });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to save preference');
    }
  };

  const togglePrivacy = async (key: keyof typeof privacyPrefs, value: boolean) => {
    try {
      await updateProfile({
        privacy_prefs: { ...privacyPrefs, [key]: value },
      });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to save preference');
    }
  };

  const handleGlobalSignOut = () => {
    Alert.alert(
      'Sign Out All Devices',
      'This revokes all active refresh tokens across all devices via Supabase Auth.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out Everywhere',
          style: 'destructive',
          onPress: async () => {
            setSigningOutAll(true);
            try {
              await signOut('global');
              router.replace('/(auth)/login');
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Unable to revoke sessions');
            } finally {
              setSigningOutAll(false);
            }
          },
        },
      ],
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This permanently deletes your InningsPro account and profile. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              const { error } = await supabase.rpc('delete_own_account');
              if (error) throw error;
              await signOut('local');
              router.replace('/(auth)/login');
            } catch (err) {
              Alert.alert('Deletion Failed', err instanceof Error ? err.message : 'Unable to delete account');
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <ScreenContainer edges={['bottom']}>
      <Card style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Account Management</Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Signed in as {user?.email ?? 'Unknown'}
        </Text>
        <Text style={[styles.meta, { color: colors.textMuted, marginBottom: Spacing.md }]}>
          Player ID: {profile?.public_id ?? 'N/A'}
        </Text>
        <Button
          title="Edit Profile & Picture"
          variant="outline"
          onPress={() => router.push('/(auth)/profile-setup')}
          style={styles.btn}
        />
        <Button
          title="Change Password"
          variant="outline"
          onPress={() => router.push('/(auth)/reset-password')}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance & Language</Text>
        <OptionSelector label="Theme" options={THEME_OPTIONS} value={mode} onChange={setMode} />
        <OptionSelector
          label="Language"
          options={LANGUAGE_OPTIONS}
          value={profile?.language_pref ?? 'en'}
          onChange={(lang) => updateProfile({ language_pref: lang }).catch(() => {})}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Notifications</Text>
        <SwitchRow
          label="Live Match Updates"
          value={notifPrefs.match_updates}
          onChange={(v) => toggleNotif('match_updates', v)}
        />
        <SwitchRow
          label="Team & Club Invitations"
          value={notifPrefs.invitations}
          onChange={(v) => toggleNotif('invitations', v)}
        />
        <SwitchRow
          label="Leaderboard Milestones"
          value={notifPrefs.leaderboards}
          onChange={(v) => toggleNotif('leaderboards', v)}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Privacy</Text>
        <SwitchRow
          label="Public Player Profile"
          value={privacyPrefs.profile_public}
          onChange={(v) => togglePrivacy('profile_public', v)}
        />
        <SwitchRow
          label="Show Date of Birth"
          value={privacyPrefs.show_dob}
          onChange={(v) => togglePrivacy('show_dob', v)}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Sessions & Legal</Text>
        <Button
          title="Sign Out All Devices"
          variant="outline"
          loading={signingOutAll}
          onPress={handleGlobalSignOut}
          style={styles.btn}
        />
        <Button
          title="Terms & Privacy Policy"
          variant="ghost"
          onPress={() => setTermsVisible(true)}
          style={styles.btn}
        />
        <Button
          title="Delete Account"
          variant="danger"
          loading={deleting}
          onPress={handleDeleteAccount}
        />
        <View style={styles.appInfo}>
          <Text style={[styles.meta, { color: colors.textMuted }]}>InningsPro v1.0.0 • Expo SDK 58</Text>
        </View>
      </Card>

      <Modal visible={termsVisible} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Terms & Privacy Policy</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              InningsPro stores your player profile, match deliveries, and statistics securely in
              Supabase PostgreSQL with Row Level Security. Local offline match data is stored on
              your device using Expo SQLite and encrypted session tokens are stored in Expo
              SecureStore. You may export or delete your account at any time.
            </Text>
            <Button title="Close" onPress={() => setTermsVisible(false)} />
          </Card>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (val: boolean) => void;
}) {
  const colors = useThemeColors();
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.switchLabel, { color: colors.text }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: Spacing.md },
  sectionTitle: { ...Typography.h3, marginBottom: Spacing.sm },
  meta: { ...Typography.caption, marginBottom: 4 },
  btn: { marginBottom: Spacing.sm },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchLabel: { ...Typography.body },
  appInfo: { marginTop: Spacing.md, alignItems: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  termsBody: { ...Typography.body, marginBottom: Spacing.lg, lineHeight: 21 },
});
