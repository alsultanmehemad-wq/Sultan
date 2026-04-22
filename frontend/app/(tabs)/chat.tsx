import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Send } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';

export default function ChatScreen() {
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const listRef = useRef<FlatList>(null);

  const load = async () => {
    try {
      const data = await api.listMessages();
      setMsgs(data);
    } catch (e: any) {
      // silent
    }
  };

  useEffect(() => {
    (async () => { await load(); setLoading(false); })();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setSending(true);
    try {
      setText('');
      const m = await api.sendMessage(t);
      setMsgs(prev => [...prev, m]);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) { Alert.alert('خطأ', e.message); }
    finally { setSending(false); }
  };

  return (
    <SafeAreaView style={styles.c} edges={['top']} testID="chat-screen">
      <View style={styles.header}>
        <Text style={styles.title}>محادثة السائقين</Text>
        <Text style={styles.sub}>دردشة عامة مع جميع السائقين</Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={80}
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
                <Text style={styles.emptyText}>لا توجد رسائل بعد</Text>
                <Text style={styles.emptySub}>كن أول من يبدأ المحادثة</Text>
              </View>
            }
            renderItem={({ item }) => {
              const mine = item.user_id === user?.id;
              return (
                <View style={[styles.bubbleWrap, mine ? styles.mineWrap : styles.otherWrap]}>
                  {!mine && <Text style={styles.sender}>{item.user_name}</Text>}
                  <View style={[styles.bubble, mine ? styles.mine : styles.other]}>
                    <Text style={[styles.msgText, mine && { color: COLORS.textInverse }]}>{item.text}</Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={styles.inputBar}>
          <TouchableOpacity
            testID="send-message-button"
            style={[styles.sendBtn, (!text.trim() || sending) && { opacity: 0.5 }]}
            onPress={send}
            disabled={!text.trim() || sending}
          >
            <Send color={COLORS.textInverse} size={20} />
          </TouchableOpacity>
          <TextInput
            testID="chat-input"
            value={text}
            onChangeText={setText}
            placeholder="اكتب رسالتك..."
            placeholderTextColor={COLORS.textDisabled}
            style={styles.input}
            textAlign="right"
            multiline
            onSubmitEditing={send}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  header: { padding: SPACING.lg, paddingBottom: SPACING.sm, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 22, textAlign: 'right' },
  sub: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 13, marginTop: 2, textAlign: 'right' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', marginTop: 80 },
  emptyText: { fontFamily: FONT.bold, color: COLORS.textSecondary, fontSize: 16 },
  emptySub: { fontFamily: FONT.regular, color: COLORS.textDisabled, fontSize: 13, marginTop: 4 },
  bubbleWrap: { marginVertical: 4, maxWidth: '82%' },
  mineWrap: { alignSelf: 'flex-start' },
  otherWrap: { alignSelf: 'flex-end' },
  sender: { fontFamily: FONT.medium, color: COLORS.textSecondary, fontSize: 11, marginBottom: 2, textAlign: 'right', paddingHorizontal: 4 },
  bubble: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: RADIUS.lg },
  mine: { backgroundColor: COLORS.brand, borderBottomLeftRadius: 4 },
  other: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderBottomRightRadius: 4 },
  msgText: { fontFamily: FONT.regular, color: COLORS.text, fontSize: 15, textAlign: 'right' },
  inputBar: { flexDirection: 'row-reverse', padding: SPACING.sm, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.bg, alignItems: 'flex-end' },
  input: { flex: 1, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, color: COLORS.text, fontFamily: FONT.regular, fontSize: 15, maxHeight: 100, marginHorizontal: SPACING.sm },
  sendBtn: { backgroundColor: COLORS.brand, width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
});
