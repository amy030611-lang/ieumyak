// src/screens/guardian/HandoffDetailScreen.js
//
// 인수인계 상세 (이음 바통, 확인할 인수인계, 인수인계 기록에서 누르면 모두 이 화면)
//   ① 보낸 사람 → 받는 사람·시각 ② 식사·컨디션 한 줄 + 돌봄 메모·전달사항 ③ 살펴볼 요청 ④ 읽음
//   예전 기록의 '특이사항'과 '다음 보호자에게'는 줄을 바꿔 함께 보여 줌 (데이터는 그대로)
//   보낼 때 복약 현황 숫자는 저장만 하고 여기서는 다시 보여 주지 않음 (지난 복약은 기록 탭)
//
// [내용 확인했어요]는 "읽음"만 저장합니다. 요청 완료나 복약 기록은 바꾸지 않습니다.
// 요청은 원문·상태·결과만 보여 주고 처리는 오늘 탭에서
//   아직 안 읽었고 내가 처리할 요청이 있으면 하단 버튼 하나 [내용 확인하고 요청 처리하기] → 읽음 저장 후 오늘 탭의 그 요청 카드(들)
//   이미 읽었으면 카드마다 [요청 처리하기] → 오늘 탭의 그 카드. 읽음과 요청 완료는 별개 상태
// 보낸 사람이 내용을 실제로 바꾸면 새 버전이 되어, 이미 읽은 사람도 다시 '읽지 않은 인수인계'로 잡힙니다.
// 보낸 사람만 [수정] [인수인계 취소]: 수정은 전달사항·식사·컨디션·특이사항만 (고치기 전 내용은 남고 "수정됨" 표시),
// 취소는 처리 전 살펴볼 요청만 취소하고, 처리된 결과와 복약 기록은 그대로. 취소한 인수인계도 이 화면에서 계속 볼 수 있습니다.
// 예전 방식 기록(받는 사람 목록 없음)은 실제로 저장된 확인자·시각만 보여 주고, 사람별 상태를 만들지 않습니다.

import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { Banner, Block, Button, Divider, Icon, Screen, Section } from '../../components/ui';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import ObservationLines from '../../components/ObservationLines';
import RequestCard from '../../components/RequestCard';
import ChipGroup from '../../components/ChipGroup';
import { colors } from '../../theme';
import {
  acknowledgeHandoff,
  cancelHandoff,
  editHandoff,
  subscribeCareRequests,
  subscribeHandoffs,
  subscribeMedicationLogs,
  subscribeMedications,
} from '../../data/store';
import {
  CONDITION_OPTIONS,
  MEAL_OPTIONS,
  ackState,
  isCancelled,
  mealConditionText,
  myAckStatus,
  noteOf,
} from '../../data/handoff';

