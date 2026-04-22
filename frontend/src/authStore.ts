import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'auth_token_v1';

// On web, SecureStore isn't available. Fallback to a memory map (good enough for preview).
const memStore: Record<string, string> = {};

async function setItem(key: string, value: string) {
  if (Platform.OS === 'web') {
    memStore[key] = value;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {}
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (memStore[key]) return memStore[key];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {}
    return null;
  }
  return await SecureStore.getItemAsync(key);
}

async function deleteItem(key: string) {
  if (Platform.OS === 'web') {
    delete memStore[key];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {}
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const authStore = {
  async saveToken(token: string) { await setItem(TOKEN_KEY, token); },
  async getToken() { return await getItem(TOKEN_KEY); },
  async clear() { await deleteItem(TOKEN_KEY); },
};
