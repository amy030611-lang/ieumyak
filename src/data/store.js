// src/data/store.js
//
// 앱의 모든 데이터를 저장·조회하는 "창구" 파일입니다. (Firebase Firestore)
//
// Firestore 안의 데이터 구조 (JSON 문서)
//
//   families/{가족코드}
//     ├─ members/{자동id}          가족 구성원 (이름, 역할)
//     ├─ medications/{자동id}      보호자가 등록한 약
//     ├─ medicationLogs/{날짜_약id_시간대}
//     │     복약 기록. 하루·약·시간대마다 문서 1개 → 두 번 눌러도, 두 폰에서 동시에 눌러도 중복되지 않음
//     │     { status, medicationSnapshot(그때의 약 정보), history: [누가 언제 무엇을 했는지] }
//     ├─ handoffs/{자동id}         인수인계 (식사·컨디션 포함)
//     └─ settings/reminders        복약 시간 알림 설정 (보호자가 정함)
//        settings/reminderStatus   어르신 폰에 알림이 예약됐는지 (어르신 폰이 알려 줌)
//        settings/display          어르신 화면 글자 크기 (보호자가 정함)
//
// 모든 subscribe 함수는 callback(목록, { offline }) 형태로 알려 줍니다.
//   offline: 서버가 아닌 폰에 남아 있는 정보만 보여 주는 중이면 true (인터넷 끊김 표시에 사용)

import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { STATUS, normalizeStatus, recordSignature } from './slots';
import { medicationSnapshot } from './medication';
import { hideChanges, resumeChanges, slotChanges, stopChanges } from './period';
import { OUTCOME, isDoneOutcome, requestLogId } from './requests';

// ---------------------------------------------
// 0. 지금 이 폰이 속한 가족 코드
// ---------------------------------------------

let currentFamilyCode = null;

export function setCurrentFamily(code) {
  currentFamilyCode = code;
}

export function getCurrentFamily() {
  return currentFamilyCode;
}

function familyCollection(name) {
  if (!currentFamilyCode) {
    throw new Error('가족 코드가 설정되지 않았습니다. 처음 화면에서 가족 코드를 입력해 주세요.');
  }
  return collection(db, 'families', currentFamilyCode, name);
}

// _pending: 이 폰에서 바꿨지만 아직 서버가 확인하지 않은 문서 → 화면에 "동기화 대기 중" 표시
// (_pending 은 화면 표시용이라 저장할 때 다시 보내지 않습니다)
function toItem(snapshot) {
  return { id: snapshot.id, ...snapshot.data(), _pending: snapshot.metadata?.hasPendingWrites ?? false };
}

// 공통 실시간 구독 (인터넷 끊김 여부도 함께 전달)
function subscribeQuery(q, callback, label) {
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => callback(snapshot.docs.map(toItem), { offline: snapshot.metadata.fromCache }),
    (error) => console.error(`[Firestore] ${label} 구독 오류:`, error)
  );
}

// 저장 실패 이유를 사람이 읽을 수 있는 문장으로
export function explainSaveError(error) {
  if (error?.code === 'already-recorded') return error.message;
  if (error?.code === 'unavailable' || /offline/i.test(String(error?.message))) {
    return '인터넷 연결이 없어 저장하지 못했어요. 다시 시도해 주세요.';
  }
  if (error?.code === 'permission-denied') {
    return '저장 권한이 없어요. Firestore 보안 규칙을 확인해 주세요.';
  }
  // 앱이 직접 만든 한국어 안내(예: "기록을 찾지 못했어요.")는 그대로 보여 주기
  if (/[가-힣]/.test(String(error?.message ?? ''))) return error.message;
  return '저장하지 못했어요. 다시 시도해 주세요.';
}

// ---------------------------------------------
// 1. 가족 만들기 / 참여하기
// ---------------------------------------------

// 헷갈리는 글자(0/O, 1/I/L)는 뺀 6자리 코드 (31가지 문자 → 약 8억 8천만 가지 조합)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function makeFamilyCode() {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function normalizeFamilyCode(input) {
  return String(input ?? '')
    .toUpperCase()
    .replace(/\s+/g, '');
}

export async function familyExists(code) {
  const snapshot = await getDoc(doc(db, 'families', code));
  return snapshot.exists();
}

