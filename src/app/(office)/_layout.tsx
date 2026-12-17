import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { HeaderUser } from '../../components/HeaderUser';
import { colors } from '../../components/ui';
import { usePracticeRecords } from '../../lib/store';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (name: IconName) => ({ color, size }: { color: unknown; size: number }) => (
  <Ionicons name={name} color={String(color ?? colors.muted)} size={size} />
);

export default function OfficeLayout() {
  const openRequests = usePracticeRecords('requests').filter((r) => r.status === 'open').length;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
        headerRight: () => <HeaderUser />,
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: 'Today', tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen
        name="requests"
        options={{ title: 'Requests', tabBarIcon: icon('mail-unread-outline'), tabBarBadge: openRequests || undefined }}
      />
      <Tabs.Screen name="schedule" options={{ title: 'Schedule', tabBarIcon: icon('calendar-outline') }} />
      <Tabs.Screen name="pay" options={{ title: 'Pay', tabBarIcon: icon('cash-outline') }} />
      <Tabs.Screen name="setup" options={{ title: 'Setup', tabBarIcon: icon('settings-outline') }} />
    </Tabs>
  );
}
