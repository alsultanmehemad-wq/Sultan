import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ImageBackground } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LogOut, Car, Hash, Phone, Edit3 } from 'lucide-react-native';
import { COLORS, FONT, SPACING, RADIUS } from '../../src/theme';
import { useAuth } from '../../src/AuthContext';

const BG = 'https://static.prod-images.emergentagent.com/jobs/f14c81d0-3b44-417c-a8c7-abcd561ff269/images/91c130acc614ec5ffca963305bb9be1b8fe7ff4100c76cece40f38d9cc38e059.png';

export default function Profile() {
  const router = useRouter();
  const { user, logout } = useAuth();

  const doLogout = () => {
    Alert.alert('تسجيل الخروج', 'هل تريد تسجيل الخروج؟', [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'خروج', style: 'destructive', onPress: async () => {
        await logout();
        router.replace('/auth/phone');
      }},
    ]);
  };

  return (
    <View style={styles.c} testID="profile-screen">
      <ImageBackground source={{ uri: BG }} style={styles.headerBg} resizeMode="cover">
        <View style={styles.headerOverlay} />
        <SafeAreaView edges={['top']} style={{ alignItems: 'center', paddingBottom: SPACING.xl }}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.name || 'س')[0]}</Text>
          </View>
          <Text style={styles.name}>{user?.name || 'سائق'}</Text>
          <Text style={styles.phone}>{user?.phone}</Text>
        </SafeAreaView>
      </ImageBackground>

      <ScrollView contentContainerStyle={{ padding: SPACING.lg }}>
        <Text style={styles.section}>معلومات السيارة</Text>
        <Row icon={<Car color={COLORS.brand} size={20} />} label="نوع السيارة" value={user?.car_model || '-'} />
        <Row icon={<Hash color={COLORS.brand} size={20} />} label="رقم اللوحة" value={user?.car_plate || '-'} />

        <Text style={[styles.section, { marginTop: SPACING.lg }]}>الحساب</Text>
        <Row icon={<Phone color={COLORS.brand} size={20} />} label="رقم الجوال" value={user?.phone || ''} />

        <TouchableOpacity
          testID="edit-profile-btn"
          style={styles.actionItem}
          onPress={() => router.push('/auth/profile-setup')}
        >
          <Edit3 color={COLORS.text} size={20} />
          <Text style={styles.actionText}>تعديل البيانات</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="logout-btn"
          style={[styles.actionItem, styles.logoutItem]}
          onPress={doLogout}
        >
          <LogOut color={COLORS.danger} size={20} />
          <Text style={[styles.actionText, { color: COLORS.danger }]}>تسجيل الخروج</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function Row({ icon, label, value }: any) {
  return (
    <View style={styles.row}>
      <View>{icon}</View>
      <View style={{ flex: 1, marginHorizontal: SPACING.sm }}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: COLORS.bg },
  headerBg: { width: '100%' },
  headerOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,10,10,0.7)' },
  avatar: { width: 90, height: 90, borderRadius: 45, backgroundColor: COLORS.brand, justifyContent: 'center', alignItems: 'center', marginTop: SPACING.lg, borderWidth: 3, borderColor: COLORS.bg },
  avatarText: { fontFamily: FONT.bold, color: COLORS.textInverse, fontSize: 34 },
  name: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 22, marginTop: SPACING.sm },
  phone: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 14, marginTop: 2 },
  section: { fontFamily: FONT.bold, color: COLORS.textSecondary, fontSize: 13, marginBottom: SPACING.sm, textAlign: 'right', letterSpacing: 0.5 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm },
  label: { fontFamily: FONT.regular, color: COLORS.textSecondary, fontSize: 12, textAlign: 'right' },
  value: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 15, marginTop: 2, textAlign: 'right' },
  actionItem: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.md, marginTop: SPACING.sm },
  actionText: { fontFamily: FONT.bold, color: COLORS.text, fontSize: 15, marginHorizontal: SPACING.sm, flex: 1, textAlign: 'right' },
  logoutItem: { marginTop: SPACING.md, backgroundColor: 'rgba(255,59,48,0.08)', borderColor: 'rgba(255,59,48,0.3)' },
});
