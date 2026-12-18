import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Drawer } from 'expo-router/drawer';
import {
  DrawerContentComponentProps,
  DrawerContentScrollView,
  DrawerItemList,
} from '@react-navigation/drawer';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Avatar } from '@/components/ui/Avatar';
import { useAuthStore } from '@/store/useAuthStore';
import { useThemeColors } from '@/store/useThemeStore';
import { Radii, Spacing, Typography } from '@/theme/tokens';

function CustomDrawerContent(props: DrawerContentComponentProps) {
  const colors = useThemeColors();
  const { profile, user, signOut } = useAuthStore();

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to sign out of InningsPro?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await signOut('local');
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  return (
    <View style={[styles.drawerRoot, { backgroundColor: colors.surface }]}>
      <View
        style={[
          styles.drawerHeader,
          { backgroundColor: colors.primaryDark, borderBottomColor: colors.border },
        ]}
      >
        <Avatar uri={profile?.avatar_url} name={profile?.full_name} size={56} />
        <View style={styles.headerText}>
          <Text style={styles.userName} numberOfLines={1}>
            {profile?.full_name ?? 'Cricket Player'}
          </Text>
          <Text style={styles.userMeta} numberOfLines={1}>
            {profile?.public_id ?? 'PLY-PENDING'} • {user?.email ?? ''}
          </Text>
        </View>
      </View>

      <DrawerContentScrollView
        {...props}
        contentContainerStyle={styles.scrollList}
        showsVerticalScrollIndicator={false}
      >
        <DrawerItemList {...props} />
      </DrawerContentScrollView>

      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <Pressable onPress={handleLogout} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={[styles.logoutText, { color: colors.danger }]}>Logout</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function DrawerLayout() {
  const colors = useThemeColors();

  const renderIcon =
    (name: keyof typeof Ionicons.glyphMap) =>
    ({ color, size }: { color: unknown; size: number }) => (
      <Ionicons
        name={name}
        size={size}
        color={typeof color === 'string' ? color : colors.textSecondary}
      />
    );

  return (
    <Drawer
      drawerContent={(props) => <CustomDrawerContent {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        drawerActiveBackgroundColor: colors.primaryLight,
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.textSecondary,
        drawerLabelStyle: { fontSize: 14, fontWeight: '600', marginLeft: -8 },
        drawerItemStyle: { borderRadius: Radii.md, marginHorizontal: Spacing.sm },
      }}
    >
      <Drawer.Screen
        name="home"
        options={{
          title: 'Home',
          drawerLabel: 'Home',
          drawerIcon: renderIcon('home-outline'),
        }}
      />
      <Drawer.Screen
        name="my-matches"
        options={{
          title: 'My Matches',
          drawerLabel: 'My Matches',
          drawerIcon: renderIcon('baseball-outline'),
        }}
      />
      <Drawer.Screen
        name="my-tournaments"
        options={{
          title: 'My Tournaments',
          drawerLabel: 'My Tournaments',
          drawerIcon: renderIcon('trophy-outline'),
        }}
      />
      <Drawer.Screen
        name="profile"
        options={{
          title: 'Player Profile',
          drawerLabel: 'Profile',
          drawerIcon: renderIcon('person-outline'),
        }}
      />
      <Drawer.Screen
        name="my-teams"
        options={{
          title: 'My Teams',
          drawerLabel: 'My Teams',
          drawerIcon: renderIcon('people-outline'),
        }}
      />
      <Drawer.Screen
        name="my-club"
        options={{
          title: 'My Club',
          drawerLabel: 'My Club',
          drawerIcon: renderIcon('shield-outline'),
        }}
      />
      <Drawer.Screen
        name="start-match"
        options={{
          title: 'Start Match',
          drawerLabel: 'Start Match',
          drawerIcon: renderIcon('play-circle-outline'),
        }}
      />
      <Drawer.Screen
        name="create-tournament"
        options={{
          title: 'Create Tournament',
          drawerLabel: 'Create Tournament',
          drawerIcon: renderIcon('add-circle-outline'),
        }}
      />
      <Drawer.Screen
        name="register-club"
        options={{
          title: 'Register Club',
          drawerLabel: 'Register Club',
          drawerIcon: renderIcon('business-outline'),
        }}
      />
      <Drawer.Screen
        name="settings"
        options={{
          title: 'Settings',
          drawerLabel: 'Settings',
          drawerIcon: renderIcon('settings-outline'),
        }}
      />
    </Drawer>
  );
}

const styles = StyleSheet.create({
  drawerRoot: { flex: 1 },
  drawerHeader: {
    paddingTop: 54,
    paddingBottom: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  headerText: {
    marginLeft: Spacing.md,
    flex: 1,
  },
  userName: {
    ...Typography.subtitle,
    color: '#FFFFFF',
  },
  userMeta: {
    ...Typography.caption,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  scrollList: {
    paddingTop: Spacing.sm,
  },
  footer: {
    borderTopWidth: 1,
    padding: Spacing.lg,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  logoutText: {
    ...Typography.subtitle,
    marginLeft: Spacing.md,
  },
});
