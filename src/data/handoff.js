// src/data/handoff.js
//
// 인수인계(handoffs)에서 쓰는 선택지와 계산 함수입니다.
// (화면 파일이 길어지지 않도록 계산만 따로 모았습니다)

import { slotLabel } from './slots';

// 식사 (돌봄 기록)
export const MEAL_OPTIONS = ['잘 드심', '조금 드심', '거의 안 드심', '모름'];

// 컨디션 (돌봄 기록)
export const CONDITION_OPTIONS = ['좋음', '보통', '안 좋음', '모름'];

/**
 * 인수인계를 쓰는 시점의 "오늘 복약 현황"을 짧게 요약해 함께 저장합니다.
 * → 다음 보호자가 나중에 봐도 "그때 어떤 상태였는지" 알 수 있습니다.
 * @param status buildTodayStatus() 결과
 */
/** 인수인계 복약 요약 한 줄. 이전 버전 요약(guardian: 기록 읽음 포함)은 저장된 값 그대로 "보호자 확인"으로 */
export function summaryText(summary) {
  if (summary.witnessed !== undefined)
    return `미기록 ${summary.missing} · 자기보고 ${summary.self} · 직접 봄 ${summary.witnessed}`;
  return `미기록 ${summary.missing} · 자기보고 ${summary.self} · 보호자 확인 ${summary.guardian ?? 0}`;
}

export function summarizeMedicationStatus(status) {
  const missingItems = [];
  for (const { medication, cells } of status.rows) {
    for (const { slotKey, log } of cells) {
      if (!log) missingItems.push(`${medication.name} · ${slotLabel(slotKey)}`);
    }
  }
  return {
    total: status.counts.total,
    missing: status.counts.missing,
    self: status.counts.self,
    witnessed: status.counts.witnessed, // 직접 봄 (기록 읽음은 세지 않음)
    missingItems,
  };
}

// ---------------------------------------------
// 인수인계 확인 (사람별)
//   recipients : 받는 사람 목록. 보낼 때 정해 저장합니다. (보낸 사람 제외, 어르신 제외)
//                나중에 가족이 새로 참여해도 지난 인수인계의 받는 사람은 바뀌지 않습니다.
//   acks       : { [memberId]: { name, at } } 사람마다 따로 저장. 한 명이 확인해도 다른 사람은 그대로 "확인 전"
//   모든 받는 사람이 확인하면 "확인됨"입니다.
//   recipients 가 없는 예전 기록은 예전 방식(한 명이 확인하면 끝)으로 읽습니다. 기록은 지우거나 바꾸지 않습니다.
// ---------------------------------------------

/** 보낼 때 받는 사람을 정함: 특정 보호자 한 명, 또는 보낸 사람을 뺀 지금의 모든 보호자 */
export function buildRecipients(members, user, toMemberId) {
  const guardians = members.filter((member) => member.role === 'guardian' && !member.hidden && member.id !== user.memberId);
  const picked = toMemberId ? guardians.filter((member) => member.id === toMemberId) : guardians;
  return picked.map((member) => ({ memberId: member.id, name: member.name }));
}

/**
 * 확인 현황
 * @returns {{ legacy, people: Array<{memberId, name, ack}>, acker, count, total, done, lastAt }}
 *   legacy: 받는 사람 목록이 없는 예전 방식 기록.
 *     사람별 확인 상태가 저장되지 않았으므로 people 을 만들지 않고,
 *     실제로 저장된 확인자·시각(acker)만 그대로 보여 줍니다. ("기존 방식으로 확인됨")
 */
/** 지금 버전을 읽었는지 (수정되어 버전이 올라가면 예전 읽음은 "수정 전"으로 남고 다시 읽을 것이 됨) */
export function isCurrentAck(handoff, ack) {
  return Boolean(ack) && (ack.version ?? 1) >= (handoff.version ?? 1);
}

export function ackState(handoff) {
  const acks = handoff.acks ?? {};
  if (Array.isArray(handoff.recipients)) {
    const people = handoff.recipients.map((person) => {
      const ack = acks[person.memberId] ?? null;
      return { ...person, ack, current: isCurrentAck(handoff, ack) };
    });
    const acked = people.filter((person) => person.current);
    return {
      legacy: false,
      people,
      acker: null,
      count: acked.length,
      total: people.length,
      done: people.length > 0 && acked.length === people.length,
      lastAt: acked.length > 0 ? Math.max(...acked.map((person) => person.ack.at ?? 0)) : null,
    };
  }
  const firstAckId = Object.keys(acks)[0];
  const acker = handoff.acknowledged
    ? { name: handoff.acknowledgedBy ?? null, at: handoff.acknowledgedAt ?? null }
    : firstAckId
      ? acks[firstAckId]
      : null;
  return { legacy: true, people: [], acker, count: acker ? 1 : 0, total: 1, done: Boolean(acker), lastAt: acker?.at ?? null };
}

