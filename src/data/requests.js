// src/data/requests.js
//
// 살펴볼 요청 (보호자 → 다른 보호자)
//
// 이음약에는 서로 다른 세 가지 상태가 있고, 한 버튼이 둘 이상을 바꾸지 않습니다.
//   1) 인수인계 읽음 : handoffs/{id}.acks[memberId]       받는 사람마다 따로
//   2) 복약 기록     : medicationLogs/{날짜_약_시간대}      약 1개 × 날짜·시간대 1번
//   3) 살펴볼 요청   : careRequests/{id}                   요청 1건마다, 보호자 모두가 같은 상태를 봄
//
// 요청 종류
//   dose    : 복약 여부 확인. 날짜·시간대·약이 정해져 있음
//   symptom : 증상·상태 확인. 관련 약은 참고로만 붙임 (약과의 인과관계를 앱이 판단하지 않음)
//
// 완료 조건
//   dose    : 확인 결과를 저장했을 때. 결과는 무엇으로 알았는지에 따라 나눔
//             직접 복용을 봤어요        → 요청한 날짜가 오늘이고 기록이 없을 때만. 직접 목격 기록을 만듦
//             드셨다고 말씀하셨어요      → 기록이 있으면 그 기록에 연결, 없으면 "들은 기록"(자기보고 계열)을 요청한 날짜·시간대에 만듦
//             안 드셨다고 말씀하셨어요   → 복약 기록은 만들지 않음. 결과로만 남아 "기록 없음"과 구분해 보여 줌
//             확인하지 못했어요          → 완료가 아님
//             요청한 약·날짜·시간대는 바뀌지 않고, 결과에는 실제로 확인한 시각(at)이 따로 남음
//             말로 들은 것을 직접 목격으로 저장하지 않고, 다른 날짜·시간대 기록으로 완료하지 않음
//             연결된 기록이 정정되면 다시 확인 대상이 됨
//   symptom : 실제로 확인한 결과(증상 없음 / 증상 계속됨)를 저장했을 때
//             복약 기록이 생겨도, 인수인계를 읽어도 완료되지 않음
//   "확인하지 못함"은 완료가 아니므로 계속 처리할 요청에 남음
//   결과는 덮어쓰지 않고 results 에 이어 붙임 (정정하면 "다시 확인 필요"가 추가됨)

import { STATUS, normalizeStatus, recordSignature, slotLabel } from './slots';
import { shortDate } from './period';

export const REQUEST_KIND = { DOSE: 'dose', SYMPTOM: 'symptom' };

export const KIND_LABEL = {
  [REQUEST_KIND.DOSE]: '복약 여부 확인',
  [REQUEST_KIND.SYMPTOM]: '증상·상태 확인',
};

export const OUTCOME = {
  DOSE_RECORD: 'dose-record', // (이전 버전) 기존 기록과 맞춰 확인
  DOSE_WITNESSED: 'dose-witnessed', // 복용을 직접 보고 기록
  DOSE_HEARD_TAKEN: 'dose-heard-taken', // 드셨다고 말씀하심
  DOSE_HEARD_NOT: 'dose-heard-not-taken', // 안 드셨다고 말씀하심
  SYMPTOM_NONE: 'symptom-none',
  SYMPTOM_ONGOING: 'symptom-ongoing',
  UNABLE: 'unable', // 확인하지 못함 → 계속 남음
  REOPENED: 'reopened', // 결과 정정 → 다시 확인 필요
  WITHDRAWN: 'withdrawn', // 보낸 사람이 인수인계를 취소해 처리 전 요청이 취소됨
  CONFLICT_KEPT: 'conflict-kept', // 답변과 기록이 다른 것을 검토하고 기록을 그대로 두기로 함 (요청 상태와 무관)
};

