import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { MessageSquarePlus, CheckCheck, Image as ImageIcon, Mic, MessageCircleMore } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';

function formatTime(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const same = d.toDateString() === now.toDateString();
  if (same) return d.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
  const diff = (now.getTime() - d.getTime()) / 86400000;
  if (diff < 2) return 'أمس';
  if (diff < 7) return d.toLocaleDateString('ar-SA', { weekday: 'short' });
  return d.toLocaleDateString('ar-SA', { day: '2-digit', month: '2-digit' });
}

export default function ChatList() {
  const router = useRouter();
  const { user } = useAuth();
  const [convs, setConvs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setConvs(await api.listConversations()); } catch {}
  }, []);

  useFocusEffect(useCallback(() => {
    (async () => { await load(); setLoading(false); })();
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [load]));

  const openConv = (conv: any) => {
    router.push({
      pathname: '/chat/[id]',
      params: { id: conv.id, name: conv.other?.name || 'سائق', phone: conv.other?.phone || '' },
    });
  };

  return (
    <SafeAreaView style={styles.c} edges={['top']} testID="chat-list-screen">
      <View style={styles.header}>
        <Text style={styles.title}>المحادثات</Text>
        <Text style={styles.sub}>تواصل مع السائقين بشكل خاص</Text>
      </View>

      {loading ? (
        <View style={styles.loader}><ActivityIndicator color={COLORS.brand} size="large" /></View>
      ) : (
        <FlatList
          data={convs}
          keyExtractor={(i) => i.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={COLORS.brand} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <MessageCircleMore color={COLORS.textDisabled} size={64} />
              <Text style={styles.emptyTitle}>لا توجد محادثات بعد</Text>
              <Text style={styles.emptyText}>اضغط الزر الأصفر لبدء محادثة</Text>
            </View>
          }
          renderItem={({ item }) => {
            const lastIsMine = item.last_sender_id === user?.id;
            return (
              <TouchableOpacity
                testID={`conv-${item.id}`}
                style={styles.row}
                onPress={() => openConv(item)}
                activeOpacity={0.7}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{(item.other?.name || 'س')[0]}</Text>
                </View>
                <View style={styles.body}>
                  <View style={styles.lineTop}>
                    <Text style={styles.name} numberOfLines={1}>{item.other?.name || 'سائق'}</Text>
                    <Text style={styles.time}>{formatTime(item.last_message_at)}</Text>
                  </View>
                  <View style={styles.lineBot}>
                    <View style={{ flex: 1, flexDirection: 'row-reverse', alignItems: 'center' }}>
                      {lastIsMine && <CheckCheck color={COLORS.textSecondary} size={14} style={{ marginHorizontal: 4 }} />}
                      {item.last_message_type === 'image' && <ImageIcon color={COLORS.textSecondary} size={14} />}
                      {item.last_message_type === 'voice' && <Mic color={COLORS.textSecondary} size={14} />}
                      <Text
                        style={[styles.preview, item.unread > 0 && !lastIsMine && { color: COLORS.text, fontFamily: FONT.bold }]}
                        numberOfLines={1}
                      >
                        {item.last_message || 'ابدأ المحادثة'}
                      </Text>
                    </View>
                    {item.unread > 0 && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{item.unread}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
        />
      )}

      <TouchableOpacity
        testID="new-chat-fab"
        style={styles.fab}
        onPress={() => router.push('/chat/drivers')}
        activeOpacity={0.85}
      >
        <MessageSquarePlus color={COLORS.textInverse} size={26} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  header: { padding: SPACING.lg, paddingBottom: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 26, textAlign: 'right' },
  sub: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 13, marginTop: 2, textAlign: 'right' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', padding: SPACING.xxl, marginTop: 40 },
  emptyTitle: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 17, marginTop: SPACING.md },
  emptyText: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 14, marginTop: 4 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', padding: SPACING.md, paddingHorizontal: SPACING.lg },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.brand, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 20 },
  body: { flex: 1, marginHorizontal: SPACING.md },
  lineTop: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  lineBot: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  name: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 16, flex: 1, textAlign: 'right' },
  time: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 11, marginHorizontal: SPACING.sm },
  preview: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 13, textAlign: 'right', flex: 1, marginHorizontal: 4 },
  badge: { backgroundColor: COLORS.brand, minWidth: 22, height: 22, borderRadius: 11, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  badgeText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 11 },
  sep: { height: 1, backgroundColor: COLORS.border, marginStart: 84 },
  fab: {
    position: 'absolute', bottom: 24, left: 20,
    width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.brand,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: COLORS.brand, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
});
