import React from 'react';
import { GestureResponderEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { WagonWheelShot } from '@/types/database';
import { useThemeColors } from '@/store/useThemeStore';
import { Spacing, Typography } from '@/theme/tokens';

interface WagonWheelSvgProps {
  shots: WagonWheelShot[];
  size?: number;
  interactive?: boolean;
  onSelectCoord?: (coord: { x: number; y: number; direction: string }) => void;
  filter?: 'all' | 'boundaries' | 'sixes' | 'running';
}

export function classifyShotDirection(x: number, y: number): string {
  const dx = x - 0.5;
  const dy = y - 0.5;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angleDeg >= -22.5 && angleDeg < 22.5) return 'Point / Cover';
  if (angleDeg >= 22.5 && angleDeg < 67.5) return 'Extra Cover / Mid-Off';
  if (angleDeg >= 67.5 && angleDeg < 112.5) return 'Straight Down Ground';
  if (angleDeg >= 112.5 && angleDeg < 157.5) return 'Mid-On / Mid-Wicket';
  if (angleDeg >= 157.5 || angleDeg < -157.5) return 'Square Leg';
  if (angleDeg >= -157.5 && angleDeg < -112.5) return 'Fine Leg';
  if (angleDeg >= -112.5 && angleDeg < -67.5) return 'Third Man / Behind';
  return 'Third Man / Gully';
}

export function WagonWheelSvg({
  shots,
  size = 250,
  interactive = false,
  onSelectCoord,
  filter = 'all',
}: WagonWheelSvgProps) {
  const colors = useThemeColors();
  const center = size / 2;
  const outerRadius = size * 0.46;
  const innerRadius = size * 0.24;

  const filteredShots = shots.filter((s) => {
    if (filter === 'boundaries') return s.is_boundary || s.runs === 4;
    if (filter === 'sixes') return s.is_six || s.runs === 6;
    if (filter === 'running') return !s.is_boundary && !s.is_six && s.runs > 0;
    return true;
  });

  const handlePress = (evt: GestureResponderEvent) => {
    if (!interactive || !onSelectCoord) return;
    const { locationX, locationY } = evt.nativeEvent;
    const x = Math.max(0, Math.min(1, Number((locationX / size).toFixed(4))));
    const y = Math.max(0, Math.min(1, Number((locationY / size).toFixed(4))));
    onSelectCoord({ x, y, direction: classifyShotDirection(x, y) });
  };

  const getShotColor = (shot: WagonWheelShot) => {
    if (shot.is_six || shot.runs === 6) return '#EF4444';
    if (shot.is_boundary || shot.runs === 4) return '#3B82F6';
    return '#FACC15';
  };

  return (
    <View style={styles.container}>
      <Pressable onPress={handlePress} disabled={!interactive}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={outerRadius}
            fill={colors.cricketOutfield}
            stroke={colors.cricketBoundary}
            strokeWidth={2}
          />
          <Circle
            cx={center}
            cy={center}
            r={innerRadius}
            fill="none"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth={1.5}
            strokeDasharray="4,4"
          />
          <Rect
            x={center - 8}
            y={center - 24}
            width={16}
            height={48}
            rx={2}
            fill={colors.cricketPitch}
          />
          {filteredShots.map((shot) => (
            <React.Fragment key={shot.id}>
              <Line
                x1={center}
                y1={center - 12}
                x2={shot.coord_x * size}
                y2={shot.coord_y * size}
                stroke={getShotColor(shot)}
                strokeWidth={shot.is_six || shot.is_boundary ? 2.5 : 1.5}
                strokeOpacity={0.9}
              />
              <Circle
                cx={shot.coord_x * size}
                cy={shot.coord_y * size}
                r={3.5}
                fill={getShotColor(shot)}
              />
            </React.Fragment>
          ))}
        </Svg>
      </Pressable>

      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#FACC15' }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>1s/2s/3s</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#3B82F6' }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>4s</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: '#EF4444' }]} />
          <Text style={[styles.legendText, { color: colors.textSecondary }]}>6s</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  legendRow: {
    flexDirection: 'row',
    gap: Spacing.lg,
    marginTop: Spacing.sm,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
  legendText: { ...Typography.caption },
});