export const OUTCOME_LABEL = {
  [OUTCOME.DOSE_RECORD]: '기록과 맞춰 확인',
  [OUTCOME.DOSE_WITNESSED]: '직접 복용을 봤어요',
  [OUTCOME.DOSE_HEARD_TAKEN]: '드셨다고 말씀하셨어요',
  [OUTCOME.DOSE_HEARD_NOT]: '안 드셨다고 말씀하셨어요',
  [OUTCOME.SYMPTOM_NONE]: '증상 없음',
  [OUTCOME.SYMPTOM_ONGOING]: '증상 계속됨',
  [OUTCOME.UNABLE]: '확인하지 못했어요',
  [OUTCOME.REOPENED]: '결과 정정 · 다시 확인 필요',
  [OUTCOME.WITHDRAWN]: '보낸 사람이 취소함',
  [OUTCOME.CONFLICT_KEPT]: '검토 후 기록 유지',
};

const DONE = new Set([
  OUTCOME.DOSE_RECORD,
  OUTCOME.DOSE_WITNESSED,
  OUTCOME.DOSE_HEARD_TAKEN,
  OUTCOME.DOSE_HEARD_NOT,
  OUTCOME.SYMPTOM_NONE,
  OUTCOME.SYMPTOM_ONGOING,
]);

export function isDoneOutcome(outcome) {
  return DONE.has(outcome);
}

/** 복약 여부 확인 요청이 가리키는 복약 기록 문서 ID (복약 기록과 같은 규칙) */
export function requestLogId(request) {
  return `${request.date}_${request.medicationId}_${request.slot ?? 'none'}`;
}

/** 그 날짜·시간대의 유효한(정정되지 않은) 복약 기록. 다른 날짜·시간대 기록은 쓰지 않음 */
export function doseLogFor(request, logs) {
  if (request.kind !== REQUEST_KIND.DOSE) return null;
  const log = logs.find((item) => item.id === requestLogId(request));
  if (!log || normalizeStatus(log.status) === STATUS.CANCELLED) return null;
  return log;
}

/**
 * 요청의 지금 상태 (저장된 결과 + 연결된 복약 기록으로 계산)
 * @returns {{ status: 'open'|'done'|'review', last, attempts }}
 *   review: 완료됐었지만 연결된 복약 기록이 정정되어 다시 확인이 필요함
 */
export function requestState(request, logs = []) {
  let status = 'open';
  let last = null;
  for (const result of request.results ?? []) {
    if (isDoneOutcome(result.outcome)) {
      status = 'done';
      last = result;
    } else if (result.outcome === OUTCOME.REOPENED) {
      status = 'open';
      last = result;
    } else if (result.outcome === OUTCOME.WITHDRAWN && status !== 'done') {
      status = 'withdrawn';
      last = result;
    }
  }
  if (status === 'done' && last.logId) {
    const log = logs.find((item) => item.id === last.logId);
    if (!log || normalizeStatus(log.status) === STATUS.CANCELLED) status = 'review';
  }
  const attempts = (request.results ?? []).filter((result) => result.outcome === OUTCOME.UNABLE);
  return { status, last, attempts };
}

export function isOpenRequest(request, logs) {
  const status = requestState(request, logs).status;
  return status === 'open' || status === 'review';
}

/**
 * 답변과 기록의 불일치: "안 드셨다고 말씀하셨어요"로 완료됐는데 그 날짜·시간대에 유효한 복약 기록이 있음
 * 요청은 완료(답변 확인) 그대로 두고, 불일치는 기록을 정정하거나 "검토 후 기록 유지"를 할 때까지 따로 남김
 */
export function conflictFor(request, logs) {
  if (request.kind !== REQUEST_KIND.DOSE) return null;
  const state = requestState(request, logs);
  if (state.status !== 'done' || state.last.outcome !== OUTCOME.DOSE_HEARD_NOT) return null;
  const log = doseLogFor(request, logs);
  if (!log) return null;
  // 검토 후 기록 유지: 지금 답변 이후에 검토했고, 그때와 기록의 실질적인 내용이 같으면 해결된 것으로 봄
  //   [기록 읽음]처럼 내용이 그대로인 변화는 다시 검토하지 않음
  //   기록 내용이 바뀌거나(정정 후 재기록, 종류 변경) 요청 답변이 새로 저장되면 다시 불일치로 보임
  // 순서로 비교 (같은 시각에 저장돼도 정확하게)
  const results = request.results ?? [];
  const answerIndex = results.lastIndexOf(state.last);
  const kept = results.some(
    (result, index) =>
      index > answerIndex && result.outcome === OUTCOME.CONFLICT_KEPT && result.logSignature === recordSignature(log)
  );
  return kept ? null : { log, answer: state.last };
}

