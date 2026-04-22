import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { User as UserIcon, Car, Hash } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { api } from '../../src/api';
import { useAuth } from '../../src/AuthContext';

export default function ProfileSetup() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [name, setName] = useState('');
  const [carModel, setCarModel] = useState('');
  const [carPlate, setCarPlate] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name.trim() || !carModel.trim() || !carPlate.trim()) {
      Alert.alert('تنبيه', 'يرجى تعبئة جميع الحقول');
      return;
    }
    setLoading(true);
    try {
      const u = await api.updateProfile({ name: name.trim(), car_model: carModel.trim(), car_plate: carPlate.trim() });
      setUser(u);
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('خطأ', e.message);
    } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={styles.c} testID="profile-setup-screen">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>أكمل ملفك الشخصي</Text>
          <Text style={styles.sub}>معلوماتك ستظهر للسائقين الآخرين</Text>

          <Field icon={<UserIcon color={COLORS.textSecondary} size={20} />} label="الاسم الكامل" testID="name-input" value={name} onChangeText={setName} placeholder="مثال: محمد أحمد" />
          <Field icon={<Car color={COLORS.textSecondary} size={20} />} label="نوع السيارة" testID="carmodel-input" value={carModel} onChangeText={setCarModel} placeholder="مثال: تويوتا كامري 2023" />
          <Field icon={<Hash color={COLORS.textSecondary} size={20} />} label="رقم اللوحة" testID="carplate-input" value={carPlate} onChangeText={setCarPlate} placeholder="أ ب ج 1234" />

          <TouchableOpacity
            testID="save-profile-button"
            style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={submit}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color={COLORS.textInverse} /> : <Text style={styles.btnText}>حفظ ومتابعة</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon, label, testID, ...props }: any) {
  return (
    <View style={{ marginTop: SPACING.lg }}>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        <TextInput
          {...props}
          testID={testID}
          placeholderTextColor={COLORS.textDisabled}
          style={s.input}
          textAlign="right"
        />
        <View style={{ marginHorizontal: SPACING.sm }}>{icon}</View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontFamily: FONT.medium, color: COLORS.textSecondary, fontSize: 13, marginBottom: SPACING.sm, textAlign: 'right' },
  row: {
    flexDirection: 'row-reverse', alignItems: 'center',
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md, paddingHorizontal: SPACING.md,
  },
  input: { flex: 1, color: COLORS.text, paddingVertical: SPACING.md, fontSize: 16, fontFamily: FONT.medium },
});

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: SPACING.lg },
  title: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 28, textAlign: 'right', marginTop: SPACING.md },
  sub: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 15, marginTop: SPACING.sm, textAlign: 'right' },
  btn: { backgroundColor: COLORS.brand, borderRadius: RADIUS.md, paddingVertical: SPACING.md, alignItems: 'center', marginTop: SPACING.xl },
  btnText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 18 },
});
