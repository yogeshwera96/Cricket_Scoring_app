import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { OptionItem, OptionSelector } from '@/components/ui/OptionSelector';
import { teamService } from '@/services/teamService';
import { matchService } from '@/services/matchService';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { MatchFormat, MatchType, Profile, Team } from '@/types/database';
import { Radii, Spacing, Typography } from '@/theme/tokens';

const FORMATS: OptionItem<MatchFormat>[] = [
  { label: 'T20', value: 'T20' },
  { label: 'T10', value: 'T10' },
  { label: 'ODI', value: 'ODI' },
  { label: 'Custom', value: 'Custom' },
];

const MATCH_TYPES: OptionItem<MatchType>[] = [
  { label: 'Friendly', value: 'friendly' },
  { label: 'League', value: 'league' },
  { label: 'Knockout', value: 'knockout' },
  { label: 'Practice', value: 'practice' },
];

export default function StartMatchWizardScreen() {
  const colors = useThemeColors();
  const { user } = useAuthStore();
  const [step, setStep] = useState(1);

  // Step 1: Teams
  const [allTeams, setAllTeams] = useState<Team[]>([]);
  const [teamQuery, setTeamQuery] = useState('');
  const [teamA, setTeamA] = useState<Team | null>(null);
  const [teamB, setTeamB] = useState<Team | null>(null);
  const [selectingSide, setSelectingSide] = useState<'A' | 'B'>('A');
  const [quickTeamName, setQuickTeamName] = useState('');

  // Step 2: Details
  const [venue, setVenue] = useState('Main Cricket Ground');
  const [matchDate, setMatchDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('14:00');
  const [overs, setOvers] = useState('20');
  const [playersPerSide, setPlayersPerSide] = useState('11');
  const [matchFormat, setMatchFormat] = useState<MatchFormat>('T20');
  const [matchType, setMatchType] = useState<MatchType>('friendly');

  // Step 3: Rules
  const [maxOversPerBowler, setMaxOversPerBowler] = useState('4');
  const [powerplayOvers, setPowerplayOvers] = useState('6');
  const [wideRuns, setWideRuns] = useState('1');
  const [noBallRuns, setNoBallRuns] = useState('1');
  const [freeHitOnNoBall, setFreeHitOnNoBall] = useState(true);
  const [superOverEnabled, setSuperOverEnabled] = useState(true);

  // Step 4: Toss
  const [tossWinnerSide, setTossWinnerSide] = useState<'A' | 'B'>('A');
  const [tossDecision, setTossDecision] = useState<'bat' | 'bowl'>('bat');

  // Step 5: Players
  const [teamAPlayers, setTeamAPlayers] = useState<Profile[]>([]);
  const [teamBPlayers, setTeamBPlayers] = useState<Profile[]>([]);
  const [strikerId, setStrikerId] = useState<string>('');
  const [nonStrikerId, setNonStrikerId] = useState<string>('');
  const [bowlerId, setBowlerId] = useState<string>('');
  const [addPlayerCode, setAddPlayerCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    teamService.searchTeams('').then(setAllTeams).catch(() => {});
  }, []);

  useEffect(() => {
    if (step !== 5) return;
    if (teamA) {
      teamService.getTeamDashboardData(teamA.id).then((d) => {
        const list = d.members.map((m) => m.profile);
        setTeamAPlayers(list);
      });
    }
    if (teamB) {
      teamService.getTeamDashboardData(teamB.id).then((d) => {
        const list = d.members.map((m) => m.profile);
        setTeamBPlayers(list);
      });
    }
  }, [step, teamA, teamB]);

  const handleQuickCreateTeam = async () => {
    if (!user || quickTeamName.trim().length < 2) return;
    try {
      const created = await teamService.createTeam({
        name: quickTeamName.trim(),
        adminId: user.id,
      });
      setQuickTeamName('');
      setAllTeams((prev) => [created, ...prev]);
      if (selectingSide === 'A') setTeamA(created);
      else setTeamB(created);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to create team');
    }
  };

  const handleAddPlayerToTeam = async (targetTeam: Team) => {
    if (!addPlayerCode.trim()) return;
    try {
      await teamService.addPlayerByPublicId(targetTeam.id, addPlayerCode);
      setAddPlayerCode('');
      const d = await teamService.getTeamDashboardData(targetTeam.id);
      if (targetTeam.id === teamA?.id) setTeamAPlayers(d.members.map((m) => m.profile));
      else setTeamBPlayers(d.members.map((m) => m.profile));
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Player not found');
    }
  };

  const battingFirstIsA =
    (tossWinnerSide === 'A' && tossDecision === 'bat') ||
    (tossWinnerSide === 'B' && tossDecision === 'bowl');

  const battingPlayers = battingFirstIsA ? teamAPlayers : teamBPlayers;
  const bowlingPlayers = battingFirstIsA ? teamBPlayers : teamAPlayers;

  const handleFinish = async (startImmediately: boolean) => {
    if (!user || !teamA || !teamB) return;
    if (teamA.id === teamB.id) {
      Alert.alert('Invalid Teams', 'Team A and Team B must be different.');
      return;
    }

    setSubmitting(true);
    try {
      const { match, firstInningsId } = await matchService.createMatch({
        teamAId: teamA.id,
        teamBId: teamB.id,
        venue: venue.trim() || 'Main Ground',
        matchDate,
        startTime,
        overs: Math.max(1, Number(overs) || 20),
        playersPerSide: Math.max(2, Number(playersPerSide) || 11),
        matchFormat,
        matchType,
        rules: {
          max_overs_per_bowler: Math.max(1, Number(maxOversPerBowler) || 4),
          powerplay_overs: Math.max(0, Number(powerplayOvers) || 6),
          wide_runs: Math.max(1, Number(wideRuns) || 1),
          no_ball_runs: Math.max(1, Number(noBallRuns) || 1),
          free_hit_on_no_ball: freeHitOnNoBall,
          super_over_enabled: superOverEnabled,
        },
        tossWinnerId: tossWinnerSide === 'A' ? teamA.id : teamB.id,
        tossDecision,
        createdBy: user.id,
        teamAPlayerIds: teamAPlayers.map((p) => p.id),
        teamBPlayerIds: teamBPlayers.map((p) => p.id),
        startImmediately,
      });

      if (startImmediately && firstInningsId) {
        router.replace({
          pathname: '/match/score/[id]',
          params: {
            id: match.id,
            strikerId: strikerId || battingPlayers[0]?.id || user.id,
            nonStrikerId: nonStrikerId || battingPlayers[1]?.id || battingPlayers[0]?.id || user.id,
            bowlerId: bowlerId || bowlingPlayers[0]?.id || user.id,
          },
        });
      } else {
        Alert.alert('Fixture Saved', `${teamA.name} vs ${teamB.name} saved as upcoming.`);
        router.replace('/(drawer)/my-matches');
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to create match');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.stepBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.stepTitle, { color: colors.primary }]}>Step {step} of 6</Text>
        <Text style={[styles.stepSub, { color: colors.textSecondary }]}>
          {['Select Teams', 'Match Details', 'Match Rules', 'Toss', 'Players', 'Fixture'][step - 1]}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {step === 1 && (
          <Card>
            <View style={styles.sideToggle}>
              <Button
                title={`Team A: ${teamA?.name ?? 'Select'}`}
                variant={selectingSide === 'A' ? 'primary' : 'outline'}
                onPress={() => setSelectingSide('A')}
                style={{ flex: 1 }}
              />
              <Button
                title={`Team B: ${teamB?.name ?? 'Select'}`}
                variant={selectingSide === 'B' ? 'primary' : 'outline'}
                onPress={() => setSelectingSide('B')}
                style={{ flex: 1 }}
              />
            </View>

            <Input
              label="Search Teams (Name or TM-ID)"
              placeholder="Search..."
              value={teamQuery}
              onChangeText={(q) => {
                setTeamQuery(q);
                teamService.searchTeams(q).then(setAllTeams).catch(() => {});
              }}
            />

            {allTeams.slice(0, 6).map((t) => (
              <Pressable
                key={t.id}
                onPress={() => {
                  if (selectingSide === 'A') setTeamA(t);
                  else setTeamB(t);
                }}
                style={[styles.pickRow, { borderBottomColor: colors.divider }]}
              >
                <Text style={[styles.pickName, { color: colors.text }]}>{t.name}</Text>
                <Text style={[styles.pickId, { color: colors.primary }]}>{t.public_id}</Text>
              </Pressable>
            ))}

            <View style={styles.quickCreate}>
              <Input
                label="Or Quick-Create Team"
                placeholder="New team name"
                value={quickTeamName}
                onChangeText={setQuickTeamName}
              />
              <Button title="Create & Select" variant="outline" onPress={handleQuickCreateTeam} />
            </View>
          </Card>
        )}

        {step === 2 && (
          <Card>
            <Input label="Venue" value={venue} onChangeText={setVenue} />
            <Input label="Match Date (YYYY-MM-DD)" value={matchDate} onChangeText={setMatchDate} />
            <Input label="Start Time" value={startTime} onChangeText={setStartTime} />
            <Input label="Overs" keyboardType="number-pad" value={overs} onChangeText={setOvers} />
            <Input
              label="Players Per Side"
              keyboardType="number-pad"
              value={playersPerSide}
              onChangeText={setPlayersPerSide}
            />
            <OptionSelector label="Match Format" options={FORMATS} value={matchFormat} onChange={setMatchFormat} />
            <OptionSelector label="Match Type" options={MATCH_TYPES} value={matchType} onChange={setMatchType} />
          </Card>
        )}

        {step === 3 && (
          <Card>
            <Input
              label="Max Overs Per Bowler"
              keyboardType="number-pad"
              value={maxOversPerBowler}
              onChangeText={setMaxOversPerBowler}
            />
            <Input
              label="Powerplay Overs"
              keyboardType="number-pad"
              value={powerplayOvers}
              onChangeText={setPowerplayOvers}
            />
            <Input label="Wide Runs" keyboardType="number-pad" value={wideRuns} onChangeText={setWideRuns} />
            <Input label="No-Ball Runs" keyboardType="number-pad" value={noBallRuns} onChangeText={setNoBallRuns} />
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.text }]}>Free Hit on No-Ball</Text>
              <Switch value={freeHitOnNoBall} onValueChange={setFreeHitOnNoBall} />
            </View>
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.text }]}>Super Over Enabled</Text>
              <Switch value={superOverEnabled} onValueChange={setSuperOverEnabled} />
            </View>
          </Card>
        )}

        {step === 4 && (
          <Card>
            <OptionSelector
              label="Toss Winner"
              options={[
                { label: teamA?.name ?? 'Team A', value: 'A' },
                { label: teamB?.name ?? 'Team B', value: 'B' },
              ]}
              value={tossWinnerSide}
              onChange={setTossWinnerSide}
            />
            <OptionSelector
              label="Decision"
              options={[
                { label: 'Bat First', value: 'bat' },
                { label: 'Bowl First', value: 'bowl' },
              ]}
              value={tossDecision}
              onChange={setTossDecision}
            />
          </Card>
        )}

        {step === 5 && (
          <Card>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Select Opening Players (Optional: add by PLY-ID)
            </Text>
            <Input
              placeholder="Add player by PLY-XXXXXX"
              autoCapitalize="characters"
              value={addPlayerCode}
              onChangeText={setAddPlayerCode}
            />
            <View style={styles.sideToggle}>
              {teamA ? (
                <Button
                  title={`Add to ${teamA.name}`}
                  variant="outline"
                  onPress={() => handleAddPlayerToTeam(teamA)}
                  style={{ flex: 1 }}
                />
              ) : null}
              {teamB ? (
                <Button
                  title={`Add to ${teamB.name}`}
                  variant="outline"
                  onPress={() => handleAddPlayerToTeam(teamB)}
                  style={{ flex: 1 }}
                />
              ) : null}
            </View>

            <Text style={[styles.subHeader, { color: colors.primary }]}>Opening Striker</Text>
            <View style={styles.pillWrap}>
              {battingPlayers.map((p) => (
                <Pressable
                  key={`s-${p.id}`}
                  onPress={() => setStrikerId(p.id)}
                  style={[
                    styles.playerPill,
                    {
                      backgroundColor: strikerId === p.id ? colors.primary : colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: strikerId === p.id ? '#FFF' : colors.text, fontSize: 12 }}>
                    {p.full_name}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.subHeader, { color: colors.primary }]}>Opening Non-Striker</Text>
            <View style={styles.pillWrap}>
              {battingPlayers.map((p) => (
                <Pressable
                  key={`ns-${p.id}`}
                  onPress={() => setNonStrikerId(p.id)}
                  style={[
                    styles.playerPill,
                    {
                      backgroundColor: nonStrikerId === p.id ? colors.primary : colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: nonStrikerId === p.id ? '#FFF' : colors.text, fontSize: 12 }}>
                    {p.full_name}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.subHeader, { color: colors.info }]}>Opening Bowler</Text>
            <View style={styles.pillWrap}>
              {bowlingPlayers.map((p) => (
                <Pressable
                  key={`bw-${p.id}`}
                  onPress={() => setBowlerId(p.id)}
                  style={[
                    styles.playerPill,
                    {
                      backgroundColor: bowlerId === p.id ? colors.info : colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: bowlerId === p.id ? '#FFF' : colors.text, fontSize: 12 }}>
                    {p.full_name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>
        )}

        {step === 6 && (
          <Card>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Match Summary</Text>
            <Text style={[styles.summaryLine, { color: colors.text }]}>
              {teamA?.name} vs {teamB?.name}
            </Text>
            <Text style={[styles.summaryMeta, { color: colors.textSecondary }]}>
              {matchFormat} • {overs} Overs • {venue} • {matchDate}
            </Text>
            <Button
              title="Start Match Now"
              onPress={() => handleFinish(true)}
              loading={submitting}
              style={{ marginTop: Spacing.lg, marginBottom: Spacing.sm }}
            />
            <Button
              title="Save as Upcoming Fixture"
              variant="outline"
              onPress={() => handleFinish(false)}
              loading={submitting}
            />
          </Card>
        )}

        <View style={styles.navRow}>
          {step > 1 ? (
            <Button title="Previous" variant="outline" onPress={() => setStep((s) => s - 1)} style={{ flex: 1 }} />
          ) : null}
          {step < 6 ? (
            <Button
              title="Next"
              onPress={() => {
                if (step === 1 && (!teamA || !teamB)) {
                  Alert.alert('Select Teams', 'Please select both Team A and Team B.');
                  return;
                }
                setStep((s) => s + 1);
              }}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  stepBar: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepTitle: { ...Typography.subtitle },
  stepSub: { ...Typography.caption, fontWeight: '600' },
  scroll: { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  sideToggle: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },
  pickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  pickName: { ...Typography.body, fontWeight: '600' },
  pickId: { ...Typography.caption, fontWeight: '700' },
  quickCreate: { marginTop: Spacing.lg },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  switchLabel: { ...Typography.body },
  cardTitle: { ...Typography.subtitle, marginBottom: Spacing.sm },
  subHeader: { ...Typography.caption, fontWeight: '700', marginTop: Spacing.md, marginBottom: 6 },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  playerPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.full,
    borderWidth: 1,
  },
  summaryLine: { ...Typography.h3, marginBottom: 4 },
  summaryMeta: { ...Typography.body },
  navRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.lg },
});