/**
 * 이 인수인계에 대한 "나"의 확인 상태
 *   'needed' : 내가 받는 사람이고 아직 확인 안 함
 *   'saving' : 확인을 눌렀지만 서버 저장이 아직 끝나지 않음 (저장되기 전까지 확인할 목록에 남김)
 *   'done'   : 확인함   /  'none' : 내가 받는 사람이 아님 (내가 보낸 것 포함)
 */
/**
 * 돌봄 메모·전달사항 (입력란 하나). 예전에 '특이사항'(careNote)과 '다음 보호자에게'(message)로
 * 따로 저장된 기록은 둘 다 잃지 않게 줄을 바꿔 이어서 보여 줌
 */
export function noteOf(handoff) {
  return [handoff?.message, handoff?.careNote]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .join('\n');
}

/** "식사: 잘 드심 · 컨디션: 보통" */
export function mealConditionText(handoff) {
  return [handoff?.meal && `식사: ${handoff.meal}`, handoff?.condition && `컨디션: ${handoff.condition}`]
    .filter(Boolean)
    .join(' · ');
}

/** 보낸 사람이 취소한 인수인계 (이전 버전의 deleted 포함) */
export function isCancelled(handoff) {
  return Boolean(handoff?.cancelled || handoff?.deleted);
}

export function myAckStatus(handoff, user) {
  if (handoff.fromMemberId === user.memberId) return 'none';
  if (isCancelled(handoff)) return 'none'; // 취소된 인수인계는 읽어야 할 목록에서 빠짐
  const acks = handoff.acks ?? {};
  if (Array.isArray(handoff.recipients)) {
    if (!handoff.recipients.some((person) => person.memberId === user.memberId)) return 'none';
  } else {
    if (handoff.toMemberId && handoff.toMemberId !== user.memberId) return 'none';
    // 예전 기록은 누군가 확인했으면 끝
    if (!acks[user.memberId] && (handoff.acknowledged || Object.keys(acks).length > 0)) return 'none';
  }
  if (!isCurrentAck(handoff, acks[user.memberId])) return 'needed';
  return handoff._pending ? 'saving' : 'done';
}

/** 내가 아직 확인하지 않은 인수인계인지 (기간 제한 없음, 저장이 끝나야 빠짐) */
export function isPendingFor(handoff, user) {
  const status = myAckStatus(handoff, user);
  return status === 'needed' || status === 'saving';
}

// 이름 비교용 (띄어쓰기 무시) → 같은 사람이 두 번 등록되는 것을 막는 데 사용
export function normalizeName(name) {
  return String(name ?? '')
    .replace(/\s+/g, '')
    .trim();
}

export function findDuplicateMember(members, name, role) {
  const key = normalizeName(name);
  return members.find((member) => normalizeName(member.name) === key && member.role === role) ?? null;
}

// ---------------------------------------------
// 약 관련 살펴본 것 (인수인계)
//   보호자가 약 등록 때 적은 "살펴볼 증상"이 있는 약만 나옵니다.
//   보호자가 직접 [이상 없었어요] 또는 [확인 요청]을 눌러야 기록됩니다. (자동으로 "이상 없음"이 되지 않음)
// ---------------------------------------------

export const OBSERVATION = { OK: 'ok', CHECK: 'check' };

/** 인수인계에 저장할 목록: 보호자가 고른 약만 */
export function buildObservations(medications, picks) {
  return medications
    .filter((medication) => picks[medication.id]?.result)
    .map((medication) => ({
      medicationId: medication.id,
      name: medication.name,
      symptoms: medication.watchSymptoms ?? [],
      result: picks[medication.id].result,
      note: (picks[medication.id].note ?? '').trim(),
    }));
}

/** 화면 표시용: 확인 요청 목록과 이상 없었던 약 이름 */
export function splitObservations(handoff) {
  const list = handoff?.medObservations ?? [];
  return {
    check: list.filter((item) => item.result === OBSERVATION.CHECK),
    ok: list.filter((item) => item.result === OBSERVATION.OK).map((item) => item.name),
  };
}
