// src/notifications/ReminderSync.js
//
// 화면에 보이지 않는 "동기화 담당" 컴포넌트입니다. 어르신으로 로그인했을 때만 App.js 에서 켜집니다.
//   1) 보호자가 정한 알림 설정 + 약 목록을 실시간으로 받음
//   2) 예약할 알림 목록을 계산해 이 폰에 예약 (바뀐 경우에만)
//   3) 결과(예약된 시간대, 알림 권한)를 Firestore 에 남김 → 보호자 화면에 "어르신 폰에 반영됨" 표시
//
// 어르신 앱이 실행돼 있어야 설정을 받을 수 있습니다.
// 앱이 꺼져 있는 동안 보호자가 시각을 바꾸면, 다음에 어르신 앱을 열 때 반영됩니다.
// 복용 기간이 끝난 약의 알림도 날짜가 바뀐 뒤 어르신 앱이 열려 있거나 다시 열릴 때 빠집니다.

import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { dateKeyOf } from '../data/period';
import { reportReminderStatus, subscribeMedications, subscribeReminderSettings } from '../data/store';
import { formatTime, planReminders, planSignature } from '../data/reminderPlan';
import { syncReminders } from './reminders';

export default function ReminderSync({ user }) {
  const [settings, setSettings] = useState(undefined); // undefined: 아직 못 받음, null: 설정 없음
  const [medications, setMedications] = useState(null);
  const lastReport = useRef('');

  // 날짜가 바뀌면 다시 계산 (복용 기간이 끝난 약의 알림을 빼기 위해)
  const [today, setToday] = useState(dateKeyOf(new Date()));
  useEffect(() => {
    const check = () => setToday(dateKeyOf(new Date()));
    const timer = setInterval(check, 10 * 60 * 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  useEffect(
    () =>
      subscribeReminderSettings((item, meta) => {
        // 폰에 남아 있던 옛 정보만 있을 때는 기다림 (서버 정보를 받은 뒤 예약)
        if (meta.offline && item === null) return;
        setSettings(item);
      }),
    []
  );
  useEffect(() => subscribeMedications((items) => setMedications(items)), []);

  useEffect(() => {
    if (settings === undefined || medications === null) return;
    const plan = planReminders(settings, medications, today);
    let cancelled = false;

    (async () => {
      try {
        const result = await syncReminders(plan);
        if (cancelled) return;
        const report = {
          settingsUpdatedAt: settings?.updatedAt ?? null,
          permission: result.permission,
          scheduled: plan.map((item) => ({ slotKey: item.slotKey, time: formatTime(item) })),
          appliedBy: user.name,
          appliedById: user.memberId ?? null,
          appliedAt: Date.now(),
        };
        // 같은 내용은 다시 보내지 않음
        const key = `${report.settingsUpdatedAt}|${report.permission}|${planSignature(plan)}|${user.memberId}`;
        if (key !== lastReport.current) {
          lastReport.current = key;
          await reportReminderStatus(report);
        }
      } catch (error) {
        console.warn('[알림] 예약 실패', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [settings, medications, today, user.name, user.memberId]);

  return null;
}
