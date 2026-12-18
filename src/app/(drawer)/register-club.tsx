import React, { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { clubService } from '@/services/clubService';
import { teamService } from '@/services/teamService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

export default function RegisterClubScreen() {
  const colors = useThemeColors();
  const { user } = useAuthStore();
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handlePickLogo = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      setLogoUri(res.assets[0].uri);
    }
  };

  const handleRegister = async () => {
    if (!user || name.trim().length < 2) {
      Alert.alert('Validation', 'Please enter a club name.');
      return;
    }
    setSaving(true);
    try {
      let logoUrl: string | null = null;
      if (logoUri) {
        logoUrl = await teamService.uploadLogo('clubs', logoUri);
      }
      const club = await clubService.createClub({
        name: name.trim(),
        location: location.trim(),
        description: description.trim(),
        logoUrl,
        adminId: user.id,
      });
      setName('');
      setLocation('');
      setDescription('');
      setLogoUri(null);
      router.replace({ pathname: '/club/[id]', params: { id: club.id } });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to register club');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer edges={['bottom']}>
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Register a Cricket Club</Text>
        <Input label="Club Name *" placeholder="e.g. Royal Cricket Club" value={name} onChangeText={setName} />
        <Input label="Location" placeholder="e.g. Bengaluru" value={location} onChangeText={setLocation} />
        <Input
          label="Description"
          placeholder="Club history, grounds, and teams"
          multiline
          value={description}
          onChangeText={setDescription}
        />
        <Button
          title={logoUri ? 'Logo Selected (Change)' : 'Upload Club Logo (Optional)'}
          variant="outline"
          onPress={handlePickLogo}
          style={{ marginBottom: Spacing.md }}
        />
        <Button title="Register Club" onPress={handleRegister} loading={saving} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { ...Typography.h3, marginBottom: Spacing.md },
});
