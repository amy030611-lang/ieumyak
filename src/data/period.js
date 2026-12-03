// src/data/period.js
//
// 약 "복용 기간" 계산 (약국에서 받은 3일치 약처럼 끝나는 날이 있는 약)
//   startDate  : 복용 시작일 'YYYY-MM-DD' (등록한 날)
//   durationDays: 며칠분인지 (없으면 계속 먹는 약)
//   endDate    : 마지막 날 = startDate + durationDays - 1  (그날 밤이 지나면 "복용 끝남")
//   pauses     : 복용 중단 기간 [{ from, to }] (to 가 null 이면 아직 중단 중)
//                중단한 날부터 다시 사용하기 전날까지 일정·알림에서 빠지고, 그 전후 날짜는 그대로 셉니다.
//   hidden     : 목록에서 삭제(보관)한 약. hiddenOn(삭제한 날)부터 일정에서 빠지고,
//                그 전 날짜의 기록·7일 기록 현황·인수인계의 약 이름은 그대로 남습니다.
//
// 앱이 기간을 정하지 않습니다. 보호자가 약봉투를 보고 직접 정합니다.

export function dateKeyOf(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, days) {
  const date = parseKey(key);
  date.setDate(date.getDate() + days);
  return dateKeyOf(date);
}

export function endDateOf(startDate, durationDays) {
  if (!startDate || !durationDays) return null;
  return addDays(startDate, durationDays - 1);
}

// "11월 27일"
export function shortDate(key) {
  if (!key) return '';
  const date = parseKey(key);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function daysBetween(fromKey, toKey) {
  return Math.round((parseKey(toKey) - parseKey(fromKey)) / (24 * 60 * 60 * 1000));
}

/** 그 날짜에 복용 대상인 약인지 (기간 밖·중단 기간·삭제한 날 이후면 false) */
export function isCurrentOn(medication, dateKey) {
  if (medication.startDate && dateKey < medication.startDate) return false;
  if (medication.endDate && dateKey > medication.endDate) return false;
  if (medication.hidden && (!medication.hiddenOn || dateKey >= medication.hiddenOn)) return false;
  const pauses = medication.pauses ?? [];
  if (pauses.some((pause) => dateKey >= pause.from && (!pause.to || dateKey <= pause.to))) return false;
  // 중단 날짜가 저장되지 않은 예전 방식의 중단: 날짜를 지어내지 않고 예전처럼 모든 날에서 뺌
  if (!medication.active && !medication.hidden && !pauses.some((pause) => !pause.to)) return false;
  return true;
}

// ---------- 복용 시간대 (변경은 내일부터) ----------
// slotHistory: [{ until: 'YYYY-MM-DD', slots }]  until 날짜까지는 그 시간대, 그 뒤는 medication.slots
// 오늘과 지난 날짜는 원래 일정 그대로 계산되어, 지난 분모·기록이 바뀌지 않습니다.

/** 그 날짜에 적용되던 복용 시간대 */
export function slotsOn(medication, dateKey) {
  const history = [...(medication.slotHistory ?? [])].sort((a, b) => (a.until < b.until ? -1 : 1));
  const found = history.find((entry) => dateKey <= entry.until);
  return found ? (found.slots ?? []) : (medication.slots ?? []);
}

/** 시간대를 바꿀 때 함께 저장할 값: 오늘까지는 지금 일정을 남겨 둠 (같은 날 여러 번 고쳐도 오늘 일정은 처음 것) */
export function slotChanges(medication, nextSlots, today = dateKeyOf(new Date())) {
  const sameSet = (a, b) => a.length === b.length && a.every((key) => b.includes(key));
  const history = medication.slotHistory ?? [];
  if (sameSet(medication.slots ?? [], nextSlots)) return {};
  if (history.some((entry) => entry.until >= today)) return {};
  return { slotHistory: [...history, { until: today, slots: medication.slots ?? [] }] };
}

// ---------- 중단 · 다시 사용 · 삭제 때 저장할 값 ----------

/** 복용 중단: 오늘부터 다시 사용하기 전까지 일정·알림에서 뺌 */
export function stopChanges(medication, today = dateKeyOf(new Date())) {
  const pauses = (medication.pauses ?? []).filter((pause) => pause.to);
  return { active: false, pauses: [...pauses, { from: today, to: null }] };
}

/** 다시 사용: 오늘부터 일정에 다시 넣음 (중단 기간은 어제까지로 닫음) */
export function resumeChanges(medication, today = dateKeyOf(new Date())) {
  const yesterday = addDays(today, -1);
  const pauses = (medication.pauses ?? [])
    .map((pause) => (pause.to ? pause : { ...pause, to: yesterday }))
    .filter((pause) => pause.to >= pause.from); // 같은 날 중단했다가 다시 쓰면 중단 기간 없음
  const changes = { active: true, pauses };
  // 복용 기간이 끝난 약을 다시 쓰면: 끝난 다음 날 ~ 어제는 복용 대상이 아니었으므로 중단 기간으로 남김
  if (medication.endDate && today > medication.endDate) {
    const from = addDays(medication.endDate, 1);
    if (from <= yesterday) changes.pauses = [...pauses, { from, to: yesterday }];
    changes.durationDays = null;
    changes.endDate = null;
  }
  return changes;
}

/** 삭제(보관): 오늘부터 목록·일정에서 빠지고 지난 기록은 그대로 */
export function hideChanges(medication, today = dateKeyOf(new Date())) {
  return { hidden: true, hiddenOn: today, active: false };
}

/** 오늘 기준 상태: 'active' | 'ended'(기간 끝남) | 'stopped'(보호자가 중단) | 'hidden'(목록에서 삭제) */
export function medicationState(medication, today = dateKeyOf(new Date())) {
  if (medication.hidden) return 'hidden';
  if (!medication.active) return 'stopped';
  if (medication.endDate && today > medication.endDate) return 'ended';
  return 'active';
}

/** 약 관리 목록에 붙는 기간 문구 */
export function periodText(medication, today = dateKeyOf(new Date())) {
  if (!medication.endDate) return '';
  if (today > medication.endDate) return `${shortDate(medication.endDate)} 복용 끝남`;
  const left = daysBetween(today, medication.endDate);
  if (left === 0) return '오늘까지';
  return `${shortDate(medication.endDate)}까지 · ${left}일 남음`;
}

// 약봉투의 "3일분", "총 7일분", "5일치" → 3, 7, 5
export function daysFromText(text) {
  const match = /(\d{1,3})\s*일\s*(?:분|치)/.exec(String(text ?? ''));
  return match ? Number(match[1]) : null;
}
