// src/data/slots.js
//
// 복용 "시간대", 복약 기록 "상태", 오늘 현황 계산을 한곳에 모은 파일입니다.
//
// - 시간대는 보호자가 등록할 때 직접 고릅니다. 앱이 정확한 시각을 만들어 내지 않습니다.
// - 복약 기록 상태는 "누가 무엇을 했는지"를 섞지 않도록 4가지로 나눕니다.
//     복용했다고 입력함 (어르신 자기보고)
//     보호자가 기록 확인함 (자기보고를 읽고 확인했을 뿐, 복용을 본 것은 아님)
//     보호자가 복용 직접 확인함 (복용 장면을 직접 봄)
//     잘못된 기록으로 정정됨 (실수로 누른 기록 등. 지우지 않고 이력으로 남김)

import { isCurrentOn, slotsOn } from './period';

export const SLOTS = [
  { key: 'morning', label: '아침' },
  { key: 'lunch', label: '점심' },
  { key: 'evening', label: '저녁' },
  { key: 'bedtime', label: '자기 전' },
];

export function slotLabel(key) {
  return SLOTS.find((slot) => slot.key === key)?.label ?? '시간대 없음';
}

// 항상 아침→점심→저녁→자기 전 순서로 정렬
export function sortSlots(keys = []) {
  return SLOTS.map((slot) => slot.key).filter((key) => keys.includes(key));
}

// 고른 시간대 수로 "1일 N회"를 계산 (따로 입력받지 않음)
export function frequencyText(slotKeys = []) {
  const count = sortSlots(slotKeys).length;
  return count > 0 ? `1일 ${count}회` : '';
}

// ---------------------------------------------
// 복약 기록 상태
// ---------------------------------------------

export const STATUS = {
  SELF: 'self-reported',
  REVIEWED: 'record-reviewed', // 이전 버전에서 [기록 읽음]이 바꾸던 상태. 지금은 자기보고로 읽음 (아래 LEGACY)
  WITNESSED: 'guardian-witnessed',
  HEARD: 'heard-from-elder', // 보호자가 어르신께 여쭤 "드셨다"는 답을 들음 (자기보고 계열, 직접 목격 아님)
  CANCELLED: 'cancelled',
};

// [기록 읽음]은 복약 증거가 아니라 "보호자가 이 기록을 읽었다"는 표시입니다.
// 그래서 기록 종류(상태)를 바꾸지 않고, 이력(history)에 읽은 사람·시각만 남깁니다.
// 이전 버전에서 상태를 바꿔 저장한 기록('record-reviewed', 'guardian-confirmed')도 원래 종류인 자기보고로 읽습니다.
const LEGACY = { 'guardian-confirmed': STATUS.SELF, 'record-reviewed': STATUS.SELF };

export function normalizeStatus(status) {
  return LEGACY[status] ?? status;
}

// label: 긴 설명, short: 칩에 쓰는 짧은 이름, tone: 색
export const STATUS_INFO = {
  missing: { label: '미기록', short: '미기록', tone: 'neutral' },
  [STATUS.SELF]: { label: '복용했다고 입력함', short: '자기보고', tone: 'success' },
  [STATUS.WITNESSED]: { label: '보호자가 복용을 직접 봄', short: '직접 봄', tone: 'primary' },
  [STATUS.HEARD]: { label: '드셨다고 말씀하심 · 보호자가 들음', short: '들은 기록', tone: 'success' },
  [STATUS.CANCELLED]: { label: '잘못된 기록으로 정정됨', short: '정정됨', tone: 'neutral' },
};

// 어르신 화면용 짧은 문구 ("드셨어요" 대신 "기록했어요": 기록 ≠ 복용 입증)
// "확인했어요"는 인수인계를 읽었다는 뜻으로만 쓰므로 여기서는 쓰지 않습니다.
const ELDER_TEXT = {
  [STATUS.SELF]: '기록했어요',
  [STATUS.WITNESSED]: '보호자가 드시는 걸 봤어요',
  [STATUS.HEARD]: '드셨다고 보호자에게 말씀하셨어요',
  [STATUS.CANCELLED]: '고친 기록',
};

// 기록 시각 표시. 보호자가 넣은 기록("직접 봤어요", "드셨다고 들음")은 앱에 입력한 시각이지 실제 복용 시각이 아니므로
// "입력 오후 5:51"로, 대상 날짜와 다른 날 입력했으면 "입력 11월 29일 오전 9:10"처럼 입력한 날짜도 붙임
const GUARDIAN_ACTION = { [STATUS.WITNESSED]: 'witnessed', [STATUS.HEARD]: 'heard' };

function inputDateKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 기록을 앱에 입력한 시각과 사람 */
export function recordInput(log) {
  const action = GUARDIAN_ACTION[normalizeStatus(log.status)];
  const event = action ? [...(log.history ?? [])].reverse().find((item) => item.action === action) : null;
  return { at: event?.at ?? log.takenAt, by: event?.by ?? log.recordedBy, guardian: Boolean(action) };
}

/**
 * 복약 기록의 "실질적인 내용" (불일치 재검토 기준)
 *   누가·언제 입력한 어떤 종류의 기록인지. [기록 읽음]은 내용이 아니라 읽었다는 표시라서 자기보고와 같게 봄
 *   정정 후 다시 기록하거나, 종류가 바뀌면(자기보고 → 직접 봄 등) 달라짐
 */
export function recordSignature(log) {
  if (!log) return null;
  return `${normalizeStatus(log.status)}|${log.takenAt ?? ''}|${log.recordedBy ?? ''}`;
}

// 이력의 기록 행동 → 기록 종류
const ACTION_STATUS = { 'self-reported': STATUS.SELF, witnessed: STATUS.WITNESSED, heard: STATUS.HEARD };

/**
 * 마지막 정정 내용 (7일 기록에서 "정정됨"을 펼쳤을 때)
 * @returns {{ at, by, before: {status, by}|null, after: {status, by}|null } | null}  after 가 null 이면 정정 후 기록 없음
 */
export function correctionOf(log) {
  const history = log?.history ?? [];
  const index = history.map((event) => event.action).lastIndexOf('cancelled');
  if (index < 0) return null;
  const record = (event) => (event && ACTION_STATUS[event.action] ? { status: ACTION_STATUS[event.action], by: event.by } : null);
  const before = [...history.slice(0, index)].reverse().find((event) => ACTION_STATUS[event.action]);
  const after = [...history.slice(index + 1)].reverse().find((event) => ACTION_STATUS[event.action]);
  return { at: history[index].at, by: history[index].by, before: record(before), after: record(after) };
}

/** 이 기록을 읽은 보호자들 (복약 증거가 아니라 읽음 표시) */
export function recordReads(log) {
  if (!log) return [];
  const reads = (log.history ?? [])
    .filter((event) => event.action === 'reviewed')
    .map((event) => ({ name: event.by, byId: event.byId ?? null, at: event.at }));
  // 이전 버전: 상태만 바뀌고 이력이 없으면 읽은 사람은 모름 (만들어 내지 않음)
  if (reads.length === 0 && ['record-reviewed', 'guardian-confirmed'].includes(log.status))
    return [{ name: null, byId: null, at: null }];
  return reads;
}

/** 화면 표시용 기록 이름: 기록 종류 + (읽었으면) "기록 읽음" 표시. 읽음은 종류를 바꾸지 않음 */
export function recordLabel(log) {
  if (!log) return STATUS_INFO.missing.short;
  const base = statusInfo(log.status).short;
  return recordReads(log).length > 0 && normalizeStatus(log.status) === STATUS.SELF ? `${base} · 기록 읽음` : base;
}

export function recordTimeText(log, formatTime) {
  if (!log) return '';
  const input = recordInput(log);
  const otherDay = log.date && input.at && inputDateKey(input.at) !== log.date;
  const date = otherDay ? `${new Date(input.at).getMonth() + 1}월 ${new Date(input.at).getDate()}일 ` : '';
  return input.guardian || otherDay ? `입력 ${date}${formatTime(input.at)}` : formatTime(input.at);
}

export function elderStatusText(status) {
  return ELDER_TEXT[normalizeStatus(status)] ?? '기록 없음';
}

export function statusInfo(status) {
  return STATUS_INFO[normalizeStatus(status)] ?? STATUS_INFO.missing;
}

// 이력(history)의 action 이름 → 화면 문구
export const ACTION_LABELS = {
  'self-reported': '복용했다고 입력',
  witnessed: '복용을 직접 보고 기록',
  heard: '드셨다고 말씀하신 것을 듣고 기록',
  reviewed: '입력된 기록을 읽음',
  cancelled: '잘못된 기록으로 정정',
};

// 상태가 강한 순서 (대표 기록을 고를 때 사용)
const STRENGTH = {
  [STATUS.WITNESSED]: 3,
  [STATUS.SELF]: 1,
  [STATUS.HEARD]: 1,
};

/**
 * 오늘 기록 중 "이 약 + 이 시간대"의 대표 기록을 고릅니다.
 * - 정정된 기록은 대표가 될 수 없습니다. (미기록으로 봄)
 * - 남은 것 중 직접 확인 > 기록 확인 > 자기보고 순, 같으면 최신
 * @returns {{ log: object|null, corrected: object|null }}
 *   corrected: 대표 기록은 없지만 정정된 기록이 있는 경우 (화면에 "정정됨" 안내용)
 */
