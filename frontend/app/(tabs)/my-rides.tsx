import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Alert,
  ActivityIndicator, RefreshControl, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { MapPin, Trash2, Users } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';

const EMPTY_IMG = 'https://static.prod-images.emergentagent.com/jobs/f14c81d0-3b44-417c-a8c7-abcd561ff269/images/94554dd8302b50db8bc5d6c0ee37d5332d2d1c6abfa2d0fa72e5ba629636f2fe.png';

type Tab = 'created' | 'booked';

export default function MyRides() {
  const [tab, setTab] = useState<Tab>('created');
  const [created, setCreated] = useState<any[]>([]);
  const [booked, setBooked] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api.myRides(), api.bookedRides()]);
      setCreated(a); setBooked(b);
    } catch (e: any) { Alert.alert('خطأ', e.message); }
  }, []);

  useFocusEffect(useCallback(() => {
    (async () => { setLoading(true); await load(); setLoading(false); })();
  }, [load]));

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const del = (id: string) => {
    Alert.alert('تأكيد', 'هل تريد حذف المشوار؟', [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'حذف', style: 'destructive', onPress: async () => {
        try { await api.deleteRide(id); await load(); } catch (e: any) { Alert.alert('خطأ', e.message); }
      } },
    ]);
  };

  const data = tab === 'created' ? created : booked;

  return (
    <SafeAreaView style={styles.c} edges={['top']} testID="my-rides-screen">
      <View style={styles.header}>
        <Text style={styles.title}>مشاويري</Text>
      </View>
      <View style={styles.segRow}>
        <Segment label={`أنشأتها (${created.length})`} active={tab === 'created'} onPress={() => setTab('created')} testID="seg-created" />
        <Segment label={`حجزتها (${booked.length})`} active={tab === 'booked'} onPress={() => setTab('booked')} testID="seg-booked" />
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator color={COLORS.brand} size="large" /></View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: SPACING.md, paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Image source={{ uri: EMPTY_IMG }} style={styles.emptyImg} />
              <Text style={styles.emptyTitle}>{tab === 'created' ? 'لم تنشئ مشاوير بعد' : 'لم تحجز مشاوير بعد'}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.driverName}>{item.driver_name}</Text>
                <Text style={styles.price}>{item.price} ر.س</Text>
              </View>
              <View style={styles.routeRow}>
                <MapPin color={COLORS.brand} size={14} />
                <Text style={styles.routeText}>{item.from_address}</Text>
              </View>
              <View style={styles.routeRow}>
                <MapPin color={COLORS.danger} size={14} />
                <Text style={styles.routeText}>{item.to_address}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.meta}>{item.depart_at}</Text>
                <View style={styles.seatRow}>
                  <Users color={COLORS.textSecondary} size={13} />
                  <Text style={styles.meta}> {item.bookings?.length || 0}/{item.seats}</Text>
                </View>
              </View>
              {tab === 'created' && (
                <TouchableOpacity
                  testID={`delete-ride-${item.id}`}
                  style={styles.deleteBtn}
                  onPress={() => del(item.id)}
                >
                  <Trash2 color={COLORS.danger} size={16} />
                  <Text style={styles.deleteText}>حذف المشوار</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function Segment({ label, active, onPress, testID }: any) {
  return (
    <TouchableOpacity
      testID={testID}
      style={[styles.seg, active && styles.segActive]}
      onPress={onPress}
    >
      <Text style={[styles.segText, active && styles.segTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  header: { padding: SPACING.lg, paddingBottom: SPACING.sm },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 26, textAlign: 'right' },
  segRow: { flexDirection: 'row-reverse', paddingHorizontal: SPACING.md, gap: SPACING.sm },
  seg: { flex: 1, paddingVertical: SPACING.sm, borderRadius: RADIUS.md, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', marginHorizontal: 4 },
  segActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  segText: { fontFamily: FONT.medium, color: COLORS.textSecondary, fontSize: 14 },
  segTextActive: { color: COLORS.textInverse, fontFamily: FONT.bold },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', padding: SPACING.xxl },
  emptyImg: { width: 180, height: 120, resizeMode: 'contain', opacity: 0.7, marginBottom: SPACING.md },
  emptyTitle: { fontFamily: FONT.bold, color: COLORS.textSecondary, fontSize: 16 },
  card: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md },
  rowBetween: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.sm },
  driverName: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 15 },
  price: { fontFamily: FONT.bold, color: COLORS.brand, fontSize: 14 },
  routeRow: { flexDirection: 'row-reverse', alignItems: 'center', marginVertical: 2 },
  routeText: { fontFamily: FONT.regular, color: COLORS.text, fontSize: 13, marginHorizontal: SPACING.sm, flex: 1, textAlign: 'right' },
  metaRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', marginTop: SPACING.sm, paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.border },
  meta: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 12 },
  seatRow: { flexDirection: 'row-reverse', alignItems: 'center' },
  deleteBtn: { marginTop: SPACING.sm, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', padding: SPACING.sm, borderRadius: RADIUS.sm, backgroundColor: 'rgba(255,59,48,0.12)' },
  deleteText: { fontFamily: FONT.bold, color: COLORS.danger, marginHorizontal: SPACING.xs, fontSize: 13 },
});
