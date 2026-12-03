// src/data/session.js
//
// "이 폰을 누가, 어떤 역할로, 어느 가족 코드로 쓰는지"를 폰에 기억합니다.
// → 앱을 껐다 켜도 처음 화면부터 다시 입력하지 않아도 됩니다.
// (@react-native-async-storage/async-storage 사용)

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'pill-app-session';

export async function loadSession() {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    return saved ? JSON.parse(saved) : null; // { name, role, familyCode }
  } catch {
    return null;
  }
}

export async function saveSession(session) {
  await AsyncStorage.setItem(KEY, JSON.stringify(session));
}

export async function clearSession() {
  await AsyncStorage.removeItem(KEY);
}
