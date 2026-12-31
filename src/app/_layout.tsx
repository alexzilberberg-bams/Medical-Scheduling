import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Loading, colors } from '../components/ui';
import { StoreProvider, useSession, useStore } from '../lib/store';

function AuthGate({ children }: { children: React.ReactNode }) {
  const { ready } = useStore();
  const { user, practice } = useSession();
  const segments = useSegments();
  const router = useRouter();
  const first = segments[0] as string | undefined;

  useEffect(() => {
    if (!ready) return;
    const inWelcome = first === 'welcome';
    // The patient and family pages work without staff sign-in.
    if (first === 'family') return;
    const home = user?.role === 'provider' ? '/today' : practice?.weeklyPlan ? '/plan' : '/dashboard';
    if (!user && !inWelcome) router.replace('/welcome');
    else if (user && (inWelcome || !first)) router.replace(home);
    else if (user?.role === 'provider' && (first === '(office)' || first === '(plan)')) router.replace(home);
    else if (user && user.role !== 'provider' && first === '(provider)') router.replace(home);
    else if (user && first === (practice?.weeklyPlan ? '(office)' : '(plan)')) router.replace(home);
  }, [ready, user, practice?.weeklyPlan, first, router]);

  if (!ready) return <Loading />;
  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <AuthGate>
          <Stack
            screenOptions={{
              headerTintColor: colors.primary,
              headerTitleStyle: { color: colors.text },
              contentStyle: { backgroundColor: colors.bg },
              headerBackButtonDisplayMode: 'minimal',
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="welcome" options={{ headerShown: false }} />
            <Stack.Screen name="(office)" options={{ headerShown: false }} />
            <Stack.Screen name="(provider)" options={{ headerShown: false }} />
            <Stack.Screen name="(plan)" options={{ headerShown: false }} />
            <Stack.Screen name="family/index" options={{ title: 'Request a home visit' }} />
            <Stack.Screen name="family/status/[id]" options={{ title: 'Visit status' }} />
          </Stack>
        </AuthGate>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
