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
import { confirmAction, notify } from '../../src/dialog';

const EMPTY_IMG = process.env.EXPO_PUBLIC_EMPTY_IMAGE_URL as string;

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
    confirmAction('تأكيد الحذف', 'هل تريد حذف المشوار؟', async () => {
      try { await api.deleteRide(id); await load(); } catch (e: any) { notify('خطأ', e.message); }
    }, 'حذف', true);
  };

  const data = tab === 'created' ? created : booked;

  return (
    <SafeAreaView style={styles.c} edges={['top']} testID="my-rides-screen">
      <View style={styles.header}>
        <Text style={styles.title}>مشاويري</Text>
      </View>
      <View style={styles.segRow}>
        <Segment label={`نشرتها (${created.length})`} active={tab === 'created'} onPress={() => setTab('created')} testID="seg-created" />
        <Segment label={`أخذتها (${booked.length})`} active={tab === 'booked'} onPress={() => setTab('booked')} testID="seg-booked" />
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
              <Text style={styles.emptyTitle}>{tab === 'created' ? 'لم تنشر مشاوير بعد' : 'لم تأخذ مشاوير بعد'}</Text>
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
                {item.taken_by_name ? (
                  <Text style={[styles.meta, { color: COLORS.success }]}>
                    {tab === 'created' ? `أخذه: ${item.taken_by_name}` : 'أخذته ✓'}
                  </Text>
                ) : (
                  <Text style={[styles.meta, { color: COLORS.warning }]}>متاح</Text>
                )}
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