export function findSlotLog(todayLogs, medicationId, slotKey) {
  const matches = todayLogs.filter((log) => log.medicationId === medicationId && (log.slot ?? null) === slotKey);
  const valid = matches.filter((log) => normalizeStatus(log.status) !== STATUS.CANCELLED);
  const corrected = matches.find((log) => normalizeStatus(log.status) === STATUS.CANCELLED) ?? null;

  if (valid.length === 0) return { log: null, corrected };

  const best = valid.reduce((a, b) => {
    const sa = STRENGTH[normalizeStatus(a.status)] ?? 0;
    const sb = STRENGTH[normalizeStatus(b.status)] ?? 0;
    if (sa !== sb) return sa > sb ? a : b;
    return (a.takenAt ?? 0) >= (b.takenAt ?? 0) ? a : b;
  });
  return { log: best, corrected: null };
}

/**
 * 오늘 복약 현황 표를 만듭니다. (보호자 홈, 어르신 홈, 인수인계 요약에서 공통 사용)
 * @returns {{
 *   rows: Array<{ medication, cells: Array<{ slotKey, log, corrected }> }>,
 *   unslotted: Array<{ medication, log, corrected }>,
 *   counts: { total, missing, self, witnessed, guardian }
 *   guardian = 직접 봄만 (기록을 읽은 것은 복약 증거가 아니므로 세지 않음)
 * }}
 */
export function buildTodayStatus(medications, todayLogs) {
  // 오늘 복용 대상인 약만 (중단·삭제·복용 기간이 끝난 약 제외)
  const today = dateKeyOf(new Date());
  const active = medications.filter((medication) => isCurrentOn(medication, today));
  const rows = [];
  const unslotted = [];
  const counts = { total: 0, missing: 0, self: 0, witnessed: 0, guardian: 0 };

  const count = (log) => {
    counts.total += 1;
    const status = log ? normalizeStatus(log.status) : null;
    if (!log) counts.missing += 1;
    else if (status === STATUS.WITNESSED) counts.witnessed += 1;
    else counts.self += 1;
  };

  for (const medication of active) {
    const slotKeys = sortSlots(slotsOn(medication, today));

    if (slotKeys.length === 0) {
      const found = findSlotLog(todayLogs, medication.id, null);
      unslotted.push({ medication, ...found });
      continue;
    }

    const cells = slotKeys.map((slotKey) => {
      const found = findSlotLog(todayLogs, medication.id, slotKey);
      count(found.log);
      return { slotKey, ...found };
    });
    rows.push({ medication, cells });
  }

  counts.guardian = counts.witnessed;
  return { rows, unslotted, counts };
}

/**
 * 어르신 홈용: 시간대별로 "오늘 먹을 약"을 묶습니다.
 * @returns Array<{ slotKey, label, items: Array<{ medication, log, corrected }> }>
 */
export function groupBySlot(status) {
  const groups = SLOTS.map((slot) => ({ slotKey: slot.key, label: slot.label, items: [] }));
  for (const { medication, cells } of status.rows) {
    for (const cell of cells) {
      groups.find((group) => group.slotKey === cell.slotKey).items.push({ medication, log: cell.log, corrected: cell.corrected });
    }
  }
  return groups.filter((group) => group.items.length > 0);
}

// ---------------------------------------------
// "지금" 시간대와 시간대별 요약
// ---------------------------------------------

// 화면에서 어느 시간대를 "지금"으로 크게 보여 줄지 정하는 기준입니다.
// 복용 시각을 안내하는 것이 아니라, 화면 강조 위치만 정합니다.
// (복용 시각은 보호자가 등록한 시간대·안내 문구를 따릅니다)
const NOW_WINDOWS = [
  { key: 'morning', until: 11 }, // 04:00 ~ 10:59
  { key: 'lunch', until: 16 }, // 11:00 ~ 15:59
  { key: 'evening', until: 21 }, // 16:00 ~ 20:59
  { key: 'bedtime', until: 24 }, // 21:00 ~ 03:59
];

export function currentSlotKey(date = new Date()) {
  const hour = date.getHours();
  if (hour < 4) return 'bedtime';
  return NOW_WINDOWS.find((window) => hour < window.until).key;
}

export function slotIndex(key) {
  return SLOTS.findIndex((slot) => slot.key === key);
}

/**
 * 시간대별 요약 (어르신 시간표, 보호자 시간대 띠에서 사용)
 * @returns Array<{ slotKey, label, items, total, done, phase: 'past'|'now'|'future', allDone, lastTakenAt }>
 *   done: 기록이 있는 약 수 (자기보고·보호자 확인 모두 포함, 정정된 기록은 제외)
 */