function formatDateTime(ms) {
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

import { openTodayRequests } from './todayFocus';
import { isOpenRequest, isRequestFor } from '../../data/requests';

export default function HandoffDetailScreen({ user, params, goBack, goHome }) {
  const [handoffs, setHandoffs] = useState(null);
  const [careRequests, setCareRequests] = useState([]);
  const [logs, setLogs] = useState([]);
  const [medications, setMedications] = useState([]);
  const [offline, setOffline] = useState(false);
  const [draft, setDraft] = useState(null); // 수정 중인 내용 (보낸 사람만)
  const save = useSaveStatus();

  useEffect(
    () =>
      subscribeHandoffs((items, meta) => {
        setHandoffs(items);
        setOffline(meta.offline);
      }),
    []
  );
  useEffect(() => subscribeCareRequests((items) => setCareRequests(items)), []);
  useEffect(() => subscribeMedicationLogs((items) => setLogs(items)), []);
  useEffect(() => subscribeMedications((items) => setMedications(items)), []);

  const handoff = handoffs?.find((item) => item.id === params?.handoffId) ?? null;
  if (!handoff) {
    return (
      <Screen title="인수인계" onBack={goBack}>
        {handoffs === null ? (
          <ActivityIndicator size="large" color={colors.action} />
        ) : (
          <Text style={styles.sub}>찾지 못했어요.</Text>
        )}
      </Screen>
    );
  }

  const cancelled = isCancelled(handoff);
  const isSender = handoff.fromMemberId === user.memberId && !cancelled;
  const startEdit = () =>
    setDraft({
      note: noteOf(handoff), // 예전 두 칸(특이사항·다음 보호자에게)도 하나로 합쳐 고침
      meal: handoff.meal ?? null,
      condition: handoff.condition ?? null,
    });
  const saveEdit = () => {
    if (!draft.note.trim() && !draft.meal && !draft.condition) {
      Alert.alert('내용을 입력해 주세요');
      return;
    }
    save
      .run(() =>
        editHandoff(handoff.id, { meal: draft.meal, condition: draft.condition, message: draft.note.trim(), careNote: '' }, user)
      )
      .then((result) => result.ok && setDraft(null));
  };
  const remove = () =>
    Alert.alert(
      '인수인계를 취소할까요?',
      '처리되지 않은 살펴볼 요청만 취소되고, 이미 처리된 결과와 복약 기록은 그대로 남아요. 취소한 인수인계는 인수인계 기록에서 볼 수 있어요.',
      [
        { text: '닫기', style: 'cancel' },
        {
          text: '인수인계 취소',
          style: 'destructive',
          onPress: () => save.run(() => cancelHandoff(handoff.id, user)),
        },
      ]
    );

  const state = ackState(handoff);
  const mine = myAckStatus(handoff, user);
  // 내가 처리할 처리 전 요청
  const myOpenIds = careRequests
    .filter((request) => request.handoffId === handoff.id && isRequestFor(request, user) && isOpenRequest(request, logs))
    .map((request) => request.id);
  const goProcess = (ids) => {
    openTodayRequests(ids);
    (goHome ?? goBack)();
  };
  // 읽음을 저장한 뒤 오늘 탭의 그 요청 카드로. 읽음과 요청 완료는 따로: 요청은 오늘 탭에서 결과를 저장해야 완료
  // 오프라인이면 읽음은 저장 대기로 두고 바로 이동 (실패가 바로 나면 이 화면에 남아 다시 시도)
  const ackAndProcess = async () => {
    const result = await Promise.race([
      save.run(() => acknowledgeHandoff(handoff.id, user, handoff), { canQueue: true }),
      new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 1500)),
    ]);
    if (result.ok) goProcess(myOpenIds);
  };
  // 처리 전 요청을 먼저
  const requests = careRequests
    .filter((request) => request.handoffId === handoff.id)
    .sort((a, b) => Number(isOpenRequest(b, logs)) - Number(isOpenRequest(a, logs)));
  // 요청 문서가 있는 항목은 요청 카드로, 예전 기록(요청 문서 없음)은 저장된 글자 그대로
  const legacyHandoff =
    requests.length > 0
      ? { ...handoff, medObservations: (handoff.medObservations ?? []).filter((item) => item.result !== 'check') }
      : handoff;
  const care = mealConditionText(handoff);
  const hasObservations = (legacyHandoff.medObservations ?? []).length > 0;

  return (
    <Screen title="인수인계" onBack={goBack}>
      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 정보가 최신이 아닐 수 있어요." /> : null}

      <View style={styles.head}>
        <Text style={styles.route}>
          {handoff.fromName} → {handoff.toName ?? '모든 보호자'}
        </Text>
        <Text style={styles.sub}>
          {formatDateTime(handoff.createdAt)}
          {handoff.editedAt ? ` · 수정됨 ${formatDateTime(handoff.editedAt)}` : ''}
        </Text>
        {cancelled ? (
          <Text style={styles.cancelled}>
            취소됨{(handoff.cancelledBy ?? handoff.deletedBy) ? ` · ${handoff.cancelledBy ?? handoff.deletedBy}` : ''}
            {(handoff.cancelledAt ?? handoff.deletedAt) ? ` · ${formatDateTime(handoff.cancelledAt ?? handoff.deletedAt)}` : ''}
          </Text>
        ) : null}
      </View>
      {draft ? (
        <View style={styles.editBox}>
          <Text style={styles.label}>식사</Text>
          <ChipGroup options={MEAL_OPTIONS} value={draft.meal} onChange={(meal) => setDraft({ ...draft, meal })} />
          <Text style={styles.label}>컨디션</Text>
          <ChipGroup
            options={CONDITION_OPTIONS}
            value={draft.condition}
            onChange={(condition) => setDraft({ ...draft, condition })}
          />
          <Text style={styles.label}>돌봄 메모·전달사항</Text>
          <TextInput
            style={styles.input}
            value={draft.note}
            onChangeText={(note) => setDraft({ ...draft, note })}
            multiline
            accessibilityLabel="돌봄 메모·전달사항"
          />
          <View style={styles.editButtons}>
            <Button title="수정 저장" size="md" onPress={saveEdit} disabled={save.busy} />
            <Button title="취소" variant="text" size="md" onPress={() => setDraft(null)} />
          </View>
        </View>
      ) : (
        <>
          {/* ② 식사·컨디션 한 줄 → 돌봄 메모·전달사항 (오늘 카드와 같은 배치) */}
          {care ? <Text style={styles.careLine}>{care}</Text> : null}
          {noteOf(handoff) ? <Text style={styles.message}>{noteOf(handoff)}</Text> : null}
          {hasObservations ? <ObservationLines handoff={legacyHandoff} /> : null}
        </>
      )}

      {requests.length > 0 ? (
        <Section label={`살펴볼 요청 ${requests.length}`}>
          {requests.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              logs={logs}
              medications={medications}
              user={user}
              run={(task) => save.run(task)}
              busy={save.busy}
              readOnly
              // 아직 읽지 않았으면 아래 [내용 확인하고 요청 처리하기] 하나로 (카드마다 버튼을 두지 않음)
              onProcess={mine === 'needed' ? undefined : (requestId) => goProcess([requestId])}
            />
          ))}
        </Section>
      ) : null}

      <Section label="읽음">
        <Block>
          {state.legacy ? (
            <View style={styles.personRow}>
              <Icon
                name={state.acker ? 'checkmark-circle' : 'ellipse-outline'}
                size={16}
                color={state.acker ? colors.action : colors.rule}
              />
              <Text style={styles.personText}>
                {state.acker
                  ? ['읽음', state.acker.name, state.acker.at && formatDateTime(state.acker.at)].filter(Boolean).join(' · ')
                  : '읽기 전'}
              </Text>
            </View>
          ) : state.total === 0 ? (
            <Text style={[styles.personText, styles.personPad]}>받는 사람 없음</Text>
          ) : (
            state.people.map((person, index) => (
              <View key={person.memberId}>
                {index > 0 ? <Divider inset={16} /> : null}
                <View style={styles.personRow}>
                  <Icon
                    name={person.ack ? 'checkmark-circle' : 'ellipse-outline'}
                    size={16}
                    color={person.ack ? colors.action : colors.rule}
                  />
                  <Text style={styles.personText}>
                    {person.name}
                    {person.memberId === user.memberId ? ' (나)' : ''} ·{' '}
                    {person.ack
                      ? `${formatDateTime(person.ack.at)} 읽음${
                          !person.current || (handoff.editedAt && !handoff.version && person.ack.at < handoff.editedAt)
                            ? ' (수정 전)'
                            : ''
                        }`
                      : '읽기 전'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Block>
      </Section>

      <SaveStatus state={save.state} onRetry={save.retry} />
      {isSender && !draft ? (
        <View style={styles.editButtons}>
          <Button title="수정" icon="create-outline" variant="secondary" size="md" onPress={startEdit} disabled={save.busy} />
          <Button title="인수인계 취소" variant="danger" size="md" onPress={remove} disabled={save.busy} />
        </View>
      ) : null}
      {mine === 'needed' && myOpenIds.length > 0 ? (
        <Button title="내용 확인하고 요청 처리하기" onPress={ackAndProcess} disabled={save.busy} />
      ) : mine === 'needed' ? (
        <Button
          title="내용 확인했어요"
          onPress={() => save.run(() => acknowledgeHandoff(handoff.id, user, handoff), { canQueue: true })}
          disabled={save.busy}
        />
      ) : mine === 'saving' ? (
        <Text style={styles.saving}>확인을 저장하는 중이에요</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  editBox: { gap: 8 },
  cancelled: { fontSize: 14, fontWeight: '700', color: colors.danger, marginTop: 2 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
    minHeight: 48,
  },
  editButtons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  head: { gap: 2 },
  route: { fontSize: 15, fontWeight: '700', color: colors.warningInk },
  sub: { fontSize: 13, color: colors.sub },
  message: { fontSize: 18, fontWeight: '600', color: colors.ink, lineHeight: 26 },
  care: { fontSize: 15, color: colors.ink, lineHeight: 22 },
  careLine: { fontSize: 15, fontWeight: '600', color: colors.ink },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  personPad: { paddingHorizontal: 16, paddingVertical: 12 },
  personText: { flex: 1, fontSize: 14, color: colors.ink },
  saving: { fontSize: 14, color: colors.warningInk, fontWeight: '600' },
});
