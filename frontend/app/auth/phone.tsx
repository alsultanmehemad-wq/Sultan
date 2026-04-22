import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ImageBackground, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';

const BG = 'https://static.prod-images.emergentagent.com/jobs/f14c81d0-3b44-417c-a8c7-abcd561ff269/images/8741ac92a8bf41f0c8c818d252b12569872908555eedf86200d08dce2f25642b.png';

export default function PhoneScreen() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const trimmed = phone.trim();
    if (trimmed.length < 6) {
      Alert.alert('تنبيه', 'الرجاء إدخال رقم جوال صحيح');
      return;
    }
    setLoading(true);
    try {
      await api.sendOtp(trimmed);
      router.push({ pathname: '/auth/otp', params: { phone: trimmed } });
    } catch (e: any) {
      Alert.alert('خطأ', e.message || 'فشل الإرسال');
    } finally { setLoading(false); }
  };

  return (
    <ImageBackground source={{ uri: BG }} style={styles.bg} resizeMode="cover">
      <View style={styles.overlay} />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View style={styles.container} testID="phone-screen">
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.brand}>كحيلان</Text>
              <Text style={styles.brandSub}>للمشاوير</Text>
              <Text style={styles.sub}>مجتمع السائقين لمشاركة المشاوير</Text>
            </View>

            <View style={{ flex: 1 }} />

            <Text style={styles.label}>رقم الجوال</Text>
            <TextInput
              testID="phone-input"
              style={styles.input}
              placeholder="05xxxxxxxx"
              placeholderTextColor={COLORS.textDisabled}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              textAlign="right"
              maxLength={20}
            />
            <Text style={styles.hint}>سنرسل لك رمز تحقق عبر رسالة نصية</Text>

            <TouchableOpacity
              testID="send-otp-button"
              style={[styles.btn, loading && { opacity: 0.6 }]}
              onPress={submit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.textInverse} />
              ) : (
                <Text style={styles.btnText}>إرسال رمز التحقق</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: COLORS.bg },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,10,10,0.75)' },
  container: { flex: 1, padding: SPACING.lg, paddingTop: SPACING.xl },
  brand: { fontFamily: FONT.bold, color: COLORS.brand, fontSize: 42, textAlign: 'right' },
  sub: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 16, marginTop: SPACING.xs, textAlign: 'right' },
  label: { fontFamily: FONT.medium, color: COLORS.textSecondary, fontSize: 14, marginBottom: SPACING.sm, textAlign: 'right' },
  input: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md, color: COLORS.text, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md,
    fontSize: 18, fontFamily: FONT.medium,
  },
  hint: { fontFamily: FONT.regular, color: COLORS.textDisabled, fontSize: 12, marginTop: SPACING.sm, textAlign: 'right' },
  btn: {
    backgroundColor: COLORS.brand, borderRadius: RADIUS.md,
    paddingVertical: SPACING.md, alignItems: 'center', marginTop: SPACING.lg,
  },
  btnText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 18 },
});
