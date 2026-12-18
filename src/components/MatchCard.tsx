import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { MatchWithTeams } from '@/services/dashboardService';
import { useThemeColors } from '@/store/useThemeStore';
import { Radii, Spacing, Typography } from '@/theme/tokens';

interface MatchCardProps {
  match: MatchWithTeams;
  onPress: () => void;
}

export function MatchCard({ match, onPress }: MatchCardProps) {
  const colors = useThemeColors();

  const statusColorMap: Record<string, string> = {
    live: colors.liveBadge,
    upcoming: colors.info,
    completed: colors.success,
    abandoned: colors.textMuted,
    tied: colors.warning,
  };

  const badgeColor = statusColorMap[match.status] ?? colors.textMuted;

  const getTeamScoreText = (teamId: string) => {
    const inn = match.innings?.find((i) => i.batting_team_id === teamId);
    if (!inn) return 'Yet to bat';
    return `${inn.total_runs}/${inn.total_wickets} (${inn.overs_decimal} ov)`;
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={[styles.metaText, { color: colors.textSecondary }]}>
          {match.match_format} • {match.overs} Ov • {match.venue}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: badgeColor }]}>
          <Text style={styles.statusText}>{match.status.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.teamRow}>
        <View style={styles.teamInfo}>
          <Avatar uri={match.team_a?.logo_url} name={match.team_a?.name} size={32} />
          <Text style={[styles.teamName, { color: colors.text }]} numberOfLines={1}>
            {match.team_a?.name ?? 'Team A'}
          </Text>
        </View>
        <Text style={[styles.scoreText, { color: colors.text }]}>
          {getTeamScoreText(match.team_a_id)}
        </Text>
      </View>

      <View style={styles.teamRow}>
        <View style={styles.teamInfo}>
          <Avatar uri={match.team_b?.logo_url} name={match.team_b?.name} size={32} />
          <Text style={[styles.teamName, { color: colors.text }]} numberOfLines={1}>
            {match.team_b?.name ?? 'Team B'}
          </Text>
        </View>
        <Text style={[styles.scoreText, { color: colors.text }]}>
          {getTeamScoreText(match.team_b_id)}
        </Text>
      </View>

      <View style={[styles.bottomRow, { borderTopColor: colors.divider }]}>
        <Text style={[styles.dateText, { color: colors.textMuted }]}>
          {match.match_date} {match.start_time ? `• ${match.start_time}` : ''}
        </Text>
        {match.result_summary ? (
          <Text style={[styles.resultText, { color: colors.primary }]} numberOfLines={1}>
            {match.result_summary}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  metaText: {
    ...Typography.caption,
    flex: 1,
    marginRight: Spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.full,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  teamRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 5,
  },
  teamInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.sm,
  },
  teamName: {
    ...Typography.subtitle,
    marginLeft: Spacing.sm,
    flex: 1,
  },
  scoreText: {
    ...Typography.subtitle,
    fontVariant: ['tabular-nums'],
  },
  bottomRow: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateText: {
    ...Typography.caption,
  },
  resultText: {
    ...Typography.caption,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
    marginLeft: Spacing.sm,
  },
});