/** 불일치 검토 이력 (해결된 뒤에도 최초 불일치 내용과 검토한 사람·시각을 보여 줌) */
export function conflictHistory(request) {
  return (request.results ?? []).filter((result) => result.outcome === OUTCOME.CONFLICT_KEPT);
}

/** 그 약·날짜·시간대의 불일치 (오늘 화면·7일 기록에 표시) */
export function conflictAt(requests, logs, medicationId, date, slot) {
  for (const request of requests) {
    if (request.medicationId !== medicationId || request.date !== date || request.slot !== slot) continue;
    const conflict = conflictFor(request, logs);
    if (conflict) return conflict;
  }
  return null;
}

/** 나에게 온 요청인지 (받는 사람 목록 기준, 보낸 사람 제외) */
export function isRequestFor(request, user) {
  if (request.fromMemberId === user.memberId) return false;
  return (request.recipients ?? []).some((person) => person.memberId === user.memberId);
}

/** 처리할 요청: 나에게 온 요청 중 아직 완료되지 않은 것 (인수인계를 읽었는지와 무관) */
export function openRequestsFor(requests, logs, user) {
  return requests.filter((request) => isRequestFor(request, user) && isOpenRequest(request, logs));
}

/** 요청 대상 한 줄: "메트포르민정 · 11월 28일 저녁" */
export function requestTarget(request) {
  if (request.kind === REQUEST_KIND.DOSE) {
    return [request.medicationName, `${shortDate(request.date)} ${slotLabel(request.slot)}`].filter(Boolean).join(' · ');
  }
  return request.medicationName ? `관련 약: ${request.medicationName}` : '';
}

/** 작성 화면 입력 검증. 문제가 있으면 안내 문구, 없으면 null */
export function validateRequestDraft(draft, medicationName) {
  if (!draft.kind) return `${medicationName}: 무엇을 확인할지 골라 주세요.`;
  if (draft.kind === REQUEST_KIND.DOSE && (!draft.date || !draft.slot))
    return `${medicationName}: 확인할 날짜와 시간대를 골라 주세요.`;
  if (!String(draft.detail ?? '').trim()) return `${medicationName}: 요청 내용을 적어 주세요.`;
  return null;
}

/** 저장할 요청 문서 (handoffId·보낸 사람·받는 사람은 저장할 때 붙임) */
export function buildRequest(medication, draft) {
  const base = {
    kind: draft.kind,
    medicationId: medication.id,
    medicationName: medication.name,
    detail: String(draft.detail).trim(),
    results: [],
    status: 'open',
  };
  return draft.kind === REQUEST_KIND.DOSE ? { ...base, date: draft.date, slot: draft.slot } : base;
}

/** 직접 복용을 봤어요는 요청한 날짜가 오늘일 때만 (어제 약을 오늘 본 것으로 저장하지 않음) */
export function canWitness(request, todayKey) {
  return request.kind === REQUEST_KIND.DOSE && request.date === todayKey;
}

/**
 * 그 약·날짜·시간대에 대해 보호자가 들은 답 (완료된 복약 여부 확인 요청 중 가장 최근)
 * "안 드셨다고 들음"을 "기록 없음"과 구분해 보여 줄 때 사용
 */
export function doseAnswerFor(requests, logs, medicationId, date, slot) {
  let found = null;
  for (const request of requests) {
    if (
      request.kind !== REQUEST_KIND.DOSE ||
      request.medicationId !== medicationId ||
      request.date !== date ||
      request.slot !== slot
    )
      continue;
    const state = requestState(request, logs);
    if (state.status !== 'done') continue;
    if (!found || state.last.at > found.at) found = state.last;
  }
  return found;
}
