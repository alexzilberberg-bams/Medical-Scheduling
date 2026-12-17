import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { HeaderUser } from '../../components/HeaderUser';
import { colors } from '../../components/ui';

export default function ProviderLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        sceneStyle: { backgroundColor: colors.bg },
        headerRight: () => <HeaderUser />,
      }}
    >
      <Tabs.Screen name="today" options={{ title: 'My day', tabBarIcon: ({ color, size }) => <Ionicons name="today-outline" color={String(color ?? colors.muted)} size={size} /> }} />
      <Tabs.Screen name="earnings" options={{ title: 'Earnings', tabBarIcon: ({ color, size }) => <Ionicons name="wallet-outline" color={String(color ?? colors.muted)} size={size} /> }} />
    </Tabs>
  );
}
