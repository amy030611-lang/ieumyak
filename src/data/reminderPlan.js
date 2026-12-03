// src/data/reminderPlan.js
//
// 보호자가 정한 알림 설정 + 지금 복용 중인 약 → "어르신 폰에 예약할 알림 목록"
// (휴대폰 기능을 쓰지 않는 순수 계산이라 따로 테스트할 수 있습니다)
//
// - 알림은 보호자가 직접 정한 시각에만 옵니다. 앱이 복용 시각을 정하지 않습니다.
// - 그 시간대에 복용 중인 약이 없으면 알림을 예약하지 않습니다.
// - 알림 문구는 복용법 없이 고정: "아침 복약 안내를 확인할 시간이에요"

import { SLOTS } from './slots';
import { dateKeyOf, isCurrentOn } from './period';

// 시각 고르기 화면에서 처음 보여 주는 값 (보호자가 약봉투·처방에 맞게 바꾸는 출발점일 뿐)
export const START_TIMES = { morning: '08:00', lunch: '12:30', evening: '18:30', bedtime: '21:30' };

export function parseTime(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? ''));
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

export function formatTime({ hour, minute }) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

// 화면 표시용: "오전 8:00", "오후 6:30"
export function displayTime(text) {
  const time = parseTime(text);
  if (!time) return '';
  const ampm = time.hour < 12 ? '오전' : '오후';
  const hour12 = time.hour % 12 === 0 ? 12 : time.hour % 12;
  return `${ampm} ${hour12}:${String(time.minute).padStart(2, '0')}`;
}

export function reminderBody(label) {
  return `${label} 복약 안내를 확인할 시간이에요`;
}

/**
 * @returns Array<{ slotKey, label, hour, minute, medCount }>
 */
export function planReminders(settings, medications, today = dateKeyOf(new Date())) {
  if (!settings?.enabled) return [];
  const active = medications.filter((medication) => isCurrentOn(medication, today));
  const plan = [];
  for (const slot of SLOTS) {
    const time = parseTime(settings.times?.[slot.key]);
    if (!time) continue;
    const medCount = active.filter((medication) => (medication.slots ?? []).includes(slot.key)).length;
    if (medCount === 0) continue;
    plan.push({ slotKey: slot.key, label: slot.label, ...time, medCount });
  }
  return plan;
}

// 예약 내용이 바뀌었는지 비교할 때 쓰는 문자열 (약 개수는 알림 내용과 무관하므로 제외)
export function planSignature(plan) {
  return plan.map((item) => `${item.slotKey}@${formatTime(item)}`).join('|');
}
