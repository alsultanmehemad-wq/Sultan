import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';

export default function OtpScreen() {
  const router = useRouter();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const { setAuth } = useAuth();
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(30);
  const inputs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    if (timer <= 0) return;
    const id = setInterval(() => setTimer(t => t - 1), 1000);
    return () => clearInterval(id);
  }, [timer]);

  const handleChange = (i: number, v: string) => {
    const c = v.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[i] = c;
    setDigits(next);
    if (c && i < 5) inputs.current[i + 1]?.focus();
  };

  const submit = async () => {
    const code = digits.join('');
    if (code.length !== 6) {
      Alert.alert('تنبيه', 'أدخل الرمز المكون من 6 أرقام');
      return;
    }
    setLoading(true);
    try {
      const res = await api.verifyOtp(String(phone), code);
      await setAuth(res.token, res.user);
      if (!res.user.profile_completed) {
        router.replace('/auth/profile-setup');
      } else {
        router.replace('/(tabs)');
      }
    } catch (e: any) {
      Alert.alert('خطأ', e.message || 'رمز خاطئ');
    } finally { setLoading(false); }
  };

  const resend = async () => {
    try {
      await api.sendOtp(String(phone));
      setTimer(30);
      Alert.alert('تم', 'تم إرسال رمز جديد');
    } catch (e: any) { Alert.alert('خطأ', e.message); }
  };

  return (
    <SafeAreaView style={styles.c} testID="otp-screen">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={styles.container}>
          <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.back}>
            <ChevronRight color={COLORS.text} size={28} />
          </TouchableOpacity>

          <Text style={styles.title}>أدخل رمز التحقق</Text>
          <Text style={styles.sub}>أرسلنا رمزاً إلى {String(phone)}</Text>

          <View style={styles.otpRow}>
            {digits.map((d, i) => (
              <TextInput
                key={i}
                testID={`otp-${i}`}
                ref={(r) => { inputs.current[i] = r; }}
                value={d}
                onChangeText={(v) => handleChange(i, v)}
                onKeyPress={({ nativeEvent }) => {
                  if (nativeEvent.key === 'Backspace' && !d && i > 0) inputs.current[i - 1]?.focus();
                }}
                keyboardType="number-pad"
                maxLength={1}
                style={[styles.otpBox, d ? styles.otpBoxActive : null]}
              />
            ))}
          </View>

          <Text style={styles.dev}>رمز تجريبي: 123456</Text>

          <TouchableOpacity
            testID="verify-button"
            style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={submit}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color={COLORS.textInverse} /> : <Text style={styles.btnText}>تحقق</Text>}
          </TouchableOpacity>

          <View style={{ alignItems: 'center', marginTop: SPACING.md }}>
            {timer > 0 ? (
              <Text style={styles.timer}>إعادة الإرسال خلال {timer} ثانية</Text>
            ) : (
              <TouchableOpacity onPress={resend}>
                <Text style={styles.resend}>إعادة إرسال الرمز</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, padding: SPACING.lg },
  back: { alignSelf: 'flex-end', padding: SPACING.xs, marginBottom: SPACING.md },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 28, textAlign: 'right' },
  sub: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 15, marginTop: SPACING.sm, textAlign: 'right' },
  otpRow: {
    flexDirection: 'row-reverse', justifyContent: 'space-between',
    marginTop: SPACING.xl, writingDirection: 'ltr',
  },
  otpBox: {
    width: 48, height: 56, borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderStrong,
    color: COLORS.text, fontSize: 24, textAlign: 'center', fontFamily: FONT.bold,
  },
  otpBoxActive: { borderColor: COLORS.brand },
  dev: { fontFamily: FONT.regular, color: COLORS.textDisabled, fontSize: 12, marginTop: SPACING.md, textAlign: 'center' },
  btn: { backgroundColor: COLORS.brand, borderRadius: RADIUS.md, paddingVertical: SPACING.md, alignItems: 'center', marginTop: SPACING.xl },
  btnText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 18 },
  timer: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 14 },
  resend: { fontFamily: FONT.bold, color: COLORS.brand, fontSize: 15 },
});
