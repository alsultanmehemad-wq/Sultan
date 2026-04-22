import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { ChevronRight, Car } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';

export default function DriversList() {
  const router = useRouter();
  const [drivers, setDrivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { setDrivers(await api.listDrivers()); }
    catch (e: any) { Alert.alert('خطأ', e.message); }
  }, []);

  useFocusEffect(useCallback(() => {
    (async () => { await load(); setLoading(false); })();
  }, [load]));

  const startChat = async (d: any) => {
    try {
      const conv = await api.openConversation(d.id);
      router.replace({
        pathname: '/chat/[id]',
        params: { id: conv.id, name: d.name || 'سائق', phone: d.phone || '' },
      });
    } catch (e: any) { Alert.alert('خطأ', e.message); }
  };

  return (
    <SafeAreaView style={styles.c} testID="drivers-list-screen">
      <View style={styles.header}>
        <TouchableOpacity testID="back-drivers" onPress={() => router.back()} style={styles.back}>
          <ChevronRight color={COLORS.text} size={26} />
        </TouchableOpacity>
        <Text style={styles.title}>اختر سائقاً</Text>
        <View style={{ width: 32 }} />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator color={COLORS.brand} /></View>
      ) : (
        <FlatList
          data={drivers}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: SPACING.md }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyText}>لا يوجد سائقون آخرون بعد</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              testID={`driver-${item.id}`}
              style={styles.row}
              onPress={() => startChat(item)}
              activeOpacity={0.7}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(item.name || 'س')[0]}</Text>
              </View>
              <View style={{ flex: 1, marginHorizontal: SPACING.md }}>
                <Text style={styles.name}>{item.name || 'سائق'}</Text>
                <View style={styles.carRow}>
                  {item.car_model ? <Car color={COLORS.textSecondary} size={13} /> : null}
                  <Text style={styles.carText} numberOfLines={1}>{item.car_model || item.phone}</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  back: { padding: 4 },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 18 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', padding: SPACING.xxl },
  emptyText: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 14 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', padding: SPACING.md, backgroundColor: COLORS.surface, borderRadius: RADIUS.md, marginBottom: SPACING.sm, borderWidth: 1, borderColor: COLORS.border },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.brand, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 18 },
  name: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 15, textAlign: 'right' },
  carRow: { flexDirection: 'row-reverse', alignItems: 'center', marginTop: 2, gap: 4 },
  carText: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 12, marginHorizontal: 4, textAlign: 'right' },
});