export async function createFamily(userName = null) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = makeFamilyCode();
    if (!(await familyExists(code))) {
      await setDoc(doc(db, 'families', code), { createdAt: Date.now(), createdBy: userName });
      return code;
    }
  }
  throw new Error('가족 코드를 만들지 못했습니다. 다시 시도해 주세요.');
}

// ---------------------------------------------
// 2. 약 목록 (medications)
// ---------------------------------------------

export function subscribeMedications(callback) {
  return subscribeQuery(query(familyCollection('medications'), orderBy('createdAt')), callback, '약 목록');
}

export async function addMedication(data, userName) {
  const now = Date.now();
  const ref = await addDoc(familyCollection('medications'), {
    ...data,
    active: true,
    registeredBy: userName,
    createdAt: now,
    updatedAt: now,
    updatedBy: userName,
  });
  return ref.id;
}

export async function updateMedication(id, changes, userName) {
  await updateDoc(doc(familyCollection('medications'), id), {
    ...changes,
    updatedAt: Date.now(),
    updatedBy: userName,
  });
}

/** 약 정보 수정. 복용 시간대가 바뀌면 오늘까지는 원래 시간대로 계산되도록 남겨 둠 (내일부터 적용) */
export async function editMedication(id, changes, userName) {
  const ref = doc(familyCollection('medications'), id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('약을 찾지 못했어요.');
    const current = snapshot.data();
    transaction.update(ref, {
      ...changes,
      ...(changes.slots ? slotChanges(current, changes.slots) : {}),
      updatedAt: Date.now(),
      updatedBy: userName,
    });
  });
}

// 복용 중단 / 다시 사용 / 삭제(보관) — 문서를 지우지 않고 날짜와 함께 상태만 바꿉니다.
//   지난 복약 기록·7일 기록 현황·인수인계에 남은 약 이름은 그대로입니다.
export async function stopMedication(medication, userName) {
  await updateMedication(medication.id, stopChanges(medication), userName);
}

export async function resumeMedication(medication, userName) {
  await updateMedication(medication.id, resumeChanges(medication), userName);
}

export async function hideMedication(medication, userName) {
  await updateMedication(medication.id, { ...hideChanges(medication), hiddenAt: Date.now(), hiddenBy: userName }, userName);
}

export async function getMedication(id) {
  const snapshot = await getDoc(doc(familyCollection('medications'), id));
  return snapshot.exists() ? toItem(snapshot) : null;
}

// ---------------------------------------------
// 3. 복약 기록 (medicationLogs)
//    "먹었어요"는 자기보고이며, 실제 복용을 객관적으로 확인한 것은 아닙니다.
// ---------------------------------------------

// 이 폰의 날짜 기준 'YYYY-MM-DD'
export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function logDocId(dateKey, medicationId, slot) {
  return `${dateKey}_${medicationId}_${slot ?? 'none'}`;
}

export function subscribeMedicationLogs(callback) {
  return subscribeQuery(query(familyCollection('medicationLogs'), orderBy('takenAt')), callback, '복약 기록');
}

/**
 * 새 복약 기록 (어르신 "먹었어요" 또는 보호자 "직접 보고 기록")
 * 같은 날·같은 약·같은 시간대에 유효한 기록이 이미 있으면 저장하지 않습니다. (중복 방지)
 * 정정된 기록만 있으면 그 문서에 새 이력을 이어 붙입니다.
 *
 * @param {{ medication, slot, status }} data  status: STATUS.SELF 또는 STATUS.WITNESSED
 * @param {{ name, memberId }} user
 */
export async function recordDose({ medication, slot, status, date }, user) {
  const dateKey = date ?? todayKey();
  const ref = doc(familyCollection('medicationLogs'), logDocId(dateKey, medication.id, slot));

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    const existing = snapshot.exists() ? snapshot.data() : null;

    if (existing && normalizeStatus(existing.status) !== STATUS.CANCELLED) {
      const error = new Error('이 시간대는 이미 기록되어 있어요.');
      error.code = 'already-recorded';
      throw error;
    }

    const now = Date.now();
    const event = {
      at: now,
      by: user.name,
      byId: user.memberId ?? null,
      action: status === STATUS.WITNESSED ? 'witnessed' : 'self-reported',
    };

    transaction.set(ref, {
      medicationId: medication.id,
      medicationName: medication.name,
      medicationSnapshot: medicationSnapshot(medication),
      slot: slot ?? null,
      date: dateKey,
      status,
      takenAt: now,
      recordedBy: user.name,
      recordedById: user.memberId ?? null,
      history: [...(existing?.history ?? []), event],
      updatedAt: now,
    });
  });
}

