# 이음약 (Ieumyak)

이음약은 여러 약을 복용하는 어르신과 교대로 돌봄을 제공하는 가족 보호자를 위한 모바일 복약 관리 및 인수인계 플랫폼입니다.

## 주요 기능

- 어르신: 시간대별 복약 안내, 약봉투 한글 OCR, 약 정보 음성 안내, 복약 기록 및 정정
- 보호자: 약 등록 및 관리, 복약 기록 확인, 돌봄 메모와 인수인계, 복약 알림 설정
- 가족 공유: 가족 코드 기반 참여 및 Cloud Firestore를 통한 복약·돌봄 기록 공유

OCR로 추출한 내용은 후보로 제공하며, 사용자 확인을 거쳐 등록합니다.

## 개발 환경

- React Native / Expo
- Firebase Cloud Firestore
- Google ML Kit (한글 OCR)
- Expo Speech / Notifications
- JavaScript

## 실행 방법

1. Node.js와 npm을 설치합니다.
2. 저장소를 내려받고 프로젝트 폴더에서 `npm ci`를 실행합니다.
3. Firebase 프로젝트를 준비하고 `src/data/firebaseConfig.js`에 본인의 Firebase 웹 앱 설정을 입력합니다.
4. 네이티브 OCR 모듈이 포함된 Android 개발 빌드를 준비합니다. 일반 Expo Go만으로는 OCR을 사용할 수 없습니다.

```bash
npx eas-cli build --profile development --platform android
npx expo start --dev-client
```

EAS를 사용할 경우 본인의 Expo 계정 및 EAS 프로젝트 연결을 설정해야 합니다. 개발 빌드를 기기에 설치한 후 개발 서버에 연결합니다.

## 프로젝트 구조

- `src/screens/`: 어르신 및 보호자 화면
- `src/components/`: 공통 UI 컴포넌트
- `src/data/`: Firebase 연결 및 데이터 관리
- `src/ocr/`: 약봉투 OCR 및 후보 추출
- `src/notifications/`: 복약 알림
- `assets/`: 앱 이미지 및 폰트

## 개발 범위 및 한계

본 프로젝트는 수업 시연용 프로토타입입니다. 기존 Firebase 프로젝트의 연결 정보는 공개용 소스에서 제거했습니다. `firestore.rules`는 인증 없이 접근 가능한 시연용 규칙이며, 실사용 환경에는 적용하지 않아야 합니다. 실제 개인정보나 복약 정보를 저장하기 전에 Firebase Authentication과 가족별 접근 권한 검증을 구현해야 합니다. 앱의 복약 기록은 실제 복용 여부에 대한 의학적 검증을 대신하지 않습니다.
