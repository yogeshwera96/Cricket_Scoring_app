import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { WagonWheelSvg } from '@/components/WagonWheelSvg';
import {
  evaluateMatchResult,
  isDismissalAllowedOnFreeHit,
  replayInnings,
  ScoringDeliveryInput,
} from '@/engine/scoringEngine';
import { matchService } from '@/services/matchService';
import { saveLocalMatchSnapshot } from '@/offline/sqliteDb';
import { useNetworkSync } from '@/offline/useNetworkSync';
import { useThemeColors } from '@/store/useThemeStore';
import { DismissalType, ExtraType, Innings, Match, Profile, Team, WagonWheelShot } from '@/types/database';
import { Radii, Spacing, Typography } from '@/theme/tokens';

const DISMISSALS: { label: string; value: DismissalType }[] = [
  { label: 'Bowled', value: 'bowled' },
  { label: 'Caught', value: 'caught' },
  { label: 'LBW', value: 'lbw' },
  { label: 'Run Out', value: 'run_out' },
  { label: 'Stumped', value: 'stumped' },
  { label: 'Hit Wicket', value: 'hit_wicket' },
  { label: 'Hit Ball Twice', value: 'hit_ball_twice' },
  { label: 'Obstructing Field', value: 'obstructing_field' },
  { label: 'Timed Out', value: 'timed_out' },
  { label: 'Retired Out', value: 'retired_out' },
  { label: 'Retired Hurt', value: 'retired_hurt' },
];

