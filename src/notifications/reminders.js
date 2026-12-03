// src/notifications/reminders.js
//
// 이 폰(어르신 폰)에 "매일 같은 시각" 로컬 알림을 예약·취소합니다. (expo-notifications)
//  - 서버 없이 폰 자체가 알림을 띄웁니다.
//  - 안드로이드 13 이상은 알림 권한을 물어봅니다. 거절하면 예약하지 않습니다.
//  - 정확한 분 단위 도착은 보장하지 않습니다. (절전 상태에 따라 몇 분 늦을 수 있음)
//    정확한 시각 알림은 별도 권한(SCHEDULE_EXACT_ALARM)이 필요해서 쓰지 않습니다.
//  - 이 앱은 복약 알림만 예약하므로, 갱신할 때는 기존 예약을 모두 지우고 다시 예약합니다.

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { planSignature, reminderBody } from '../data/reminderPlan';

// 안드로이드 알림 채널의 소리 설정은 만든 뒤 바꿀 수 없어서, 설정을 바꿀 때는 채널 ID를 새로 정하고 이전 채널은 지웁니다.
const CHANNEL_ID = 'medication-reminder-v2';
const OLD_CHANNEL_ID = 'medication-reminder';
const SIGNATURE_KEY = 'pill-app-reminder-signature-v2';

// 앱이 켜져 있을 때 알림이 와도 화면 위에 보이게
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  // sound 를 따로 적지 않으면 휴대폰 기본 알림음을 씁니다. ('default' 라고 쓰면 사용자 소리 파일로 착각함)
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '복약 안내',
    importance: Notifications.AndroidImportance.HIGH,
  });
  try {
    await Notifications.deleteNotificationChannelAsync(OLD_CHANNEL_ID);
  } catch {
    // 이전 채널이 없으면 그냥 넘어감
  }
}

/** @returns 'granted' | 'denied' */
async function ensurePermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'denied';
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted ? 'granted' : 'denied';
}

/**
 * 예약 목록(plan)을 이 폰에 반영합니다. 내용이 같으면 다시 예약하지 않습니다.
 * @returns {{ permission: 'granted'|'denied', count: number, changed: boolean }}
 */
// 설정이 연달아 바뀌어도 예약 작업이 겹치지 않도록 한 번에 하나씩 처리
let queue = Promise.resolve();
export function syncReminders(plan) {
  const task = queue.then(() => syncNow(plan));
  queue = task.catch(() => {});
  return task;
}

async function syncNow(plan) {
  const signature = planSignature(plan);

  if (plan.length === 0) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await AsyncStorage.setItem(SIGNATURE_KEY, signature);
    const permission = (await Notifications.getPermissionsAsync()).granted ? 'granted' : 'denied';
    return { permission, count: 0, changed: true };
  }

  const permission = await ensurePermission();
  if (permission !== 'granted') {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await AsyncStorage.removeItem(SIGNATURE_KEY);
    return { permission, count: 0, changed: true };
  }

  // 같은 내용이 이미 예약되어 있으면 그대로 둠
  const saved = await AsyncStorage.getItem(SIGNATURE_KEY);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  if (saved === signature && scheduled.length === plan.length) {
    return { permission, count: plan.length, changed: false };
  }

  await ensureChannel();
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const item of plan) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '복약 안내',
        body: reminderBody(item.label),
        data: { slotKey: item.slotKey },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: item.hour,
        minute: item.minute,
        channelId: CHANNEL_ID,
      },
    });
  }
  await AsyncStorage.setItem(SIGNATURE_KEY, signature);
  return { permission, count: plan.length, changed: true };
}

// 가족 연결을 끊을 때 이 폰의 예약을 모두 지움
export async function clearReminders() {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await AsyncStorage.removeItem(SIGNATURE_KEY);
  } catch (error) {
    console.warn('[알림] 예약 취소 실패', error);
  }
}

// 알림을 눌러 앱을 연 경우 → 어떤 시간대 알림이었는지
export function slotKeyFromResponse(response) {
  return response?.notification?.request?.content?.data?.slotKey ?? null;
}
