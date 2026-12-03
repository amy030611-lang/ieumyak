// src/components/RequestCard.js
//
// 살펴볼 요청 한 건 (보호자 "오늘"의 살펴볼 요청, 인수인계 상세에서 같이 씀)
//   종류 · 보낸 사람·시각(누르면 그 인수인계, 상세 화면 안에서는 생략) · 대상 · 요청 내용 · 처리 상태 · (내가 받은 요청이면) 처리 버튼
//
//   증상·상태 확인 : [증상 없음] [증상 계속됨] [확인하지 못함] 중 골라 결과 저장
//   복약 여부 확인 : 무엇으로 알았는지 골라 결과 저장
//                   [직접 복용을 봤어요] 요청 날짜가 오늘이고 기록이 없을 때만
//                   [드셨다고 말씀하셨어요] [안 드셨다고 말씀하셨어요] [확인하지 못했어요]
//   처리됨        : 접힌 상태가 기본 (처리됨 · 결과 보기 ▾). 펼치면 결과·처리자·시각과 [결과 정정] → 다시 확인 필요 (이력은 남음)
//   readOnly(인수인계 상세): 결과 입력 버튼 없이 원문·상태·결과만. 내가 처리할 요청이면 [요청 처리하기] → 오늘 탭의 이 카드
//     처리된 요청의 [결과 정정]은 여기서 (오늘 탭에는 처리된 요청이 없음)
// 이 카드의 버튼은 인수인계 읽음 상태를 바꾸지 않습니다.

import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Icon } from './ui';
import { colors } from '../theme';
import {
  KIND_LABEL,
  OUTCOME,
  OUTCOME_LABEL,
  REQUEST_KIND,
  canWitness,
  conflictFor,
  conflictHistory,
  doseLogFor,
  isRequestFor,
  requestState,
  requestTarget,
} from '../data/requests';
import { STATUS, recordInput, recordTimeText, statusInfo } from '../data/slots';
import {
  answerDoseRequest,
  keepRecordAfterReview,
  reopenCareRequest,
  resolveCareRequest,
  todayKey,
  updateDoseStatus,
} from '../data/store';