/**
 * 기록 상태 바꾸기 (덮어쓰지 않고 history 에 이력을 추가)
 *  - 보호자: "복용 직접 확인함"(WITNESSED)  ※ [기록 읽음]은 상태를 바꾸지 않으므로 markRecordRead 사용
 *  - 어르신·보호자: "잘못된 기록으로 정정"(CANCELLED)
 */
/**
 * [기록 읽음]: 보호자가 이 기록을 읽었다는 표시만 이력에 남깁니다.
 * 기록 종류(자기보고 등)와 복약 집계는 바뀌지 않습니다. 같은 사람이 다시 눌러도 한 번만 남습니다.
 */
export async function markRecordRead(logId, user) {
  const ref = doc(familyCollection('medicationLogs'), logId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('기록을 찾지 못했어요.');
    const data = snapshot.data();
    const history = data.history ?? [{ at: data.takenAt, by: data.recordedBy, byId: null, action: 'self-reported' }];
    if (history.some((event) => event.action === 'reviewed' && event.byId && event.byId === user.memberId)) return;
    transaction.update(ref, {
      history: [...history, { at: Date.now(), by: user.name, byId: user.memberId ?? null, action: 'reviewed' }],
    });
  });
}

export async function updateDoseStatus(logId, newStatus, user, requestId = null) {
  const ref = doc(familyCollection('medicationLogs'), logId);
  const actionOf = {
    [STATUS.WITNESSED]: 'witnessed',
    [STATUS.CANCELLED]: 'cancelled',
  };

  if (!actionOf[newStatus]) throw new Error('바꿀 수 없는 기록 상태예요.');
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('기록을 찾지 못했어요.');
    const data = snapshot.data();
    const now = Date.now();

    // history 가 없는 이전 형식 기록은 처음 기록을 이력으로 만들어 둡니다.
    const history = data.history ?? [{ at: data.takenAt, by: data.recordedBy, byId: null, action: 'self-reported' }];

    transaction.update(ref, {
      status: newStatus,
      history: [
        ...history,
        { at: now, by: user.name, byId: user.memberId ?? null, action: actionOf[newStatus], ...(requestId ? { requestId } : {}) },
      ],
      updatedAt: now,
    });
  });
}

// 오늘(이 폰의 시간 기준) 기록만 골라냅니다.
export function filterTodayLogs(logs) {
  const key = todayKey();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const startMs = start.getTime();
  const endMs = startMs + 24 * 60 * 60 * 1000;
  return logs.filter((log) => (log.date ? log.date === key : log.takenAt >= startMs && log.takenAt < endMs));
}

// ---------------------------------------------
// 4. 가족 구성원 (members)
// ---------------------------------------------

// 목록에서 뺀(hidden) 구성원은 빼고 알려 줍니다.
export function subscribeMembers(callback) {
  return subscribeQuery(
    query(familyCollection('members'), orderBy('createdAt')),
    (items, meta) =>
      callback(
        items.filter((member) => !member.hidden),
        meta
      ),
    '구성원'
  );
}

export async function addMember({ name, role }) {
  const data = { name: name.trim(), role, createdAt: Date.now() };
  const ref = await addDoc(familyCollection('members'), data);
  return { id: ref.id, ...data };
}

// 이름 고치기. 지난 기록에 남은 이름은 그때의 이름 그대로 둡니다.
export async function renameMember(id, name) {
  await updateDoc(doc(familyCollection('members'), id), { name: name.trim(), updatedAt: Date.now() });
}

// 목록에서 빼기: 지우지 않고 숨김 (지난 기록·인수인계의 이름은 그대로)
export async function hideMember(id) {
  await updateDoc(doc(familyCollection('members'), id), { hidden: true, hiddenAt: Date.now() });
}

