import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, useWindowDimensions } from 'react-native';
import { useSession, useStore } from '../lib/store';
import { colors } from './ui';

/** Shows who is signed in, with a sign-out button. */
export function HeaderUser() {
  const { user, practice } = useSession();
  const { signOut } = useStore();
  const { width } = useWindowDimensions();
  if (!user) return null;
  return (
    <Pressable onPress={signOut} style={{ flexDirection: 'row', alignItems: 'center', marginRight: 14 }} accessibilityLabel="Sign out">
      <Text style={{ color: colors.muted, fontSize: 13, marginRight: 6 }} numberOfLines={1}>
        {width < 600 ? user.name.split(' ')[0] : `${user.name}${practice ? ` · ${practice.name}` : ''}`}
      </Text>
      <Ionicons name="log-out-outline" size={20} color={colors.muted} />
    </Pressable>
  );
}
