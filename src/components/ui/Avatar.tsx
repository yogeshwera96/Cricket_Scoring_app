import React from 'react';
import { Image, ImageStyle, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useThemeColors } from '@/store/useThemeStore';

interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
}

export function Avatar({ uri, name, size = 48, style, imageStyle }: AvatarProps) {
  const colors = useThemeColors();
  const initials = (name ?? 'CP')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  if (uri) {
    return (
      <View style={style}>
        <Image
          source={{ uri }}
          style={[
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: colors.primaryLight,
            },
            imageStyle,
          ]}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.primaryLight,
          borderColor: colors.primary,
        },
        style,
      ]}
    >
      <Text style={[styles.initials, { color: colors.primary, fontSize: size * 0.36 }]}>
        {initials || 'CP'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  initials: {
    fontWeight: '700',
  },
});