// ---------------------------------------------
// 5. 인수인계 (handoffs)
// ---------------------------------------------

// 보낸 사람이 삭제한 인수인계(deleted)는 목록에서 뺍니다. 문서는 지우지 않습니다.
export function subscribeHandoffs(callback) {
  return subscribeQuery(
    query(familyCollection('handoffs'), orderBy('createdAt', 'desc')),
    (items, meta) =>
      callback(
        items.filter((item) => !item.deleted),
        meta
      ),
    '인수인계'
  );
}

function notSenderError() {
  const error = new Error('보낸 사람만 고치거나 삭제할 수 있어요.');
  error.code = 'not-sender';
  return error;
}

/**
 * 인수인계 수정 (보낸 사람만): 전달사항·식사·컨디션·특이사항
 * 고치기 전 내용은 edits 에 남기고, 이미 읽은 사람의 읽음 기록은 그대로 둡니다. (화면에 "수정됨"과 시각 표시)
 * 살펴볼 요청은 따로 처리되는 일이라 여기서 바꾸지 않습니다.
 */
export async function editHandoff(id, changes, user) {
  const ref = doc(familyCollection('handoffs'), id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('인수인계를 찾지 못했어요.');
    const data = snapshot.data();
    if (data.fromMemberId !== user.memberId) throw notSenderError();
    if (data.cancelled || data.deleted) throw new Error('취소한 인수인계는 고칠 수 없어요.');
    const fields = ['message', 'careNote', 'meal', 'condition'];
    const before = Object.fromEntries(fields.map((key) => [key, data[key] ?? null]));
    const after = Object.fromEntries(fields.map((key) => [key, changes[key] ?? null]));
    const norm = (value) => String(value ?? '').trim();
    // 메모는 입력란 하나(돌봄 메모·전달사항): 예전 두 칸(message·careNote)을 합친 글자로 비교
    const memo = (value) => [value.message, value.careNote].map(norm).filter(Boolean).join('\n');
    const same =
      memo(before) === memo(after) && norm(before.meal) === norm(after.meal) && norm(before.condition) === norm(after.condition);
    if (same) return; // 바뀐 내용 없음 → 버전 그대로
    const now = Date.now();
    transaction.update(ref, {
      ...after,
      version: (data.version ?? 1) + 1,
      edits: [...(data.edits ?? []), { at: now, by: user.name, before }],
      editedAt: now,
    });
  });
}

/**
 * 인수인계 취소 (보낸 사람만): 문서는 지우지 않고 cancelled 로 표시합니다.
 *   읽어야 할 목록·이음 바통·처리할 요청에서는 빠지고, 인수인계 기록과 요청의 출처로는 계속 볼 수 있습니다.
 *   아직 처리되지 않은 살펴볼 요청만 "보낸 사람이 취소함"으로 닫고, 처리된 결과와 복약 기록은 그대로 둡니다.
 */
export async function cancelHandoff(id, user) {
  const ref = doc(familyCollection('handoffs'), id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('인수인계를 찾지 못했어요.');
    const data = snapshot.data();
    if (data.fromMemberId !== user.memberId) throw notSenderError();
    if (data.cancelled) throw new Error('이미 취소한 인수인계예요.');
    const requestRefs = (data.requestIds ?? []).map((requestId) => doc(familyCollection('careRequests'), requestId));
    const requests = [];
    for (const requestRef of requestRefs) requests.push(await transaction.get(requestRef));
    const now = Date.now();
    requests.forEach((requestSnap, index) => {
      if (!requestSnap.exists()) return;
      const request = requestSnap.data();
      const finished = (request.results ?? []).some((result) => isDoneOutcome(result.outcome));
      const reopened = (request.results ?? []).at(-1)?.outcome === OUTCOME.REOPENED;
      if (finished && !reopened) return;
      transaction.update(requestRefs[index], {
        results: [
          ...(request.results ?? []),
          { at: now, by: user.name, byId: user.memberId ?? null, outcome: OUTCOME.WITHDRAWN, note: '' },
        ],
        status: 'withdrawn',
        updatedAt: now,
      });
    });
    transaction.update(ref, { cancelled: true, cancelledAt: now, cancelledBy: user.name });
  });
}

