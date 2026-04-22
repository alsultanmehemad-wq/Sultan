import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../src/AuthContext';
import { COLORS } from '../src/theme';

export default function Index() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.c} testID="splash-screen">
        <ActivityIndicator color={COLORS.brand} size="large" />
      </View>
    );
  }

  if (!user) return <Redirect href="/auth/phone" />;
  if (!user.profile_completed) return <Redirect href="/auth/profile-setup" />;
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center' },
});
