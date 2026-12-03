// App.js
//
// App.js 는 "화면 이동"과 "이 폰의 사용자 기억"만 담당합니다.
// 실제 화면 코드는 src/screens 폴더에 있습니다.
//
// 시작 흐름
//   ① 가족 코드 입력 (FamilyEntryScreen)       ← 처음 한 번만
//   ② 구성원 목록에서 나를 선택 (MemberPickScreen) ← "사용자 바꾸기"를 누르면 여기로
//   ③ 역할별 홈 (보호자 / 어르신)
//
// 화면 이동 방식
// - stack: 지금까지 열린 화면 목록. 마지막 것이 현재 화면
// - navigate('화면이름', {넘길값}) : 새 화면 열기
// - goBack() : 이전 화면으로 (안드로이드 뒤로가기 버튼도 같은 동작)

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';

import { clearSession, loadSession, saveSession } from './src/data/session';
import { setCurrentFamily, subscribeDisplaySettings } from './src/data/store';
import { TextScaleProvider } from './src/components/TextScale';
import { colors, fonts } from './src/theme';

import FamilyEntryScreen from './src/screens/FamilyEntryScreen';
import MemberPickScreen from './src/screens/MemberPickScreen';
import GuardianHomeScreen from './src/screens/guardian/GuardianHomeScreen';
import RegisterMedicationScreen from './src/screens/guardian/RegisterMedicationScreen';
import MedicationListScreen from './src/screens/guardian/MedicationListScreen';
import GuardianMedicationScreen from './src/screens/guardian/GuardianMedicationScreen';
import HandoffListScreen from './src/screens/guardian/HandoffListScreen';
import HandoffWriteScreen from './src/screens/guardian/HandoffWriteScreen';
import HandoffDetailScreen from './src/screens/guardian/HandoffDetailScreen';
import ElderHomeScreen from './src/screens/elder/ElderHomeScreen';
import ScanAndTakeScreen from './src/screens/elder/ScanAndTakeScreen';
import SelectMedicationScreen from './src/screens/elder/SelectMedicationScreen';
import MedicationDetailScreen from './src/screens/elder/MedicationDetailScreen';
import TodayLogScreen from './src/screens/elder/TodayLogScreen';
import ElderSlotScreen from './src/screens/elder/ElderSlotScreen';
import ReminderSettingsScreen from './src/screens/guardian/ReminderSettingsScreen';
import ElderDisplaySettingsScreen from './src/screens/guardian/ElderDisplaySettingsScreen';
import ReminderSync from './src/notifications/ReminderSync';
import { clearReminders, slotKeyFromResponse } from './src/notifications/reminders';

// 화면 이름 → 화면 컴포넌트
const SCREENS = {
  GuardianHome: GuardianHomeScreen,
  RegisterMedication: RegisterMedicationScreen,
  MedicationList: MedicationListScreen,
  GuardianMedication: GuardianMedicationScreen,
  HandoffList: HandoffListScreen,
  HandoffWrite: HandoffWriteScreen,
  HandoffDetail: HandoffDetailScreen,
  ElderHome: ElderHomeScreen,
  ScanAndTake: ScanAndTakeScreen,
  SelectMedication: SelectMedicationScreen,
  MedicationDetail: MedicationDetailScreen,
  TodayLog: TodayLogScreen,
  ElderSlot: ElderSlotScreen,
  ReminderSettings: ReminderSettingsScreen,
  ElderDisplaySettings: ElderDisplaySettingsScreen,
};

function homeOf(role) {
  return role === 'guardian' ? 'GuardianHome' : 'ElderHome';
}