/**
 * 인수인계 저장. 살펴볼 요청이 있으면 같은 묶음(batch)으로 careRequests 에 따로 저장합니다.
 * (인수인계 읽음과 요청 완료를 서로 독립적으로 관리하기 위해 문서를 나눔)
 */
export async function addHandoff(data, user, requests = []) {
  const now = Date.now();
  const batch = writeBatch(db);
  const ref = doc(familyCollection('handoffs'));
  const recipients = data.recipients ?? [];
  const requestRefs = requests.map(() => doc(familyCollection('careRequests')));
  batch.set(ref, {
    ...data,
    recipients,
    acks: {},
    requestIds: requestRefs.map((item) => item.id),
    fromMemberId: user.memberId,
    fromName: user.name,
    createdAt: now,
  });
  requests.forEach((request, index) => {
    batch.set(requestRefs[index], {
      ...request,
      handoffId: ref.id,
      recipients,
      fromMemberId: user.memberId,
      fromName: user.name,
      createdAt: now,
    });
  });
  await batch.commit();
  return ref.id;
}

// 확인은 사람마다 따로 저장합니다. 다른 사람의 확인 상태는 건드리지 않습니다.
export async function acknowledgeHandoff(id, user, handoff = null) {
  const previous = handoff?.acks?.[user.memberId];
  const earlier = previous ? [...(previous.earlier ?? []), { at: previous.at, version: previous.version ?? 1 }] : [];
  await updateDoc(doc(familyCollection('handoffs'), id), {
    [`acks.${user.memberId}`]: {
      name: user.name,
      at: Date.now(),
      version: handoff?.version ?? 1,
      ...(earlier.length > 0 ? { earlier } : {}),
    },
  });
}

// ---------------------------------------------
// 5-2. 살펴볼 요청 (careRequests)
//   요청 완료는 보호자 모두에게 같은 상태로 공유됩니다. 결과는 이어 붙이고 지우지 않습니다.
//   같은 요청을 두 사람이 동시에 처리하면 트랜잭션에서 나중 사람이 "이미 처리됐어요"를 받습니다.
// ---------------------------------------------

export function subscribeCareRequests(callback) {
  return subscribeQuery(query(familyCollection('careRequests'), orderBy('createdAt', 'desc')), callback, '살펴볼 요청');
}

function alreadyDoneError(last) {
  const error = new Error(`${last.by}님이 이미 처리했어요.`);
  error.code = 'already-done';
  return error;
}

// 지금 완료 상태인지 (연결된 복약 기록이 정정됐으면 완료가 아님)
async function currentDone(transaction, data) {
  let last = null;
  for (const result of data.results ?? []) {
    if (isDoneOutcome(result.outcome)) last = result;
    else if (result.outcome === OUTCOME.REOPENED) last = null;
  }
  if (!last) return null;
  if (last.logId) {
    const log = await transaction.get(doc(familyCollection('medicationLogs'), last.logId));
    if (!log.exists() || normalizeStatus(log.data().status) === STATUS.CANCELLED) return null;
  }
  return last;
}

/**
 * 결과 저장 (증상 없음 / 증상 계속됨 / 확인하지 못함 / 기록과 맞춰 확인)
 * 기록과 맞춰 확인: 요청한 날짜·시간대의 유효한 기록이 있을 때만. 기록 상태는 바꾸지 않음
 */
export async function resolveCareRequest(requestId, { outcome, note = '' }, user) {
  const ref = doc(familyCollection('careRequests'), requestId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('요청을 찾지 못했어요.');
    const data = snapshot.data();
    const done = await currentDone(transaction, data);
    if (done) throw alreadyDoneError(done);

    let logId = null;
    if (outcome === OUTCOME.DOSE_RECORD) {
      logId = requestLogId(data);
      const log = await transaction.get(doc(familyCollection('medicationLogs'), logId));
      if (!log.exists() || normalizeStatus(log.data().status) === STATUS.CANCELLED) {
        const error = new Error('요청한 날짜·시간대의 복약 기록이 없어요.');
        error.code = 'no-record';
        throw error;
      }
    }
    const now = Date.now();
    const result = { at: now, by: user.name, byId: user.memberId ?? null, outcome, note: note.trim(), logId };
    transaction.update(ref, {
      results: [...(data.results ?? []), result],
      status: isDoneOutcome(outcome) ? 'done' : 'open',
      updatedAt: now,
    });
  });
}

