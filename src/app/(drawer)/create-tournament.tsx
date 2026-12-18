import React, { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { OptionItem, OptionSelector } from '@/components/ui/OptionSelector';
import { tournamentService } from '@/services/tournamentService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { MatchFormat, TournamentType } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

const FORMATS: OptionItem<MatchFormat>[] = [
  { label: 'T20', value: 'T20' },
  { label: 'T10', value: 'T10' },
  { label: 'ODI', value: 'ODI' },
  { label: 'Custom', value: 'Custom' },
];

const TYPES: OptionItem<TournamentType>[] = [
  { label: 'League', value: 'league' },
  { label: 'Knockout', value: 'knockout' },
  { label: 'League + Knockout', value: 'league_knockout' },
];

export default function CreateTournamentScreen() {
  const colors = useThemeColors();
  const { user } = useAuthStore();
  const today = new Date().toISOString().slice(0, 10);

  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [overs, setOvers] = useState('20');
  const [maxTeams, setMaxTeams] = useState('8');
  const [format, setFormat] = useState<MatchFormat>('T20');
  const [type, setType] = useState<TournamentType>('league_knockout');
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!user || name.trim().length < 2) {
      Alert.alert('Validation', 'Please enter a tournament name.');
      return;
    }
    setSaving(true);
    try {
      const created = await tournamentService.createTournament({
        name: name.trim(),
        venue: venue.trim(),
        startDate,
        endDate,
        overs: Math.max(1, Number(overs) || 20),
        matchFormat: format,
        tournamentType: type,
        maxTeams: Math.max(2, Number(maxTeams) || 8),
        adminId: user.id,
      });
      setName('');
      router.replace({ pathname: '/tournament/[id]', params: { id: created.id } });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to create tournament');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer edges={['bottom']}>
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Create Tournament</Text>
        <Input label="Tournament Name *" placeholder="e.g. Premier Cricket Cup" value={name} onChangeText={setName} />
        <Input label="Venue" placeholder="e.g. Central Stadium" value={venue} onChangeText={setVenue} />
        <Input label="Start Date (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} />
        <Input label="End Date (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate} />
        <Input label="Overs per Innings" keyboardType="number-pad" value={overs} onChangeText={setOvers} />
        <Input label="Maximum Teams" keyboardType="number-pad" value={maxTeams} onChangeText={setMaxTeams} />
        <OptionSelector label="Match Format" options={FORMATS} value={format} onChange={setFormat} />
        <OptionSelector label="Tournament Type" options={TYPES} value={type} onChange={setType} />
        <Button title="Create Tournament" onPress={handleCreate} loading={saving} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { ...Typography.h3, marginBottom: Spacing.md },
});
