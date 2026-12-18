import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { teamService } from '@/services/teamService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Team, TeamRole } from '@/types/database';
import { Spacing, Typography } from '@/theme/tokens';

export default function MyTeamsScreen() {
  const colors = useThemeColors();
  const { user } = useAuthStore();

  const [teams, setTeams] = useState<Array<{ team: Team; role: TeamRole; status: string }>>([]);
  const [invitations, setInvitations] = useState<Array<Record<string, unknown>>>([]);
  const [searchResults, setSearchResults] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create team form
  const [showCreate, setShowCreate] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamCity, setTeamCity] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Join / Search
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [myTeams, myInvites] = await Promise.all([
        teamService.getUserTeams(user.id),
        teamService.getUserInvitations(user.id),
      ]);
      setTeams(myTeams);
      setInvitations(myInvites);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  const handleCreateTeam = async () => {
    if (!user || teamName.trim().length < 2) {
      Alert.alert('Validation', 'Enter a team name (at least 2 characters).');
      return;
    }
    setCreating(true);
    try {
      let uploadedLogo: string | null = null;
      if (logoUri) {
        uploadedLogo = await teamService.uploadLogo('teams', logoUri);
      }
      const created = await teamService.createTeam({
        name: teamName.trim(),
        city: teamCity.trim(),
        description: teamDesc.trim(),
        logoUrl: uploadedLogo,
        adminId: user.id,
      });
      setTeamName('');
      setTeamCity('');
      setTeamDesc('');
      setLogoUri(null);
      setShowCreate(false);
      await loadData();
      router.push({ pathname: '/team/[id]', params: { id: created.id } });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to create team');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinById = async () => {
    if (!user || !joinCode.trim()) return;
    setJoining(true);
    try {
      const team = await teamService.requestJoinByTeamPublicId(joinCode, user.id);
      setJoinCode('');
      Alert.alert('Request Sent', `Membership request sent to ${team.name} (${team.public_id}).`);
      loadData();
    } catch (err) {
      Alert.alert('Join Failed', err instanceof Error ? err.message : 'Unable to join team');
    } finally {
      setJoining(false);
    }
  };

  const handleSearch = async () => {
    const list = await teamService.searchTeams(searchQuery);
    setSearchResults(list);
  };

  const handleRespondInvite = async (inv: Record<string, unknown>, accept: boolean) => {
    if (!user) return;
    await teamService.respondToInvitation(
      String(inv.id),
      accept,
      user.id,
      String(inv.target_id),
      String(inv.type),
    );
    loadData();
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.topActions}>
          <Button
            title={showCreate ? 'Close Form' : 'Create New Team'}
            onPress={() => setShowCreate((v) => !v)}
          />
        </View>

        {showCreate ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Create Team</Text>
            <Input
              label="Team Name *"
              placeholder="e.g. Mumbai Strikers"
              value={teamName}
              onChangeText={setTeamName}
            />
            <Input label="City" placeholder="e.g. Mumbai" value={teamCity} onChangeText={setTeamCity} />
            <Input
              label="Description"
              placeholder="Team motto or details"
              multiline
              value={teamDesc}
              onChangeText={setTeamDesc}
            />
            <Button
              title={logoUri ? 'Logo Selected (Change)' : 'Pick Team Logo (Optional)'}
              variant="outline"
              onPress={handlePickLogo}
              style={{ marginBottom: Spacing.md }}
            />
            <Button title="Create Team" onPress={handleCreateTeam} loading={creating} />
          </Card>
        ) : null}

        {invitations.length > 0 ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Pending Invitations</Text>
            {invitations.map((inv) => (
              <View key={String(inv.id)} style={[styles.inviteRow, { borderBottomColor: colors.divider }]}>
                <Text style={[styles.inviteText, { color: colors.text }]}>
                  Invitation ({String(inv.role)})
                </Text>
                <View style={styles.inviteBtns}>
                  <Button
                    title="Accept"
                    onPress={() => handleRespondInvite(inv, true)}
                    style={styles.smallBtn}
                  />
                  <Button
                    title="Reject"
                    variant="outline"
                    onPress={() => handleRespondInvite(inv, false)}
                    style={styles.smallBtn}
                  />
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Join Team by Team ID</Text>
          <Input
            label="Team ID (e.g. TM-A1B2C3)"
            placeholder="TM-XXXXXX"
            autoCapitalize="characters"
            value={joinCode}
            onChangeText={setJoinCode}
          />
          <Button title="Request to Join" onPress={handleJoinById} loading={joining} />
        </Card>

        <Card style={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Search Teams</Text>
          <Input
            placeholder="Search by team name, city, or TM-ID"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          <Button title="Search" variant="outline" onPress={handleSearch} />
          {searchResults.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => router.push({ pathname: '/team/[id]', params: { id: t.id } })}
              style={[styles.teamRow, { borderBottomColor: colors.divider }]}
            >
              <Avatar uri={t.logo_url} name={t.name} size={40} />
              <View style={styles.teamInfo}>
                <Text style={[styles.teamName, { color: colors.text }]}>{t.name}</Text>
                <Text style={[styles.teamMeta, { color: colors.textSecondary }]}>
                  {t.public_id} • {t.city || 'No city'}
                </Text>
              </View>
            </Pressable>
          ))}
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>Your Teams</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : teams.length === 0 ? (
          <Card>
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              You haven't joined or created any teams yet.
            </Text>
          </Card>
        ) : (
          teams.map((item) => (
            <Pressable
              key={item.team.id}
              onPress={() => router.push({ pathname: '/team/[id]', params: { id: item.team.id } })}
            >
              <Card style={styles.teamCard}>
                <View style={styles.teamRowNoBorder}>
                  <Avatar uri={item.team.logo_url} name={item.team.name} size={48} />
                  <View style={styles.teamInfo}>
                    <Text style={[styles.teamName, { color: colors.text }]}>{item.team.name}</Text>
                    <Text style={[styles.teamMeta, { color: colors.primary }]}>
                      {item.team.public_id} • {item.role.toUpperCase()} ({item.status})
                    </Text>
                  </View>
                </View>
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  topActions: { marginBottom: Spacing.md },
  card: { marginBottom: Spacing.md },
  cardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  sectionTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  teamCard: { marginBottom: Spacing.sm },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  teamRowNoBorder: { flexDirection: 'row', alignItems: 'center' },
  teamInfo: { marginLeft: Spacing.md, flex: 1 },
  teamName: { ...Typography.subtitle },
  teamMeta: { ...Typography.caption, marginTop: 2 },
  inviteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  inviteText: { ...Typography.body },
  inviteBtns: { flexDirection: 'row', gap: Spacing.xs },
  smallBtn: { height: 34, paddingHorizontal: Spacing.sm },
  empty: { ...Typography.body },
});