/**
 * 복약 여부 확인 요청의 결과 저장 (복약 기록과 요청을 한 트랜잭션으로)
 *   직접 복용을 봤어요      : 요청 날짜가 오늘일 때만. 기록 없음 → 생성, 직접 봄 → 연결,
 *                            자기보고·들은 기록 → 같은 기록을 직접 봄으로 바꾸고 이력 추가 (기록은 항상 1건)
 *   드셨다고 말씀하셨어요   : 기록이 있으면 연결만 (기록은 그대로), 없으면 "들은 기록"을 요청한 날짜·시간대에 생성
 *   안 드셨다고 말씀하셨어요 : 복약 기록은 건드리지 않음 (결과로만 남음)
 *   확인하지 못했어요       : 시도만 남기고 요청은 계속 열림
 * 결과의 at 은 실제로 확인(입력)한 시각, 요청의 date·slot 은 대상 복약 날짜·시간대 (서로 따로 보관)
 */
export async function answerDoseRequest(requestId, outcome, medication, user, note = '') {
  const ref = doc(familyCollection('careRequests'), requestId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('요청을 찾지 못했어요.');
    const data = snapshot.data();
    const logId = requestLogId(data);
    const logRef = doc(familyCollection('medicationLogs'), logId);
    const logSnap = await transaction.get(logRef);
    const done = await currentDone(transaction, data);
    if (done) throw alreadyDoneError(done);
    const existing = logSnap.exists() ? logSnap.data() : null;
    const validLog = existing && normalizeStatus(existing.status) !== STATUS.CANCELLED ? existing : null;
    const now = Date.now();
    const by = { by: user.name, byId: user.memberId ?? null };
    let linked = null;

    const createLog = (status, action) => {
      transaction.set(logRef, {
        medicationId: data.medicationId,
        medicationName: medication?.name ?? data.medicationName,
        medicationSnapshot: medication ? medicationSnapshot(medication) : { name: data.medicationName },
        slot: data.slot ?? null,
        date: data.date, // 대상 복약 날짜 (확인한 날짜가 아님)
        status,
        takenAt: now, // 앱에 입력한 시각
        recordedBy: user.name,
        recordedById: user.memberId ?? null,
        history: [...(existing?.history ?? []), { at: now, ...by, action, requestId }],
        updatedAt: now,
      });
    };

    if (outcome === OUTCOME.DOSE_WITNESSED) {
      if (data.date !== todayKey()) {
        const error = new Error('지난 날짜의 복용은 직접 본 것으로 기록할 수 없어요.');
        error.code = 'past-date';
        throw error;
      }
      if (!validLog) createLog(STATUS.WITNESSED, 'witnessed');
      else if (normalizeStatus(validLog.status) !== STATUS.WITNESSED) {
        // 기록 문서는 1건 그대로, 종류만 직접 봄으로 바꾸고 직접 본 사실을 이력에 추가 (처음 입력·이전 이력 유지)
        const history = validLog.history ?? [
          { at: validLog.takenAt, by: validLog.recordedBy, byId: null, action: 'self-reported' },
        ];
        transaction.update(logRef, {
          status: STATUS.WITNESSED,
          history: [...history, { at: now, ...by, action: 'witnessed', requestId }],
          updatedAt: now,
        });
      }
      linked = logId;
    } else if (outcome === OUTCOME.DOSE_HEARD_TAKEN) {
      if (!validLog) createLog(STATUS.HEARD, 'heard');
      linked = logId;
    } else if (outcome !== OUTCOME.DOSE_HEARD_NOT && outcome !== OUTCOME.UNABLE) {
      throw new Error('알 수 없는 결과예요.');
    }

    transaction.update(ref, {
      results: [...(data.results ?? []), { at: now, ...by, outcome, note: note.trim(), logId: linked }],
      status: isDoneOutcome(outcome) ? 'done' : 'open',
      updatedAt: now,
    });
  });
}

