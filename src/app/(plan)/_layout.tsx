import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { HeaderUser } from '../../components/HeaderUser';
import { colors } from '../../components/ui';

type IconName = keyof typeof Ionicons.glyphMap;
const icon = (name: IconName) => ({ color, size }: { color: unknown; size: number }) => (
  <Ionicons name={name} color={String(color ?? colors.muted)} size={size} />
);

export default function PlanLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
        headerRight: () => <HeaderUser />,
      }}
    >
      <Tabs.Screen name="plan" options={{ title: 'Weekly plan', tabBarIcon: icon('clipboard-outline') }} />
      <Tabs.Screen name="outreach" options={{ title: 'Patients', tabBarIcon: icon('people-outline') }} />
      <Tabs.Screen name="results" options={{ title: 'Results', tabBarIcon: icon('bar-chart-outline') }} />
      <Tabs.Screen name="fit" options={{ title: 'Fit check', tabBarIcon: icon('checkmark-done-outline') }} />
      <Tabs.Screen name="rules" options={{ title: 'Rules', tabBarIcon: icon('options-outline') }} />
    </Tabs>
  );
}
