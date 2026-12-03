

// Your web app's Firebase configuration
export const firebaseConfig = {
  apiKey: "여기에 입력",
  authDomain: "여기에 입력",
  projectId: "여기에 입력",
  storageBucket: "여기에 입력",
  messagingSenderId: "여기에 입력",
  appId: "여기에 입력"
};


// 값을 아직 안 넣었는지 확인하는 함수 (첫 화면에서 안내용으로 사용)
export function isFirebaseConfigured() {
  return Object.values(firebaseConfig).every(
    (value) => typeof value === 'string' && value !== '' && !value.includes('여기에')
  );
}
