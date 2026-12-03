// src/data/firebase.js
//
// Firebase 앱과 Firestore(데이터베이스)를 한 번만 연결해 두는 파일입니다.
// 다른 파일에서는 `import { db } from './firebase'` 로 가져다 씁니다.

import { getApp, getApps, initializeApp } from 'firebase/app';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { firebaseConfig } from './firebaseConfig';

// 개발 중 코드 저장(Fast Refresh) 때 두 번 연결되지 않도록 이미 있으면 재사용
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let firestore;
try {
  // 휴대폰 네트워크에서 실시간 연결이 끊기지 않도록 long polling 방식을 사용합니다.
  firestore = initializeFirestore(app, { experimentalForceLongPolling: true });
} catch {
  // 이미 연결되어 있으면(Fast Refresh) 기존 연결을 그대로 사용
  firestore = getFirestore(app);
}

export const db = firestore;