function formatDateTime(ms) {
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function formatTime(ms) {
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

const SYMPTOM_OUTCOMES = [OUTCOME.SYMPTOM_NONE, OUTCOME.SYMPTOM_ONGOING, OUTCOME.UNABLE];
const DOSE_OUTCOMES = [OUTCOME.DOSE_WITNESSED, OUTCOME.DOSE_HEARD_TAKEN, OUTCOME.DOSE_HEARD_NOT, OUTCOME.UNABLE];

export default function RequestCard({
  request,
  logs,
  medications,
  user,
  run,
  busy,
  handoff,
  onOpenHandoff,
  readOnly = false, // 인수인계 상세: 원문·상태·결과만. 처리는 오늘 탭에서
  onProcess, // [요청 처리하기] → 오늘 탭의 이 카드로
  focused = false, // 오늘 탭에서 이 카드를 찾아 들어왔을 때
}) {
  const state = requestState(request, logs);
  const mine = isRequestFor(request, user);
  const doseLog = doseLogFor(request, logs);
  const [choice, setChoice] = useState(null);
  const [note, setNote] = useState('');
  const done = state.status === 'done';

  const reset = (result) => {
    if (result?.ok) {
      setChoice(null);
      setNote('');
    }
  };
  const medication = medications.find((item) => item.id === request.medicationId);
  const saveDose = (outcome) => run(() => answerDoseRequest(request.id, outcome, medication, user, note)).then(reset);
  const save = (outcome) => {
    if (request.kind !== REQUEST_KIND.DOSE) {
      run(() => resolveCareRequest(request.id, { outcome, note }, user)).then(reset);
      return;
    }
    if (outcome === OUTCOME.DOSE_WITNESSED) {
      Alert.alert(
        '복용을 직접 보셨나요?',
        '드시는 것을 직접 본 경우에만 저장해 주세요. 말씀으로 들었다면 "드셨다고 말씀하셨어요"를 골라 주세요.',
        [
          { text: '취소', style: 'cancel' },
          { text: '직접 봤어요', onPress: () => saveDose(outcome) },
        ]
      );
      return;
    }
    saveDose(outcome);
  };
  // 고를 수 있는 결과: 지난 날짜면 "직접 복용을 봤어요"는 없음 (기록이 있으면 새로 만들지 않고 그 기록에 연결)
  const doseOptions = DOSE_OUTCOMES.filter((outcome) => outcome !== OUTCOME.DOSE_WITNESSED || canWitness(request, todayKey()));
  // 답변과 기록이 다를 때: 요청은 완료(답변 확인) 그대로, 불일치는 기록을 정정하거나 검토 후 유지할 때까지 남김
  const conflict = conflictFor(request, logs);
  const involved = mine || request.fromMemberId === user.memberId;
  const withdrawn = state.status === 'withdrawn';
  const correctLog = () =>
    Alert.alert('잘못된 기록으로 정정할까요?', '기록은 지워지지 않고 정정 이력이 남아요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '정정',
        style: 'destructive',
        onPress: () => run(() => updateDoseStatus(conflict.log.id, STATUS.CANCELLED, user, request.id)),
      },
    ]);
  const keepLog = () => run(() => keepRecordAfterReview(request.id, user));
  const reviews = conflictHistory(request);
  // 처리된(또는 취소된) 요청은 접어 두고, 누르면 결과·처리자·시각과 [결과 정정]. 불일치가 남았거나 찾아 들어온 카드는 펼침
  const [expanded, setExpanded] = useState(false);
  const collapsible = (done || withdrawn) && !conflict && !focused;
  const collapsed = collapsible && !expanded;
  const cancelledSource = handoff && (handoff.cancelled || handoff.deleted);

  const reopen = () =>
    Alert.alert('결과를 정정할까요?', '저장된 결과는 지워지지 않고, 다시 확인할 요청으로 돌아가요.', [
      { text: '취소', style: 'cancel' },
      { text: '정정', style: 'destructive', onPress: () => run(() => reopenCareRequest(request.id, user)) },
    ]);

  return (
    <View
      style={[
        styles.card,
        done || withdrawn ? styles.cardDone : styles.cardOpen,
        conflict && styles.cardConflict,
        focused && styles.cardFocused,
      ]}
    >
      <View style={styles.head}>
        <Text style={[styles.kind, done && styles.kindDone]}>{KIND_LABEL[request.kind] ?? '살펴볼 요청'}</Text>
        {onOpenHandoff ? (
          <Pressable
            onPress={() => onOpenHandoff(request.handoffId)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`${request.fromName}님 인수인계 열기`}
          >
            <Text style={styles.meta}>
              {request.fromName} · {formatDateTime(request.createdAt)}
              {cancelledSource ? ' · 취소됨' : ''} ›
            </Text>
          </Pressable>
        ) : null}
      </View>
      {requestTarget(request) ? <Text style={styles.target}>{requestTarget(request)}</Text> : null}
      {collapsed ? (
        <Pressable
          onPress={() => setExpanded(true)}
          hitSlop={6}
          style={styles.collapsedRow}
          accessibilityRole="button"
          accessibilityState={{ expanded: false }}
        >
          <Icon name="checkmark-circle" size={15} color={withdrawn ? colors.sub : colors.action} />
          <Text style={styles.collapsedText}>{withdrawn ? '취소됨' : '처리됨'} · 결과 보기</Text>
          <Icon name="chevron-down" size={15} color={colors.sub} />
        </Pressable>
      ) : (
        <>
          <Text style={styles.detail}>{request.detail}</Text>

          {/* 처리 상태 */}
          {done ? (
            <View style={styles.statusRow}>
              <Icon name="checkmark-circle" size={16} color={colors.action} />
              <Text style={styles.doneText}>
                {OUTCOME_LABEL[state.last.outcome]} · {state.last.by} · {formatDateTime(state.last.at)}
                {state.last.note ? `\n${state.last.note}` : ''}
              </Text>
            </View>
          ) : state.status === 'review' ? (
            <Text style={styles.reviewText}>다시 확인 필요 · 연결된 복약 기록이 정정됐어요</Text>
          ) : withdrawn ? (
            <Text style={styles.attempt}>
              {OUTCOME_LABEL[state.last.outcome]} · {formatDateTime(state.last.at)}
            </Text>
          ) : null}
          {!done
            ? // 확인하지 못함은 마지막 한 번만 (여러 번이면 횟수). 이력은 그대로 저장됨
              state.attempts.slice(-1).map((attempt) => (
                <Text key={attempt.at} style={styles.attempt}>
                  {OUTCOME_LABEL[attempt.outcome]}
                  {state.attempts.length > 1 ? ` ${state.attempts.length}회` : ''} · {attempt.by} · {formatDateTime(attempt.at)}
                  {attempt.note ? ` · ${attempt.note}` : ''}
                </Text>
              ))
            : null}

          {/* 인수인계 상세: 내가 처리할 요청이면 오늘 탭의 이 카드로 */}
          {readOnly && onProcess && ((mine && !done && !withdrawn) || (conflict && involved)) ? (
            <Button title="요청 처리하기" size="sm" onPress={() => onProcess(request.id)} style={styles.left} />
          ) : null}

          {/* 처리 버튼: 나에게 온 요청만, 오늘 탭에서만 */}
          {!readOnly && mine && !done && !withdrawn ? (
            <View style={styles.actions}>
              {request.kind === REQUEST_KIND.DOSE && doseLog ? (
                <Text style={styles.logLine}>
                  기록 있음 · {recordTimeText(doseLog, formatTime)} {statusInfo(doseLog.status).short} · {recordInput(doseLog).by}
                </Text>
              ) : null}
              <View style={styles.chips}>
                {(request.kind === REQUEST_KIND.DOSE ? doseOptions : SYMPTOM_OUTCOMES).map((outcome) => (
                  <Pressable
                    key={outcome}
                    onPress={() => setChoice(choice === outcome ? null : outcome)}
                    style={[styles.chip, choice === outcome && styles.chipOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: choice === outcome }}
                  >
                    <Text style={[styles.chipText, choice === outcome && styles.chipTextOn]}>{OUTCOME_LABEL[outcome]}</Text>
                  </Pressable>
                ))}
              </View>
              {choice ? (
                <>
                  <TextInput
                    style={styles.note}
                    value={note}
                    onChangeText={setNote}
                    placeholder="메모 (선택)"
                    placeholderTextColor={colors.sub}
                  />
                  <Button title="결과 저장" size="sm" onPress={() => save(choice)} disabled={busy} style={styles.left} />
                </>
              ) : null}
            </View>
          ) : null}

          {/* 불일치 검토 이력: 해결된 뒤에도 최초 불일치 내용과 검토한 사람·시각을 남김 */}
          {reviews.map((review) => (
            <Text key={review.at} style={styles.attempt}>
              답변과 기록이 달랐음
              {review.conflict?.record
                ? ` (기록: ${statusInfo(review.conflict.record.status).short} · ${review.conflict.record.recordedBy ?? ''})`
                : ''}{' '}
              · 검토 후 기록 유지 · {review.by} · {formatDateTime(review.at)}
            </Text>
          ))}

          {conflict ? (
            <View style={styles.conflictBox}>
              <Text style={styles.reviewText}>
                답변과 기록이 달라요 · 기록: {recordTimeText(conflict.log, formatTime)} {statusInfo(conflict.log.status).short} ·{' '}
                {recordInput(conflict.log).by}
              </Text>
              {involved && !readOnly ? (
                <View style={styles.buttons}>
                  <Button title="잘못된 기록으로 정정" variant="danger" size="sm" onPress={correctLog} disabled={busy} />
                  <Button title="검토 후 기록 유지" variant="secondary" size="sm" onPress={keepLog} disabled={busy} />
                </View>
              ) : null}
            </View>
          ) : null}

          {done && (mine || request.fromMemberId === user.memberId) ? (
            <Button title="결과 정정" variant="text" size="sm" onPress={reopen} disabled={busy} style={styles.left} />
          ) : null}
          {collapsible ? (
            <Pressable onPress={() => setExpanded(false)} hitSlop={6} style={styles.collapsedRow} accessibilityRole="button">
              <Text style={styles.collapsedText}>접기</Text>
              <Icon name="chevron-up" size={15} color={colors.sub} />
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, padding: 14, gap: 4, borderWidth: 1 },
  cardOpen: { backgroundColor: colors.warningSoft, borderColor: '#EBCB97' },
  cardDone: { backgroundColor: colors.surface, borderColor: colors.line },
  cardConflict: { borderColor: colors.warning, borderWidth: 1.5 },
  cardFocused: { borderColor: colors.action, borderWidth: 2 },
  collapsedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, alignSelf: 'flex-start' },
  collapsedText: { fontSize: 13, color: colors.sub, fontWeight: '600' },
  conflictBox: { gap: 8, marginTop: 4 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  kind: { fontSize: 13, fontWeight: '700', color: colors.warningInk },
  kindDone: { color: colors.sub },
  meta: { fontSize: 12, color: colors.sub },
  target: { fontSize: 14, fontWeight: '700', color: colors.ink },
  detail: { fontSize: 15, color: colors.ink, lineHeight: 22 },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4 },
  doneText: { flex: 1, fontSize: 13, color: colors.actionDark, lineHeight: 19 },
  reviewText: { fontSize: 13, fontWeight: '700', color: colors.warningInk, marginTop: 4 },
  attempt: { fontSize: 13, color: colors.sub },
  actions: { gap: 8, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.action, borderColor: colors.action },
  chipText: { fontSize: 14, color: colors.ink },
  chipTextOn: { color: '#FFFFFF', fontWeight: '700' },
  note: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  logLine: { fontSize: 13, color: colors.ink },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  left: { alignSelf: 'flex-start' },
});
