import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronRight, MapPin, Calendar, Users, Banknote, FileText, Minus, Plus } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';

export default function CreateRide() {
  const router = useRouter();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [when, setWhen] = useState('');
  const [seats, setSeats] = useState(3);
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!from.trim() || !to.trim() || !when.trim()) {
      Alert.alert('تنبيه', 'يرجى تعبئة نقطة الانطلاق والوصول والوقت');
      return;
    }
    const p = parseFloat(price);
    if (isNaN(p) || p < 0) {
      Alert.alert('تنبيه', 'أدخل سعراً صحيحاً');
      return;
    }
    setLoading(true);
    try {
      await api.createRide({
        from_address: from.trim(),
        to_address: to.trim(),
        depart_at: when.trim(),
        seats,
        price: p,
        notes: notes.trim(),
      });
      Alert.alert('تم', 'تم نشر المشوار بنجاح', [
        { text: 'موافق', onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert('خطأ', e.message);
    } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={styles.c} testID="create-ride-screen">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.header}>
          <TouchableOpacity testID="back-create-ride" onPress={() => router.back()} style={styles.back}>
            <ChevronRight color={COLORS.text} size={26} />
          </TouchableOpacity>
          <Text style={styles.title}>نشر مشوار جديد</Text>
          <View style={{ width: 32 }} />
        </View>

        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Field icon={<MapPin color={COLORS.brand} size={20} />} label="نقطة الانطلاق" testID="from-input" value={from} onChangeText={setFrom} placeholder="مثال: الرياض - العليا" />
          <Field icon={<MapPin color={COLORS.danger} size={20} />} label="نقطة الوصول" testID="to-input" value={to} onChangeText={setTo} placeholder="مثال: جدة - الحمراء" />
          <Field icon={<Calendar color={COLORS.brand} size={20} />} label="تاريخ ووقت الانطلاق" testID="when-input" value={when} onChangeText={setWhen} placeholder="مثال: غداً 5 عصراً" />

          <Text style={s.label}>عدد المقاعد المتاحة</Text>
          <View style={styles.seatRow}>
            <TouchableOpacity
              testID="seats-plus"
              style={styles.seatBtn}
              onPress={() => setSeats(Math.min(8, seats + 1))}
            >
              <Plus color={COLORS.text} size={18} />
            </TouchableOpacity>
            <Text style={styles.seatsText}>{seats}</Text>
            <TouchableOpacity
              testID="seats-minus"
              style={styles.seatBtn}
              onPress={() => setSeats(Math.max(1, seats - 1))}
            >
              <Minus color={COLORS.text} size={18} />
            </TouchableOpacity>
            <Users color={COLORS.textSecondary} size={20} style={{ marginHorizontal: SPACING.sm }} />
          </View>

          <Field icon={<Banknote color={COLORS.brand} size={20} />} label="السعر للمقعد (ر.س)" testID="price-input" value={price} onChangeText={setPrice} placeholder="مثال: 50" keyboardType="numeric" />
          <Field icon={<FileText color={COLORS.brand} size={20} />} label="ملاحظات (اختياري)" testID="notes-input" value={notes} onChangeText={setNotes} placeholder="تفاصيل إضافية..." multiline />

          <TouchableOpacity
            testID="publish-ride-btn"
            style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={submit}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color={COLORS.textInverse} /> : <Text style={styles.btnText}>نشر المشوار</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon, label, testID, ...props }: any) {
  return (
    <View style={{ marginTop: SPACING.md }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        <TextInput
          {...props}
          testID={testID}
          placeholderTextColor={COLORS.textDisabled}
          style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }]}
          textAlign="right"
        />
        <View style={{ marginHorizontal: SPACING.sm }}>{icon}</View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontFamily: FONT.medium, color: COLORS.textSecondary, fontSize: 13, marginBottom: SPACING.sm, textAlign: 'right' },
  row: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: RADIUS.md, paddingHorizontal: SPACING.md },
  input: { flex: 1, color: COLORS.text, paddingVertical: SPACING.md, fontSize: 16, fontFamily: FONT.medium },
});

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  back: { padding: 4 },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 18 },
  container: { padding: SPACING.lg },
  seatRow: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: RADIUS.md, padding: SPACING.sm, justifyContent: 'space-between' },
  seatBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  seatsText: { fontFamily: FONT.bold, color: COLORS.brand, fontSize: 22, marginHorizontal: SPACING.lg },
  btn: { backgroundColor: COLORS.brand, borderRadius: RADIUS.md, paddingVertical: SPACING.md, alignItems: 'center', marginTop: SPACING.xl },
  btnText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 18 },
});