export default function App() {
  const [booting, setBooting] = useState(true);

  // 명조 글꼴(약 이름·인사말·보호자 제목용) 불러오기. 실패하면 휴대폰 기본 글꼴로 표시
  const [fontLoaded, fontError] = useFonts({
    GowunBatang: require('./assets/fonts/GowunBatang-Bold.ttf'),
  });
  fonts.serif = fontLoaded ? 'GowunBatang' : undefined;
  // session: { familyCode, memberId, name, role }
  //  - familyCode 만 있으면 → 구성원 고르기 화면
  //  - memberId 까지 있으면 → 홈
  const [session, setSession] = useState(null);
  const [stack, setStack] = useState([]);

  // 앱을 켤 때 저장된 정보 불러오기
  useEffect(() => {
    loadSession().then((saved) => {
      if (saved?.familyCode) {
        setCurrentFamily(saved.familyCode);
        // 구성원 정보(memberId)가 없는 저장 정보는 구성원 고르기부터 다시 시작
        const next = saved.memberId ? saved : { familyCode: saved.familyCode };
        setSession(next);
        if (next.memberId) setStack([{ name: homeOf(next.role), params: {} }]);
      }
      setBooting(false);
    });
  }, []);

  const navigate = (name, params = {}) => {
    setStack((previous) => [...previous, { name, params }]);
  };

  const goBack = () => {
    setStack((previous) => (previous.length > 1 ? previous.slice(0, -1) : previous));
  };

  // ① 가족 코드 입력 완료
  const handleEnterFamily = async (familyCode) => {
    setCurrentFamily(familyCode);
    const next = { familyCode };
    await saveSession(next);
    setSession(next);
  };

  // ② 구성원 선택 완료
  const handlePickMember = async (member) => {
    const next = {
      familyCode: session.familyCode,
      memberId: member.id,
      name: member.name,
      role: member.role,
    };
    await saveSession(next);
    setSession(next);
    setStack([{ name: homeOf(member.role), params: {} }]);
  };

  // "사용자 바꾸기": 가족 코드는 유지하고 구성원 고르기로
  const handleSwitchUser = async () => {
    const next = { familyCode: session.familyCode };
    await saveSession(next);
    setSession(next);
    setStack([]);
  };

  // "다른 가족 코드로 바꾸기": 이 폰의 연결만 해제
  const handleLeaveFamily = async () => {
    await clearReminders(); // 이 폰에 예약된 복약 알림도 지움
    await clearSession();
    setCurrentFamily(null);
    setSession(null);
    setStack([]);
  };

  // 어르신 화면 글자 크기 (보호자가 정한 값, 어르신으로 사용할 때만 적용)
  const [elderTextScale, setElderTextScale] = useState(1);
  useEffect(() => {
    if (!session?.memberId) return undefined;
    return subscribeDisplaySettings((item) => setElderTextScale(item?.elderTextScale ?? 1));
  }, [session?.familyCode, session?.memberId]);
  const textScale = session?.role === 'elder' ? elderTextScale : 1;

  // 복약 알림을 눌러 앱을 연 경우 → 어르신이면 그 시간대 화면으로
  //  (앱이 꺼져 있다가 알림으로 켜진 경우도 포함. 같은 알림은 한 번만 처리)
  const lastResponse = Notifications.useLastNotificationResponse();
  const handledResponse = useRef(null);
  useEffect(() => {
    if (booting || !lastResponse || !session?.memberId) return;
    const id = lastResponse.notification?.request?.identifier + String(lastResponse.notification?.date);
    if (handledResponse.current === id) return;
    handledResponse.current = id;
    const slotKey = slotKeyFromResponse(lastResponse);
    if (session.role !== 'guardian' && slotKey) {
      setStack([
        { name: 'ElderHome', params: {} },
        { name: 'ElderSlot', params: { slotKey } },
      ]);
    }
  }, [lastResponse, booting, session]);

  // 안드로이드 하드웨어 뒤로가기
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        goBack();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [stack.length]);

  const wrap = (child) => (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style="dark" />
      {child}
    </View>
  );

  if (booting || (!fontLoaded && !fontError)) {
    return wrap(
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (!session?.familyCode) {
    return wrap(<FamilyEntryScreen onEnter={handleEnterFamily} />);
  }

  if (!session.memberId) {
    return wrap(<MemberPickScreen familyCode={session.familyCode} onPick={handlePickMember} onLeaveFamily={handleLeaveFamily} />);
  }

  const current = stack[stack.length - 1];
  const CurrentScreen = SCREENS[current.name];

  return wrap(
    <TextScaleProvider value={textScale}>
      {/* 어르신으로 사용 중일 때만: 보호자가 정한 알림 설정을 받아 이 폰에 예약 */}
      {session.role === 'elder' ? <ReminderSync key={session.memberId} user={session} /> : null}
      <CurrentScreen
        key={`${current.name}-${stack.length}`}
        user={session}
        params={current.params}
        navigate={navigate}
        goBack={goBack}
        goHome={() => setStack((previous) => previous.slice(0, 1))}
        onLogout={handleSwitchUser}
      />
    </TextScaleProvider>
  );
}