export default function LiveScoringScreen() {
  const { id, strikerId: initStriker, nonStrikerId: initNonStriker, bowlerId: initBowler } =
    useLocalSearchParams<{
      id: string;
      strikerId?: string;
      nonStrikerId?: string;
      bowlerId?: string;
    }>();

  const colors = useThemeColors();
  const { syncState, pendingCount, queueAndSyncDelivery, flushQueue } = useNetworkSync(id ?? '');
  const [loading, setLoading] = useState(true);
  const [match, setMatch] = useState<(Match & { team_a: Team; team_b: Team }) | null>(null);
  const [inningsList, setInningsList] = useState<Innings[]>([]);
  const [players, setPlayers] = useState<Array<{ team_id: string; player_id: string; profile: Profile }>>([]);
  const [events, setEvents] = useState<ScoringDeliveryInput[]>([]);
  const [wagonShots, setWagonShots] = useState<WagonWheelShot[]>([]);

  const [manualStriker, setManualStriker] = useState<string>(initStriker ?? '');
  const [manualNonStriker, setManualNonStriker] = useState<string>(initNonStriker ?? '');
  const [manualBowler, setManualBowler] = useState<string>(initBowler ?? '');
  const [nextPlayers, setNextPlayers] = useState<{ incomingBatterId?: string; nextBowlerId?: string }>({});

  // Modals
  const [extraModal, setExtraModal] = useState<ExtraType | null>(null);
  const [wicketModal, setWicketModal] = useState(false);
  const [selectedDismissal, setSelectedDismissal] = useState<DismissalType>('caught');
  const [dismissedSide, setDismissedSide] = useState<'striker' | 'non_striker'>('striker');
  const [incomingBatterId, setIncomingBatterId] = useState('');
  const [bowlerModal, setBowlerModal] = useState(false);
  const [wagonModal, setWagonModal] = useState(false);
  const [lastDeliveryContext, setLastDeliveryContext] = useState<{
    deliveryId: string | null;
    batsmanId: string;
    runs: number;
  } | null>(null);

  const loadSession = useCallback(async () => {
    if (!id) return;
    try {
      const data = await matchService.loadScoringSession(id);
      await saveLocalMatchSnapshot(id, data).catch(() => {});
      setMatch(data.match);
      setInningsList(data.innings);
      setPlayers(data.players);

      const currentInn = data.innings[data.innings.length - 1];
      if (currentInn) {
        const innEvents: ScoringDeliveryInput[] = data.deliveries
          .filter((d) => d.innings_id === currentInn.id)
          .map((d) => ({
            clientEventId: String(d.client_event_id),
            strikerId: String(d.striker_id),
            nonStrikerId: String(d.non_striker_id),
            bowlerId: String(d.bowler_id),
            runsBatter: Number(d.runs_batter),
            runsExtras: Number(d.runs_extras),
            extraType: d.extra_type as ExtraType,
            isWicket: Boolean(d.is_wicket),
            dismissalType: (d.dismissal_type as DismissalType | null) ?? null,
            dismissedPlayerId: (d.dismissed_player_id as string | null) ?? null,
            fielderId: (d.fielder_id as string | null) ?? null,
          }));
        setEvents(innEvents);

        const batPlayers = data.players.filter((p) => p.team_id === currentInn.batting_team_id);
        const bowlPlayers = data.players.filter((p) => p.team_id === currentInn.bowling_team_id);
        if (!manualStriker && batPlayers[0]) setManualStriker(batPlayers[0].player_id);
        if (!manualNonStriker && (batPlayers[1] || batPlayers[0])) {
          setManualNonStriker((batPlayers[1] ?? batPlayers[0]).player_id);
        }
        if (!manualBowler && bowlPlayers[0]) setManualBowler(bowlPlayers[0].player_id);
      }
    } finally {
      setLoading(false);
    }
  }, [id, manualBowler, manualNonStriker, manualStriker]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const currentInnings = inningsList[inningsList.length - 1] ?? null;

  const state = useMemo(() => {
    if (!match || !currentInnings) return null;
    const firstEv = events[0];
    return replayInnings(
      {
        overs: match.overs,
        playersPerSide: match.players_per_side,
        rules: match.rules,
        targetRuns: currentInnings.target_runs,
        openingStrikerId: firstEv?.strikerId ?? manualStriker,
        openingNonStrikerId: firstEv?.nonStrikerId ?? manualNonStriker,
        openingBowlerId: firstEv?.bowlerId ?? manualBowler,
      },
      events,
      nextPlayers,
    );
  }, [match, currentInnings, events, manualStriker, manualNonStriker, manualBowler, nextPlayers]);

  const playerName = (pid: string) => {
    const found = players.find((p) => p.player_id === pid);
    return found?.profile?.full_name ?? 'Player';
  };

  const commitDelivery = async (input: Omit<ScoringDeliveryInput, 'clientEventId' | 'strikerId' | 'nonStrikerId' | 'bowlerId'>) => {
    if (!match || !currentInnings || !state) return;
    const activeStriker = state.strikerId || manualStriker;
    const activeNonStriker = state.nonStrikerId || manualNonStriker;
    const activeBowler = state.currentBowlerId || manualBowler;

    if (!activeStriker || !activeNonStriker || !activeBowler) {
      Alert.alert('Players Missing', 'Ensure striker, non-striker, and bowler are selected.');
      return;
    }

    const ev: ScoringDeliveryInput = {
      ...input,
      clientEventId: Crypto.randomUUID(),
      strikerId: activeStriker,
      nonStrikerId: activeNonStriker,
      bowlerId: activeBowler,
    };

    const nextEvents = [...events, ev];
    setEvents(nextEvents);
    setNextPlayers({});

    const nextState = replayInnings(
      {
        overs: match.overs,
        playersPerSide: match.players_per_side,
        rules: match.rules,
        targetRuns: currentInnings.target_runs,
        openingStrikerId: nextEvents[0].strikerId,
        openingNonStrikerId: nextEvents[0].nonStrikerId,
        openingBowlerId: nextEvents[0].bowlerId,
      },
      nextEvents,
    );

    const lastComputed = nextState.deliveries[nextState.deliveries.length - 1];
    try {
      await queueAndSyncDelivery({
        inningsId: currentInnings.id,
        delivery: lastComputed,
      });
      setLastDeliveryContext({
        deliveryId: null,
        batsmanId: activeStriker,
        runs: input.runsBatter,
      });
    } catch {
      // Delivery is safely queued in SQLite
    }

    if (nextState.isOverComplete) {
      setBowlerModal(true);
    }
  };

  const handleUndo = async () => {
    if (!currentInnings || events.length === 0) return;
    setEvents((prev) => prev.slice(0, -1));
    try {
      await matchService.undoLastDeliveryRpc(currentInnings.id);
    } catch (err) {
      Alert.alert('Undo Error', err instanceof Error ? err.message : 'Unable to undo');
    }
  };

  const handleEndInningsOrMatch = async () => {
    if (!match || !currentInnings || !state) return;
    if (currentInnings.innings_number === 1) {
      const nextInn = await matchService.startSecondInnings({
        matchId: match.id,
        firstInningsId: currentInnings.id,
        battingTeamId: currentInnings.bowling_team_id,
        bowlingTeamId: currentInnings.batting_team_id,
        targetRuns: state.totalRuns + 1,
      });
      setInningsList((prev) => [...prev, nextInn]);
      setEvents([]);
      const batPlayers = players.filter((p) => p.team_id === nextInn.batting_team_id);
      const bowlPlayers = players.filter((p) => p.team_id === nextInn.bowling_team_id);
      setManualStriker(batPlayers[0]?.player_id ?? '');
      setManualNonStriker((batPlayers[1] ?? batPlayers[0])?.player_id ?? '');
      setManualBowler(bowlPlayers[0]?.player_id ?? '');
      setNextPlayers({});
    } else {
      const firstInn = inningsList[0];
      const res = evaluateMatchResult({
        teamAId: match.team_a_id,
        teamAName: match.team_a.name,
        teamBId: match.team_b_id,
        teamBName: match.team_b.name,
        firstInningsTeamId: firstInn.batting_team_id,
        firstInningsRuns: firstInn.total_runs,
        secondInningsTeamId: currentInnings.batting_team_id,
        secondInningsRuns: state.totalRuns,
        secondInningsWickets: state.totalWickets,
        playersPerSide: match.players_per_side,
      });
      await matchService.completeMatch({
        matchId: match.id,
        secondInningsId: currentInnings.id,
        status: res.status,
        winnerTeamId: res.winnerTeamId,
        resultSummary: res.resultSummary,
      });
      Alert.alert('Match Completed', res.resultSummary, [
        { text: 'View Scorecard', onPress: () => router.replace({ pathname: '/match/[id]', params: { id: match.id } }) },
      ]);
    }
  };

  if (loading || !match || !currentInnings || !state) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const battingTeamName =
    currentInnings.batting_team_id === match.team_a_id ? match.team_a.name : match.team_b.name;
  const battingSquad = players.filter((p) => p.team_id === currentInnings.batting_team_id);
  const bowlingSquad = players.filter((p) => p.team_id === currentInnings.bowling_team_id);

  const strikerStats = state.batters.find((b) => b.playerId === state.strikerId);
  const nonStrikerStats = state.batters.find((b) => b.playerId === state.nonStrikerId);
  const bowlerStats = state.bowlers.find((bw) => bw.playerId === state.currentBowlerId);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={[styles.topHeader, { backgroundColor: colors.primaryDark }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.headerTeam} numberOfLines={1}>
          {battingTeamName} • {currentInnings.innings_number === 1 ? '1st Inn' : '2nd Inn'}
        </Text>
        <Pressable onPress={() => setWagonModal(true)} hitSlop={8}>
          <Ionicons name="analytics-outline" size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      <Pressable
        onPress={flushQueue}
        style={[
          styles.syncBanner,
          {
            backgroundColor:
              syncState === 'conflict'
                ? colors.danger
                : syncState === 'offline' || syncState === 'error'
                  ? colors.warning
                  : colors.primaryLight,
          },
        ]}
      >
        <Text
          style={{
            color: syncState === 'synced' || syncState === 'syncing' ? colors.primaryDark : '#FFFFFF',
            fontSize: 12,
            fontWeight: '700',
          }}
        >
          {syncState === 'synced' && '● Online & Synced'}
          {syncState === 'syncing' && `↻ Syncing ${pendingCount} delivery(s)...`}
          {syncState === 'offline' && `○ Offline Mode (${pendingCount} queued locally)`}
          {syncState === 'conflict' && '⚠ Scorer Lock Conflict — Tap to Retry'}
          {syncState === 'error' && `⚠ Sync Retry Pending (${pendingCount}) — Tap to Retry`}
        </Text>
      </Pressable>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Score Banner */}
        <Card style={styles.scoreCard}>
          <View style={styles.scoreMainRow}>
            <Text style={[styles.scoreHero, { color: colors.text }]}>
              {state.totalRuns}/{state.totalWickets}
            </Text>
            <Text style={[styles.oversText, { color: colors.textSecondary }]}>
              ({state.oversFormatted} / {match.overs} ov)
            </Text>
            {state.isFreeHit ? (
              <View style={[styles.freeHitBadge, { backgroundColor: colors.danger }]}>
                <Text style={styles.freeHitText}>FREE HIT</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.ratesRow}>
            <Text style={[styles.rateText, { color: colors.textSecondary }]}>
              CRR: {state.currentRunRate}
            </Text>
            {currentInnings.target_runs ? (
              <Text style={[styles.rateText, { color: colors.primary }]}>
                Target: {currentInnings.target_runs} • Need {state.runsNeeded} off {state.ballsRemaining}b (RRR:{' '}
                {state.requiredRunRate ?? 0})
              </Text>
            ) : null}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.ballStrip}>
            {state.deliveries.slice(-12).map((d) => (
              <View
                key={d.clientEventId}
                style={[
                  styles.ballChip,
                  {
                    backgroundColor: d.isWicket
                      ? colors.danger
                      : d.isFour || d.isSix
                        ? colors.primary
                        : colors.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={{
                    color: d.isWicket || d.isFour || d.isSix ? '#FFFFFF' : colors.text,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {d.label}
                </Text>
              </View>
            ))}
          </ScrollView>
        </Card>

        {/* Active Batters & Bowler */}
        <Card style={styles.card}>
          <View style={styles.playerRow}>
            <Text style={[styles.playerName, { color: colors.primary }]}>
              ★ {playerName(state.strikerId)}
            </Text>
            <Text style={[styles.playerFig, { color: colors.text }]}>
              {strikerStats?.runs ?? 0} ({strikerStats?.ballsFaced ?? 0}) • SR {strikerStats?.strikeRate ?? 0}
            </Text>
          </View>
          <View style={styles.playerRow}>
            <Text style={[styles.playerName, { color: colors.text }]}>
              {playerName(state.nonStrikerId)}
            </Text>
            <Text style={[styles.playerFig, { color: colors.textSecondary }]}>
              {nonStrikerStats?.runs ?? 0} ({nonStrikerStats?.ballsFaced ?? 0})
            </Text>
          </View>
          <View style={[styles.playerRow, { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 8, marginTop: 4 }]}>
            <Text style={[styles.playerName, { color: colors.info }]}>
              Bowler: {playerName(state.currentBowlerId)}
            </Text>
            <Text style={[styles.playerFig, { color: colors.text }]}>
              {bowlerStats?.overs ?? '0.0'}-{bowlerStats?.maidens ?? 0}-{bowlerStats?.runsConceded ?? 0}-{bowlerStats?.wickets ?? 0}
            </Text>
          </View>
        </Card>

        {state.isInningsComplete ? (
          <Card style={styles.card}>
            <Text style={[styles.completeTitle, { color: colors.primary }]}>Innings Complete!</Text>
            <Button
              title={currentInnings.innings_number === 1 ? 'Start 2nd Innings' : 'Complete Match'}
              onPress={handleEndInningsOrMatch}
            />
          </Card>
        ) : (
          <Card style={styles.card}>
            {/* Runs Keypad */}
            <View style={styles.keypadRow}>
              {[0, 1, 2, 3, 4, 5, 6].map((r) => (
                <Pressable
                  key={r}
                  onPress={() =>
                    commitDelivery({
                      runsBatter: r,
                      runsExtras: 0,
                      extraType: 'none',
                      isWicket: false,
                    })
                  }
                  style={[
                    styles.runKey,
                    {
                      backgroundColor: r === 4 || r === 6 ? colors.primary : colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.runKeyText,
                      { color: r === 4 || r === 6 ? '#FFFFFF' : colors.text },
                    ]}
                  >
                    {r}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Extras Keypad */}
            <View style={styles.extrasRow}>
              {(
                [
                  ['WD', 'wide'],
                  ['NB', 'no_ball'],
                  ['B', 'bye'],
                  ['LB', 'leg_bye'],
                  ['PEN', 'penalty'],
                ] as [string, ExtraType][]
              ).map(([lbl, type]) => (
                <Pressable
                  key={type}
                  onPress={() => setExtraModal(type)}
                  style={[styles.extraKey, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                >
                  <Text style={[styles.extraKeyText, { color: colors.text }]}>{lbl}</Text>
                </Pressable>
              ))}
            </View>

            {/* Wicket / Undo / Bowler / Shot Map */}
            <View style={styles.actionRow}>
              <Button
                title="WICKET"
                variant="danger"
                onPress={() => setWicketModal(true)}
                style={{ flex: 1 }}
              />
              <Button
                title="UNDO"
                variant="outline"
                onPress={handleUndo}
                disabled={events.length === 0}
                style={{ flex: 1 }}
              />
            </View>
            <View style={[styles.actionRow, { marginTop: Spacing.sm }]}>
              <Button
                title="Change Bowler"
                variant="secondary"
                onPress={() => setBowlerModal(true)}
                style={{ flex: 1 }}
              />
              <Button
                title="Tap Wagon Wheel"
                variant="secondary"
                onPress={() => setWagonModal(true)}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        )}
      </ScrollView>

      {/* Extras Runs Modal */}
      <Modal visible={extraModal !== null} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {extraModal?.toUpperCase()} — Additional Runs
            </Text>
            <View style={styles.keypadRow}>
              {[0, 1, 2, 3, 4, 6].map((extraAdd) => (
                <Pressable
                  key={extraAdd}
                  onPress={() => {
                    const type = extraModal!;
                    setExtraModal(null);
                    if (type === 'wide') {
                      commitDelivery({
                        runsBatter: 0,
                        runsExtras: match.rules.wide_runs + extraAdd,
                        extraType: 'wide',
                        isWicket: false,
                      });
                    } else if (type === 'no_ball') {
                      commitDelivery({
                        runsBatter: extraAdd,
                        runsExtras: match.rules.no_ball_runs,
                        extraType: 'no_ball',
                        isWicket: false,
                      });
                    } else {
                      commitDelivery({
                        runsBatter: 0,
                        runsExtras: Math.max(1, extraAdd),
                        extraType: type,
                        isWicket: false,
                      });
                    }
                  }}
                  style={[styles.runKey, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
                >
                  <Text style={[styles.runKeyText, { color: colors.primary }]}>+{extraAdd}</Text>
                </Pressable>
              ))}
            </View>
            <Button title="Cancel" variant="ghost" onPress={() => setExtraModal(null)} />
          </Card>
        </View>
      </Modal>

      {/* Wicket Modal */}
      <Modal visible={wicketModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Record Wicket</Text>
            <View style={styles.pillWrap}>
              {DISMISSALS.filter((d) => !state.isFreeHit || isDismissalAllowedOnFreeHit(d.value)).map((d) => (
                <Pressable
                  key={d.value}
                  onPress={() => setSelectedDismissal(d.value)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: selectedDismissal === d.value ? colors.danger : colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: selectedDismissal === d.value ? '#FFF' : colors.text, fontSize: 12 }}>
                    {d.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {selectedDismissal === 'run_out' ? (
              <View style={styles.actionRow}>
                <Button
                  title="Striker Out"
                  variant={dismissedSide === 'striker' ? 'danger' : 'outline'}
                  onPress={() => setDismissedSide('striker')}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Non-Striker Out"
                  variant={dismissedSide === 'non_striker' ? 'danger' : 'outline'}
                  onPress={() => setDismissedSide('non_striker')}
                  style={{ flex: 1 }}
                />
              </View>
            ) : null}

            <Text style={[styles.subLabel, { color: colors.textSecondary }]}>Incoming Batter</Text>
            <View style={styles.pillWrap}>
              {battingSquad
                .filter((p) => p.player_id !== state.strikerId && p.player_id !== state.nonStrikerId)
                .map((p) => (
                  <Pressable
                    key={p.player_id}
                    onPress={() => setIncomingBatterId(p.player_id)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: incomingBatterId === p.player_id ? colors.primary : colors.surfaceElevated,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: incomingBatterId === p.player_id ? '#FFF' : colors.text, fontSize: 12 }}>
                      {p.profile.full_name}
                    </Text>
                  </Pressable>
                ))}
            </View>

            <Button
              title="Confirm Wicket"
              variant="danger"
              onPress={() => {
                const dismissedId =
                  selectedDismissal === 'run_out' && dismissedSide === 'non_striker'
                    ? state.nonStrikerId
                    : state.strikerId;
                setWicketModal(false);
                if (incomingBatterId) {
                  setNextPlayers((prev) => ({ ...prev, incomingBatterId }));
                }
                commitDelivery({
                  runsBatter: 0,
                  runsExtras: 0,
                  extraType: 'none',
                  isWicket: true,
                  dismissalType: selectedDismissal,
                  dismissedPlayerId: dismissedId,
                });
                setIncomingBatterId('');
              }}
              style={{ marginBottom: Spacing.xs }}
            />
            <Button title="Cancel" variant="ghost" onPress={() => setWicketModal(false)} />
          </Card>
        </View>
      </Modal>

      {/* Bowler Change Modal */}
      <Modal visible={bowlerModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Select Next Bowler</Text>
            {bowlingSquad.map((p) => (
              <Pressable
                key={p.player_id}
                onPress={() => {
                  setNextPlayers((prev) => ({ ...prev, nextBowlerId: p.player_id }));
                  setManualBowler(p.player_id);
                  setBowlerModal(false);
                }}
                style={[styles.bowlerPickRow, { borderBottomColor: colors.divider }]}
              >
                <Text style={[styles.playerName, { color: colors.text }]}>{p.profile.full_name}</Text>
              </Pressable>
            ))}
            <Button title="Close" variant="ghost" onPress={() => setBowlerModal(false)} />
          </Card>
        </View>
      </Modal>

      {/* Interactive Wagon Wheel Modal */}
      <Modal visible={wagonModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <Card style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Tap Shot Direction on Ground
            </Text>
            <WagonWheelSvg
              shots={wagonShots}
              size={260}
              interactive
              onSelectCoord={async ({ x, y, direction }) => {
                const shotClientId = Crypto.randomUUID();
                const batsmanId = lastDeliveryContext?.batsmanId ?? state.strikerId;
                const runs = lastDeliveryContext?.runs ?? 0;
                const newShot: WagonWheelShot = {
                  id: shotClientId,
                  client_event_id: shotClientId,
                  match_id: match.id,
                  innings_id: currentInnings.id,
                  delivery_id: lastDeliveryContext?.deliveryId ?? null,
                  batsman_id: batsmanId,
                  shot_direction: direction,
                  coord_x: x,
                  coord_y: y,
                  runs,
                  is_boundary: runs === 4,
                  is_six: runs === 6,
                  shot_type: null,
                  created_at: new Date().toISOString(),
                };
                setWagonShots((prev) => [...prev, newShot]);
                setWagonModal(false);
                try {
                  await matchService.recordWagonWheelShot({
                    clientEventId: shotClientId,
                    matchId: match.id,
                    inningsId: currentInnings.id,
                    deliveryId: lastDeliveryContext?.deliveryId,
                    batsmanId,
                    coordX: x,
                    coordY: y,
                    direction,
                    runs,
                    isBoundary: runs === 4,
                    isSix: runs === 6,
                  });
                } catch {
                  // Ignore transient sync error
                }
              }}
            />
            <Button title="Close" variant="ghost" onPress={() => setWagonModal(false)} />
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
  },
  headerTeam: { ...Typography.subtitle, color: '#FFFFFF', flex: 1, marginHorizontal: Spacing.md },
  syncBanner: {
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  scroll: { padding: Spacing.md },
  scoreCard: { marginBottom: Spacing.md },
  scoreMainRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.sm },
  scoreHero: { ...Typography.scoreHero },
  oversText: { ...Typography.subtitle },
  freeHitBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: Radii.full },
  freeHitText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  ratesRow: { marginTop: 4, marginBottom: Spacing.sm },
  rateText: { ...Typography.caption, fontWeight: '600' },
  ballStrip: { flexDirection: 'row', marginTop: 4 },
  ballChip: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginRight: 6,
  },
  card: { marginBottom: Spacing.md },
  playerRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  playerName: { ...Typography.subtitle, flex: 1 },
  playerFig: { ...Typography.caption, fontWeight: '700' },
  completeTitle: { ...Typography.h3, textAlign: 'center', marginBottom: Spacing.md },
  keypadRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.sm },
  runKey: {
    width: '22.5%',
    height: 48,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  runKeyText: { ...Typography.h3 },
  extrasRow: { flexDirection: 'row', gap: Spacing.xs, marginBottom: Spacing.md },
  extraKey: {
    flex: 1,
    height: 40,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extraKeyText: { ...Typography.caption, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: Spacing.sm },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  modalCard: { maxHeight: '85%' },
  modalTitle: { ...Typography.h3, marginBottom: Spacing.md, textAlign: 'center' },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginBottom: Spacing.md },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: Radii.full, borderWidth: 1 },
  subLabel: { ...Typography.caption, fontWeight: '700', marginBottom: 6 },
  bowlerPickRow: { paddingVertical: 12, borderBottomWidth: 1 },
});