export function buildSlotSummary(status, now = new Date()) {
  const nowIndex = slotIndex(currentSlotKey(now));
  return groupBySlot(status).map((group) => {
    const index = slotIndex(group.slotKey);
    const done = group.items.filter((item) => item.log).length;
    const takenTimes = group.items.filter((item) => item.log).map((item) => item.log.takenAt ?? 0);
    return {
      ...group,
      total: group.items.length,
      done,
      allDone: done === group.items.length,
      phase: index < nowIndex ? 'past' : index === nowIndex ? 'now' : 'future',
      lastTakenAt: takenTimes.length > 0 ? Math.max(...takenTimes) : null,
    };
  });
}

// 어르신 홈의 큰 칸: 지금 시간대에 약이 있으면 그것, 없으면 오늘 남은 다음 시간대
export function pickHeroSlot(slotSummary) {
  const now = slotSummary.find((slot) => slot.phase === 'now');
  if (now) return { ...now, label2: '지금' };
  const next = slotSummary.find((slot) => slot.phase === 'future');
  return next ? { ...next, label2: '다음' } : null;
}

// 기록 상태 → 표식 종류 (StatusMark 의 kind)
export function markKind(log) {
  if (!log) return 'missing';
  if (log._pending) return 'pending';
  const status = normalizeStatus(log.status);
  if (status === STATUS.WITNESSED) return 'witnessed';
  if (status === STATUS.CANCELLED) return 'cancelled';
  return 'self';
}

// ---------------------------------------------
// 최근 7일 "복약 기록 현황" (보호자 기록 탭)
//   복용 여부를 판단하지 않고, 기록이 남았는지만 4가지로 나눕니다.
//     all     : 그 시간대 약이 모두 기록됨
//     partial : 일부 약만 기록됨
//     missing : 기록이 없음 (= "안 먹음"이 아님)
//     none    : 그 시간대에 등록된 약이 없음
//     upcoming: 오늘 아직 오지 않은 시간대 (예정)
//
// 약에는 "언제부터 언제까지 먹었는지"가 없어서 아래 기준을 씁니다. (화면에도 안내)
//   - 등록일(createdAt) 이전 날짜에는 그 약을 포함하지 않음
//   - 복용 중단·목록 삭제한 약, 복용 기간 밖의 날짜는 그날 그 시간대에 기록이 있을 때만 포함
// ---------------------------------------------

export function dateKeyOf(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function logDateKey(log) {
  if (log.date) return log.date;
  return log.takenAt ? dateKeyOf(new Date(log.takenAt)) : null;
}

/**
 * @returns Array<{ dateKey, date, isToday, cells: Array<{ slotKey, state, total, done, items }> }>
 *   오래된 날짜 → 오늘 순서. items: [{ medication, log }]
 */
export function buildWeekSummary(medications, logs, now = new Date(), days = 7) {
  const result = [];
  const nowIndex = slotIndex(currentSlotKey(now));

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dateKey = dateKeyOf(day);
    const dayEnd = day.getTime() + 24 * 60 * 60 * 1000;
    const isToday = offset === 0;
    const dayLogs = logs.filter((log) => logDateKey(log) === dateKey);

    const cells = SLOTS.map((slot) => {
      const items = [];
      for (const medication of medications) {
        const { log, corrected } = findSlotLog(dayLogs, medication.id, slot.key);
        // 그날 적용되던 일정 (시간대 변경은 다음 날부터, 등록 전·중단·삭제·기간 밖은 빠짐)
        const scheduled =
          slotsOn(medication, dateKey).includes(slot.key) &&
          !(medication.createdAt && medication.createdAt >= dayEnd) &&
          isCurrentOn(medication, dateKey);
        if (!scheduled && !log) continue; // 일정이 바뀌어도 기록이 있는 칸은 사라지지 않음
        items.push({ medication, log, corrected });
      }
      const total = items.length;
      const done = items.filter((item) => item.log).length;
      let state;
      if (total === 0) state = 'none';
      else if (done === total) state = 'all';
      else if (done > 0) state = 'partial';
      else if (isToday && slotIndex(slot.key) > nowIndex) state = 'upcoming';
      else state = 'missing';
      return { slotKey: slot.key, state, total, done, items };
    });

    result.push({ dateKey, date: day, isToday, cells });
  }
  return result;
}

// 주간 표 아래 요약 (칸 수). 비율(%)은 일부러 쓰지 않음
export function countWeekStates(week) {
  const counts = { all: 0, partial: 0, missing: 0 };
  for (const day of week) {
    for (const cell of day.cells) {
      if (counts[cell.state] !== undefined) counts[cell.state] += 1;
    }
  }
  return counts;
}
