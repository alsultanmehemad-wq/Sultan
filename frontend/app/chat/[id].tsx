import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, Alert, ActivityIndicator, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight, Send, Check, CheckCheck, Image as ImageIcon, Mic, Play, Pause, Square, Trash2 } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';

function fmtTime(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
}

function fmtDuration(ms?: number) {
  if (!ms) return '0:00';
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export default function ChatDetail() {
  const router = useRouter();
  const { id, name, phone } = useLocalSearchParams<{ id: string; name: string; phone: string }>();
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [typing, setTyping] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [recStart, setRecStart] = useState<number>(0);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const listRef = useRef<FlatList>(null);
  const typingTimer = useRef<any>(null);

  const load = async () => {
    try { setMsgs(await api.listPrivateMessages(String(id))); } catch {}
  };
  const loadTyping = async () => {
    try { const r = await api.getTyping(String(id)); setTyping(r.typing); } catch {}
  };
  const markRead = async () => { try { await api.markRead(String(id)); } catch {} };

  useEffect(() => {
    (async () => {
      await load();
      await markRead();
      setLoading(false);
    })();
    const poll = setInterval(async () => { await load(); await loadTyping(); await markRead(); }, 2500);
    return () => {
      clearInterval(poll);
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, [id]);

  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 80);
  }, [msgs.length]);

  const handleTyping = (t: string) => {
    setText(t);
    if (typingTimer.current) return;
    api.setTyping(String(id)).catch(() => {});
    typingTimer.current = setTimeout(() => { typingTimer.current = null; }, 3000);
  };

  const sendText = async () => {
    const t = text.trim();
    if (!t) return;
    setSending(true);
    try {
      setText('');
      const m = await api.sendPrivateMessage(String(id), { type: 'text', content: t });
      setMsgs(prev => [...prev, m]);
    } catch (e: any) { Alert.alert('خطأ', e.message); }
    finally { setSending(false); }
  };

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('صلاحية', 'يرجى السماح بالوصول إلى الصور');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.6,
      base64: true,
    });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    const b64 = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : '';
    if (!b64) { Alert.alert('خطأ', 'فشل قراءة الصورة'); return; }
    setSending(true);
    try {
      const m = await api.sendPrivateMessage(String(id), { type: 'image', media_base64: b64 });
      setMsgs(prev => [...prev, m]);
    } catch (e: any) { Alert.alert('خطأ', e.message); }
    finally { setSending(false); }
  };

  const startRecording = async () => {
    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) { Alert.alert('صلاحية', 'يرجى السماح بالميكروفون'); return; }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await rec.startAsync();
      setRecording(rec);
      setRecStart(Date.now());
    } catch (e: any) {
      Alert.alert('خطأ', 'تعذر بدء التسجيل: ' + e.message);
    }
  };

  const cancelRecording = async () => {
    if (!recording) return;
    try { await recording.stopAndUnloadAsync(); } catch {}
    setRecording(null);
  };

  const stopAndSendRecording = async () => {
    if (!recording) return;
    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      const duration = Date.now() - recStart;
      setRecording(null);
      if (!uri) return;
      const res = await fetch(uri);
      const blob = await res.blob();
      const b64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      setSending(true);
      const m = await api.sendPrivateMessage(String(id), { type: 'voice', media_base64: b64, duration_ms: duration });
      setMsgs(prev => [...prev, m]);
    } catch (e: any) {
      Alert.alert('خطأ', e.message);
    } finally { setSending(false); }
  };

  const playVoice = async (m: any) => {
    try {
      if (playingId === m.id && soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
        setPlayingId(null);
        return;
      }
      if (soundRef.current) { await soundRef.current.unloadAsync(); soundRef.current = null; }
      const { sound } = await Audio.Sound.createAsync({ uri: m.media_base64 });
      soundRef.current = sound;
      setPlayingId(m.id);
      sound.setOnPlaybackStatusUpdate((s: any) => {
        if (s.didJustFinish) { setPlayingId(null); sound.unloadAsync(); soundRef.current = null; }
      });
      await sound.playAsync();
    } catch (e: any) {
      Alert.alert('خطأ', 'تعذر تشغيل الصوت');
    }
  };

  const renderMsg = ({ item }: any) => {
    const mine = item.sender_id === user?.id;
    const isRead = mine && (item.read_by || []).some((u: string) => u !== user?.id);
    return (
      <View style={[styles.bubbleWrap, mine ? styles.mineWrap : styles.otherWrap]}>
        <View style={[styles.bubble, mine ? styles.mine : styles.other]}>
          {item.type === 'text' && (
            <Text style={[styles.msgText, mine && { color: COLORS.textInverse }]}>{item.content}</Text>
          )}
          {item.type === 'image' && (
            <Image source={{ uri: item.media_base64 }} style={styles.image} resizeMode="cover" />
          )}
          {item.type === 'voice' && (
            <TouchableOpacity style={styles.voiceRow} onPress={() => playVoice(item)} activeOpacity={0.7}>
              {playingId === item.id
                ? <Pause color={mine ? COLORS.textInverse : COLORS.brand} size={22} />
                : <Play color={mine ? COLORS.textInverse : COLORS.brand} size={22} />}
              <View style={styles.voiceBar}>
                <View style={[styles.voiceBarFill, { backgroundColor: mine ? COLORS.textInverse : COLORS.brand }]} />
              </View>
              <Text style={[styles.voiceDur, mine && { color: COLORS.textInverse }]}>{fmtDuration(item.duration_ms)}</Text>
            </TouchableOpacity>
          )}
          <View style={styles.metaRow}>
            <Text style={[styles.metaTime, mine && { color: 'rgba(10,10,10,0.6)' }]}>{fmtTime(item.created_at)}</Text>
            {mine && (
              isRead
                ? <CheckCheck color="#0066CC" size={14} style={{ marginHorizontal: 4 }} />
                : <Check color={mine ? 'rgba(10,10,10,0.6)' : COLORS.textSecondary} size={14} style={{ marginHorizontal: 4 }} />
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.c} edges={['top']} testID="chat-detail-screen">
      <View style={styles.header}>
        <TouchableOpacity testID="back-chat" onPress={() => router.back()} style={styles.back}>
          <ChevronRight color={COLORS.text} size={26} />
        </TouchableOpacity>
        <View style={styles.headerBody}>
          <Text style={styles.headerName} numberOfLines={1}>{String(name || 'سائق')}</Text>
          <Text style={styles.headerSub}>{typing ? 'يكتب الآن...' : String(phone || '')}</Text>
        </View>
        <View style={styles.headerAvatar}>
          <Text style={styles.headerAvatarText}>{String(name || 'س')[0]}</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
        style={{ flex: 1 }}
      >
        {loading ? (
          <View style={styles.loader}><ActivityIndicator color={COLORS.brand} /></View>
        ) : (
          <FlatList
            ref={listRef}
            data={msgs}
            keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: SPACING.md, paddingBottom: SPACING.md }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyText}>لا توجد رسائل</Text>
                <Text style={styles.emptySub}>ابدأ المحادثة الآن</Text>
              </View>
            }
            renderItem={renderMsg}
          />
        )}

        {recording ? (
          <View style={styles.recBar}>
            <TouchableOpacity testID="cancel-record" onPress={cancelRecording} style={styles.recIcon}>
              <Trash2 color={COLORS.danger} size={22} />
            </TouchableOpacity>
            <View style={styles.recMid}>
              <View style={styles.recDot} />
              <Text style={styles.recText}>جاري التسجيل...</Text>
            </View>
            <TouchableOpacity testID="stop-record" onPress={stopAndSendRecording} style={[styles.recIcon, { backgroundColor: COLORS.brand }]}>
              <Send color={COLORS.textInverse} size={20} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.inputBar}>
            {text.trim() ? (
              <TouchableOpacity
                testID="send-text"
                style={styles.circleBtn}
                onPress={sendText}
                disabled={sending}
              >
                <Send color={COLORS.textInverse} size={20} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                testID="record-voice"
                style={styles.circleBtn}
                onPress={startRecording}
                disabled={sending}
              >
                <Mic color={COLORS.textInverse} size={20} />
              </TouchableOpacity>
            )}
            <TextInput
              testID="chat-input"
              value={text}
              onChangeText={handleTyping}
              placeholder="اكتب رسالتك..."
              placeholderTextColor={COLORS.textDisabled}
              style={styles.input}
              textAlign="right"
              multiline
            />
            <TouchableOpacity testID="attach-image" style={styles.iconBtn} onPress={pickImage} disabled={sending}>
              <ImageIcon color={COLORS.textSecondary} size={22} />
            </TouchableOpacity>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row-reverse', alignItems: 'center', padding: SPACING.sm, paddingHorizontal: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.surface },
  back: { padding: 4 },
  headerBody: { flex: 1, marginHorizontal: SPACING.sm },
  headerName: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 16, textAlign: 'right' },
  headerSub: { fontFamily: FONT.regular, color: COLORS.brand, fontSize: 12, textAlign: 'right' },
  headerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.brand, justifyContent: 'center', alignItems: 'center' },
  headerAvatarText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 16 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', marginTop: 80 },
  emptyText: { fontFamily: FONT.bold, color: COLORS.textSecondary, fontSize: 16 },
  emptySub: { fontFamily: FONT.regular, color: COLORS.textDisabled, fontSize: 13, marginTop: 4 },
  bubbleWrap: { marginVertical: 3, maxWidth: '80%' },
  mineWrap: { alignSelf: 'flex-start' },
  otherWrap: { alignSelf: 'flex-end' },
  bubble: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: RADIUS.lg, minWidth: 80 },
  mine: { backgroundColor: COLORS.brand, borderBottomLeftRadius: 4 },
  other: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderBottomRightRadius: 4 },
  msgText: { fontFamily: FONT.regular, color: COLORS.text, fontSize: 15, textAlign: 'right' },
  image: { width: 220, height: 220, borderRadius: RADIUS.md, marginVertical: 4 },
  voiceRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 2, minWidth: 160 },
  voiceBar: { flex: 1, height: 3, backgroundColor: 'rgba(128,128,128,0.3)', borderRadius: 2, marginHorizontal: SPACING.sm, overflow: 'hidden' },
  voiceBarFill: { width: '40%', height: '100%' },
  voiceDur: { fontFamily: FONT.medium, color: COLORS.textSecondary, fontSize: 12, minWidth: 36, textAlign: 'center' },
  metaRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'flex-start', marginTop: 2 },
  metaTime: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 10 },
  inputBar: { flexDirection: 'row-reverse', padding: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.bg, alignItems: 'flex-end', gap: 6 },
  input: { flex: 1, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, color: COLORS.text, fontFamily: FONT.regular, fontSize: 15, maxHeight: 100, marginHorizontal: SPACING.sm },
  iconBtn: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  circleBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.brand, justifyContent: 'center', alignItems: 'center' },
  recBar: { flexDirection: 'row-reverse', padding: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'space-between' },
  recIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  recMid: { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.danger },
  recText: { fontFamily: FONT.medium, color: COLORS.text, fontSize: 14, marginHorizontal: 8 },
});
