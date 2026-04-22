import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, Alert, ActivityIndicator, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Plus, MapPin, ArrowLeft, Users, Banknote, Clock, Car } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';
import { notify } from '../../src/dialog';

const EMPTY_IMG = process.env.EXPO_PUBLIC_EMPTY_IMAGE_URL as string;

export default function RidesHome() {
  const router = useRouter();
  const { user } = useAuth();
  const [rides, setRides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.listRides();
      setRides(data);
    } catch (e: any) {
      Alert.alert('خطأ', e.message);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    (async () => { setLoading(true); await load(); setLoading(false); })();
  }, [load]));

  const onRefresh = async () => {
    setRefreshing(true); await load(); setRefreshing(false);
  };

  const book = async (id: string) => {
    try {
      await api.bookRide(id);
      notify('✓', 'أخذت المشوار!');
      await load();
    } catch (e: any) {
      Alert.alert('تنبيه', e.message);
    }
  };

  return (
    <SafeAreaView style={styles.c} edges={['top']} testID="rides-home">
      <View style={styles.header}>
        <Text style={styles.title}>المشاوير المتاحة</Text>
        <Text style={styles.subtitle}>ابحث عن مشوار يناسبك أو شارك مشوارك</Text>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator color={COLORS.brand} size="large" /></View>
      ) : (
        <FlatList
          data={rides}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: SPACING.md, paddingBottom: 120 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          ListEmptyComponent={
            <View style={styles.empty} testID="empty-rides">
              <Image source={{ uri: EMPTY_IMG }} style={styles.emptyImg} />
              <Text style={styles.emptyTitle}>لا توجد مشاوير حالياً</Text>
              <Text style={styles.emptyText}>كن أول من يشارك مشواراً</Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMine = item.driver_id === user?.id;
            const isTaken = !!item.taken_by_id;
            const tookIt = item.taken_by_id === user?.id;
            return (
              <View style={styles.card} testID={`ride-card-${item.id}`}>
                <View style={styles.driverRow}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{(item.driver_name || 'س')[0]}</Text></View>
                  <View style={{ flex: 1, marginHorizontal: SPACING.sm }}>
                    <Text style={styles.driverName}>{item.driver_name}</Text>
                    <View style={styles.timeRow}>
                      <Clock color={COLORS.textSecondary} size={13} />
                      <Text style={styles.timeText}>{item.depart_at}</Text>
                    </View>
                  </View>
                  {item.car_type ? (
                    <View style={styles.carBadge}>
                      <Car color={COLORS.text} size={13} />
                      <Text style={styles.carBadgeText}>{item.car_type}</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.route}>
                  <View style={styles.routeRow}>
                    <MapPin color={COLORS.brand} size={16} />
                    <Text style={styles.routeText}>{item.from_address}</Text>
                  </View>
                  <View style={styles.routeLine} />
                  <View style={styles.routeRow}>
                    <MapPin color={COLORS.danger} size={16} />
                    <Text style={styles.routeText}>{item.to_address}</Text>
                  </View>
                </View>

                <View style={styles.priceRow}>
                  <View style={styles.priceItem}>
                    <Text style={styles.priceLabel}>السعر</Text>
                    <Text style={styles.priceValue}>{item.price} ر.س</Text>
                  </View>
                  {item.net_price ? (
                    <>
                      <View style={styles.priceDivider} />
                      <View style={styles.priceItem}>
                        <Text style={styles.priceLabel}>صافي</Text>
                        <Text style={[styles.priceValue, { color: COLORS.success }]}>{item.net_price} ر.س</Text>
                      </View>
                    </>
                  ) : null}
                </View>

                {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}

                <View style={styles.footer}>
                  {isTaken ? (
                    <Text style={styles.takenInfo}>أخذه: {item.taken_by_name}</Text>
                  ) : <View />}
                  {isMine ? (
                    <View style={[styles.actionBtn, { backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1 }]}>
                      <Text style={[styles.actionText, { color: COLORS.textSecondary }]}>مشواري</Text>
                    </View>
                  ) : tookIt ? (
                    <View style={[styles.actionBtn, { backgroundColor: COLORS.success }]}>
                      <Text style={[styles.actionText, { color: COLORS.bg }]}>أنت أخذته ✓</Text>
                    </View>
                  ) : isTaken ? (
                    <View style={[styles.actionBtn, { backgroundColor: COLORS.surface }]}>
                      <Text style={[styles.actionText, { color: COLORS.textSecondary }]}>تم أخذه</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      testID={`take-btn-${item.id}`}
                      style={[styles.actionBtn, styles.takeBtn]}
                      onPress={() => book(item.id)}
                    >
                      <Text style={[styles.actionText, { color: COLORS.bg, fontSize: 16 }]}>هات</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
        />
      )}

      <TouchableOpacity
        testID="create-ride-fab"
        style={styles.fab}
        onPress={() => router.push('/ride/create')}
        activeOpacity={0.85}
      >
        <Plus color={COLORS.textInverse} size={28} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  header: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: SPACING.sm },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 26, textAlign: 'right' },
  subtitle: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 14, marginTop: 4, textAlign: 'right' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', paddingVertical: SPACING.xxl },
  emptyImg: { width: 200, height: 140, resizeMode: 'contain', opacity: 0.8, marginBottom: SPACING.md },
  emptyTitle: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 18 },
  emptyText: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 14, marginTop: 4 },
  card: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.lg, padding: SPACING.md, marginBottom: SPACING.md,
  },
  driverRow: { flexDirection: 'row-reverse', alignItems: 'center' },
  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.brand,
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 18 },
  driverName: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 15, textAlign: 'right' },
  timeRow: { flexDirection: 'row-reverse', alignItems: 'center', marginTop: 2, gap: 4 },
  timeText: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 12, marginHorizontal: 4 },
  priceBadge: {
    backgroundColor: 'rgba(225,255,0,0.12)', borderWidth: 1, borderColor: COLORS.brand,
    paddingHorizontal: SPACING.sm, paddingVertical: 4, borderRadius: RADIUS.sm,
  },
  priceText: { fontFamily: FONT.bold, color: COLORS.brand, fontSize: 13 },
  carBadge: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: SPACING.sm, paddingVertical: 4, borderRadius: RADIUS.sm,
  },
  carBadgeText: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 12, marginHorizontal: 4 },
  priceRow: {
    flexDirection: 'row-reverse', alignItems: 'center',
    backgroundColor: 'rgba(225,255,0,0.08)', borderRadius: RADIUS.sm,
    paddingVertical: SPACING.sm, paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  priceItem: { flex: 1, alignItems: 'center' },
  priceLabel: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 11 },
  priceValue: { fontFamily: FONT.bold, color: COLORS.brand, fontSize: 16, marginTop: 2 },
  priceDivider: { width: 1, height: 28, backgroundColor: COLORS.border, marginHorizontal: SPACING.sm },
  route: { marginTop: SPACING.md, marginBottom: SPACING.sm },
  routeRow: { flexDirection: 'row-reverse', alignItems: 'center' },
  routeText: { fontFamily: FONT.medium, color: COLORS.text, fontSize: 14, marginHorizontal: SPACING.sm, flex: 1, textAlign: 'right' },
  routeLine: { width: 2, height: 16, backgroundColor: COLORS.border, marginVertical: 4, marginHorizontal: 7 },
  notes: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 13, textAlign: 'right', marginBottom: SPACING.sm },
  footer: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginTop: SPACING.sm, paddingTop: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.border },
  seats: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4 },
  seatsText: { fontFamily: FONT.medium, color: COLORS.textSecondary, fontSize: 13, marginHorizontal: 4 },
  actionBtn: { paddingHorizontal: SPACING.md, paddingVertical: 8, borderRadius: RADIUS.sm, minWidth: 100, alignItems: 'center' },
  actionText: { fontFamily: FONT.bold, fontSize: 13 },
  takeBtn: { backgroundColor: COLORS.brand, paddingHorizontal: SPACING.xl, paddingVertical: 10 },
  takenInfo: { fontFamily: FONT.medium, color: COLORS.success, fontSize: 12 },
  fab: {
    position: 'absolute', bottom: 24, left: 20,
    width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.brand,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: COLORS.brand, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
});