/**
 * 답변과 기록이 다를 때 "검토 후 기록 유지": 요청 상태는 바꾸지 않고 검토했다는 사실만 남김
 * 기록의 실질적인 내용이 바뀌거나 답변이 새로 저장되면 다시 불일치로 보임 ([기록 읽음]은 해당 없음)
 * 검토할 때의 불일치 내용(답변·기록)을 함께 남겨, 해결된 뒤에도 이력으로 볼 수 있음
 */
export async function keepRecordAfterReview(requestId, user) {
  const ref = doc(familyCollection('careRequests'), requestId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('요청을 찾지 못했어요.');
    const data = snapshot.data();
    const logSnap = await transaction.get(doc(familyCollection('medicationLogs'), requestLogId(data)));
    if (!logSnap.exists()) throw new Error('복약 기록을 찾지 못했어요.');
    const log = logSnap.data();
    const answer = [...(data.results ?? [])].reverse().find((result) => isDoneOutcome(result.outcome)) ?? null;
    const now = Date.now();
    transaction.update(ref, {
      results: [
        ...(data.results ?? []),
        {
          at: now,
          by: user.name,
          byId: user.memberId ?? null,
          outcome: OUTCOME.CONFLICT_KEPT,
          note: '',
          // 검토할 때의 불일치 내용 (해결된 뒤에도 남음)
          logSignature: recordSignature(log),
          conflict: {
            answer: answer ? { outcome: answer.outcome, by: answer.by, at: answer.at } : null,
            record: { status: log.status, takenAt: log.takenAt ?? null, recordedBy: log.recordedBy ?? null },
          },
        },
      ],
      updatedAt: now,
    });
  });
}

/** 결과 정정: 지우지 않고 "다시 확인 필요"를 이어 붙임 → 다시 처리할 요청이 됨 */
export async function reopenCareRequest(requestId, user) {
  const ref = doc(familyCollection('careRequests'), requestId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists()) throw new Error('요청을 찾지 못했어요.');
    const data = snapshot.data();
    const now = Date.now();
    transaction.update(ref, {
      results: [
        ...(data.results ?? []),
        { at: now, by: user.name, byId: user.memberId ?? null, outcome: OUTCOME.REOPENED, note: '' },
      ],
      status: 'open',
      updatedAt: now,
    });
  });
}

// ---------------------------------------------
// 6. 복약 시간 알림 설정 (settings)
//    보호자 폰: settings/reminders 에 시각을 저장
//    어르신 폰: 그 설정을 받아 "자기 폰에" 매일 알림을 예약하고, 결과를 settings/reminderStatus 에 남김
//    (보호자 폰에서 저장했다고 어르신 폰에 바로 예약되는 것이 아니라, 어르신 앱이 설정을 받아야 예약됩니다)
// ---------------------------------------------

function settingsDoc(name) {
  return doc(familyCollection('settings'), name);
}

function subscribeDoc(ref, callback, label) {
  return onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snapshot) => callback(snapshot.exists() ? toItem(snapshot) : null, { offline: snapshot.metadata.fromCache }),
    (error) => console.error(`[Firestore] ${label} 구독 오류:`, error)
  );
}

export function subscribeReminderSettings(callback) {
  return subscribeDoc(settingsDoc('reminders'), callback, '알림 설정');
}

/** @param {{ enabled: boolean, times: { morning?: string|null, ... } }} data  times 값은 'HH:MM' 또는 null(끔) */
export async function saveReminderSettings(data, userName) {
  await setDoc(settingsDoc('reminders'), {
    enabled: data.enabled,
    times: data.times,
    updatedAt: Date.now(),
    updatedBy: userName,
  });
}

export function subscribeReminderStatus(callback) {
  return subscribeDoc(settingsDoc('reminderStatus'), callback, '알림 상태');
}

export async function reportReminderStatus(data) {
  await setDoc(settingsDoc('reminderStatus'), { ...data, reportedAt: Date.now() });
}

// ---------------------------------------------
// 7. 어르신 화면 설정 (글자 크기)
// ---------------------------------------------

export function subscribeDisplaySettings(callback) {
  return subscribeDoc(settingsDoc('display'), callback, '화면 설정');
}

export async function saveDisplaySettings({ elderTextScale }, userName) {
  await setDoc(settingsDoc('display'), { elderTextScale, updatedAt: Date.now(), updatedBy: userName });
}
