// src/screens/guardian/GuardianTodayScreen.js
//
// 보호자 "오늘" 탭: 먼저 한눈에 보고, 시간대를 눌러 들어가기
//  1) 제목: "박영호 님의 오늘" (명조) · 날짜 · 가족 코드(공유)
//  2) 요약 카드 (숫자마다 뜻을 하나로, 서로 영향 주지 않음)
//       오늘의 복약 기록  M/N건 기록 : 약 1개 × 날짜·시간대 1회 기준으로 기록된 건수
//       읽지 않은 인수인계 N건       : 내가 아직 읽지 않은 인수인계 (기간 제한 없음)
//       처리할 요청 N건              : 나에게 온 살펴볼 요청 중 결과가 저장되지 않은 것
//     인수인계를 읽어도 처리할 요청은 줄지 않고, 복약 기록이 생겨도 증상·상태 요청은 완료되지 않음
//  2-1) 살펴볼 요청 (접기/펼치기): 처리 전 요청과 정정·검토가 남은 불일치만. 처리된 요청은 인수인계 상세에서
//  3) 가장 오래 기다린 인수인계 1건: 보낸 사람 → 받는 사람·시각 / 식사·컨디션 한 줄 / 돌봄 메모·전달사항(가장 크게)
//     카드를 누르면 상세, 오른쪽 아래 작은 [읽었어요]는 읽음만 저장 (요청은 아래 '살펴볼 요청'에서)
//  4) 시간대 네 칸 (모두 같은 중립 칸, 고른 칸만 녹색 테두리, 지금은 "지금" 글자)
//       칸을 누르면 아래에 그 시간대 약이 펼쳐지고, 다시 누르면 닫힘
//         약마다 기록 상태 · 버튼 하나:
//           나에게 온 처리 전 복약 여부 확인 요청이 있으면 [요청 답하기] → 그 요청 카드로 이동해 펼침 (2건 이상이면 모두 표시, 각각 처리)
//           요청이 없고 기록이 없으면 [직접 봤어요] · 자기보고면 [기록 읽음]
//         요청·불일치 띠를 누르면 그 요청 카드로 이동
//         약 줄을 누르면 참고(살펴볼 증상, 회색)와 이력·정정이 펼쳐짐
//         줄을 누르면 이력과 정정까지 펼쳐짐

import { useEffect, useRef, useState } from 'react';
import { consumeTodayFocus } from './todayFocus';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import EmptyState from '../../components/EmptyState';
import { Banner, Block, Button, Divider, Icon, MedName, Screen, Section, SerifText, StatusMark } from '../../components/ui';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import { colors } from '../../theme';
import {
  acknowledgeHandoff,
  filterTodayLogs,
  recordDose,
  subscribeCareRequests,
  subscribeHandoffs,
  subscribeMedicationLogs,
  subscribeMedications,
  subscribeMembers,
  updateDoseStatus,
  markRecordRead,
} from '../../data/store';
import {
  ACTION_LABELS,
  SLOTS,
  STATUS,
  buildSlotSummary,
  buildTodayStatus,
  markKind,
  normalizeStatus,
  recordInput,
  recordLabel,
  recordReads,
  recordTimeText,
  slotLabel,
} from '../../data/slots';
import { isPendingFor, mealConditionText, myAckStatus, noteOf } from '../../data/handoff';
import { dateKeyOf } from '../../data/period';
import {
  OUTCOME,
  REQUEST_KIND,
  conflictFor,
  doseAnswerFor,
  isOpenRequest,
  isRequestFor,
  openRequestsFor,
} from '../../data/requests';
import RequestCard from '../../components/RequestCard';

function formatTime(ms) {
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(ms) {
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function todayText() {
  return new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
}

export default function GuardianTodayScreen({ user, navigate, goTab, onLogout }) {
  const [medications, setMedications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [handoffs, setHandoffs] = useState([]);
  const [members, setMembers] = useState([]);
  const [offline, setOffline] = useState(false);
  const [expanded, setExpanded] = useState(null); // "약id:시간대"
  const [openSlot, setOpenSlot] = useState(null); // 펼친 시간대 (처음에는 닫힘)
  const save = useSaveStatus();

  useEffect(
    () =>
      subscribeMedications((items, meta) => {
        setMedications(items);
        setOffline(meta.offline);
      }),
    []
  );
  useEffect(() => subscribeMedicationLogs((items) => setLogs(items)), []);
  useEffect(() => subscribeHandoffs((items) => setHandoffs(items)), []);
  const [careRequests, setCareRequests] = useState([]);
  useEffect(() => subscribeCareRequests((items) => setCareRequests(items)), []);
  const [showRequests, setShowRequests] = useState(false); // 살펴볼 요청 (접기/펼치기)
  // 특정 요청으로 이동: 섹션을 펼치고 그 카드(들)에 테두리, 첫 카드 위치로 스크롤
  const scrollRef = useRef(null);
  const sectionY = useRef(0);
  const scrollTarget = useRef(null); // 'section' | 요청 id
  const [focusIds, setFocusIds] = useState(() => consumeTodayFocus() ?? []);
  useEffect(() => {
    if (focusIds.length > 0) {
      setShowRequests(true);
      scrollTarget.current = focusIds[0];
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const scrollTo = (y) => scrollRef.current?.scrollTo?.({ y: Math.max(0, y - 12), animated: true });
  const focusRequests = (ids) => {
    setFocusIds(ids);
    setShowRequests(true);
    scrollTarget.current = ids[0];
  };
  const focusSection = () => {
    setFocusIds([]);
    setShowRequests(true);
    scrollTo(sectionY.current);
  };
  useEffect(() => subscribeMembers((items) => setMembers(items)), []);

  const status = buildTodayStatus(medications, filterTodayLogs(logs));
  const slots = buildSlotSummary(status);
  const pending = handoffs.filter((handoff) => isPendingFor(handoff, user));
  const elder = members.find((member) => member.role === 'elder');
  const recorded = status.counts.total - status.counts.missing;

  // 오래 기다린 것부터 (구독은 최신순)
  const waiting = [...pending].reverse();
  // 처리할 요청: 나에게 온 요청 중 결과가 저장되지 않은 것 (인수인계 읽음과 무관)
  const requests = openRequestsFor(careRequests, logs, user);
  // 처리된 요청은 오늘 탭에 두지 않음 (원문·결과·처리자·시각·[결과 정정]은 인수인계 상세에서)
  // 답변과 기록이 다른 요청: 기록을 정정하거나 검토 후 유지할 때까지 날짜와 관계없이 계속 보임 (처리할 요청 수에는 넣지 않음)
  const conflicts = careRequests.filter(
    (request) => (isRequestFor(request, user) || request.fromMemberId === user.memberId) && conflictFor(request, logs)
  );
  // 오늘 탭: 처리할 요청 + 아직 정정·검토가 남은 불일치만
  const shownRequests = [...requests, ...conflicts].filter(
    (request, index, list) => list.findIndex((item) => item.id === request.id) === index
  );
  // 시간대 약 목록에는 "오늘 그 시간대 그 약"의 복약 여부 확인 요청만 연결 (증상·상태 요청은 살펴볼 요청에서)
  const todayKeyNow = dateKeyOf(new Date());
  const doseRequestsFor = (medicationId, slotKey) =>
    requests.filter(
      (request) =>
        request.kind === REQUEST_KIND.DOSE &&
        request.medicationId === medicationId &&
        request.slot === slotKey &&
        request.date === todayKeyNow
    );
  const slotByKey = Object.fromEntries(slots.map((slot) => [slot.slotKey, slot]));
  const current = openSlot ? slotByKey[openSlot] : null;

  const toggleSlot = (slotKey) => {
    setExpanded(null);
    setOpenSlot((value) => (value === slotKey ? null : slotKey));
  };

  const shareCode = async () => {
    try {
      await Share.share({
        message: `[복약 도우미] 우리 가족 코드: ${user.familyCode}\n앱 첫 화면에서 이 코드로 참여해 주세요.`,
      });
    } catch (error) {
      Alert.alert('공유하지 못했어요', String(error?.message ?? error));
    }
  };

  const confirmWitness = (medication, slotKey) => {
    Alert.alert(
      '복용을 직접 보셨나요?',
      `${slotLabel(slotKey)} ${medication.name}을(를) 드시는 것을 직접 본 경우에만 기록해 주세요.`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '직접 봤어요',
          onPress: () => save.run(() => recordDose({ medication, slot: slotKey, status: STATUS.WITNESSED }, user)),
        },
      ]
    );
  };

  // [기록 읽음]: 읽음 표시만 남기고 기록 종류·집계는 그대로
  const review = (log) => save.run(() => markRecordRead(log.id, user));

  const cancel = (log) =>
    Alert.alert('잘못된 기록으로 정정할까요?', '기록은 지워지지 않고 정정 이력이 남아요.', [
      { text: '취소', style: 'cancel' },
      { text: '정정', style: 'destructive', onPress: () => save.run(() => updateDoseStatus(log.id, STATUS.CANCELLED, user)) },
    ]);

  // 두 줄: [복용량 · 기록 유형] / [입력 시각 · 기록한 사람] (긴 줄이 낱말 중간에서 끊기지 않게)
  const subLines = (row) => {
    if (!row.log) {
      // "안 드셨다고 들음"은 "기록 없음"과 구분해 보여 줌 (복약 기록은 만들지 않음)
      const answer = doseAnswerFor(careRequests, logs, row.medication.id, todayKeyNow, row.slotKey);
      if (answer?.outcome === OUTCOME.DOSE_HEARD_NOT)
        return ['기록 없음 · 미복용이라고 답함', `답변 ${formatTime(answer.at)} · ${answer.by}`];
      return [row.phase === 'future' ? '예정' : '기록 없음', null];
    }
    if (row.kind === 'pending') return [recordLabel(row.log), `${formatTime(row.log.takenAt)} · 동기화 대기 중`];
    return [recordLabel(row.log), `${recordTimeText(row.log, formatTime)} · ${recordInput(row.log).by ?? ''}`];
  };

  // 기록 상태와 시간 상태(지금·예정)는 따로 표시
  const tileWord = (slot) => (slot.allDone ? '모두 기록' : slot.done > 0 ? '일부 기록' : '기록 전');
  const timeWord = (slot) => (slot.phase === 'now' ? '지금' : slot.phase === 'future' ? '예정' : '');

  const first = waiting[0];

  return (
    <Screen scrollRef={scrollRef}>
      {/* 1. 머리말 */}
      <View style={styles.topRow}>
        <Text style={styles.who}>보호자 · {user.name}</Text>
        <Pressable onPress={shareCode} hitSlop={8} style={styles.code} accessibilityLabel="가족 코드 공유">
          <Text style={styles.codeText} numberOfLines={1}>
            가족 {user.familyCode}
          </Text>
          <Icon name="share-outline" size={16} color={colors.action} />
        </Pressable>
      </View>
      <View style={styles.titleBlock}>
        <SerifText style={styles.title}>{elder ? `${elder.name} 님의 오늘` : '어르신의 오늘'}</SerifText>
        <Text style={styles.subtitle}>{todayText()}</Text>
      </View>

      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 정보가 최신이 아닐 수 있어요." /> : null}

      {/* 2. 요약 */}
      <View style={styles.summary}>
        <View style={styles.summaryTop}>
          <Text style={styles.summaryLabel}>오늘의 복약 기록</Text>
          <Text style={styles.summaryValue}>
            <Text style={styles.summaryBig}>
              {recorded}/{status.counts.total}
            </Text>
            건 기록
          </Text>
          <View style={styles.track}>
            <View
              style={[styles.trackFill, { width: `${status.counts.total > 0 ? (recorded / status.counts.total) * 100 : 0}%` }]}
            />
          </View>
        </View>
        <View style={styles.stats}>
          <Pressable
            style={({ pressed }) => [styles.stat, pressed && styles.pressed]}
            onPress={focusSection}
            accessibilityRole="button"
            accessibilityLabel={`처리할 요청 ${requests.length}건`}
          >
            <Text style={styles.statLabel}>처리할 요청</Text>
            <View style={styles.statRow}>
              {requests.length > 0 ? <View style={styles.amberDot} /> : null}
              <Text style={[styles.statValue, requests.length > 0 && styles.statWarn]}>{requests.length}건</Text>
            </View>
          </Pressable>
          <View style={styles.statDivider} />
          <Pressable
            style={({ pressed }) => [styles.stat, pressed && styles.pressed]}
            onPress={() => goTab?.('handoff')}
            accessibilityRole="button"
            accessibilityLabel={`읽지 않은 인수인계 ${pending.length}건`}
          >
            <Text style={styles.statLabel}>읽지 않은 인수인계</Text>
            <Text style={styles.statValue}>{pending.length}건</Text>
          </Pressable>
        </View>
      </View>

      {/* 3. 가장 오래 기다린 인수인계 */}
      {first ? (
        <Block tone="warning" style={styles.note}>
          {/* 카드 본문을 누르면 인수인계 상세 */}
          <Pressable
            onPress={() => navigate('HandoffDetail', { handoffId: first.id })}
            style={({ pressed }) => [styles.noteBody, pressed && styles.notePressed]}
            accessibilityRole="button"
            accessibilityLabel={`${first.fromName}님 인수인계 열기`}
          >
            <View style={styles.noteHead}>
              <Text style={styles.noteMeta} numberOfLines={1}>
                {first.fromName} → {first.toName ?? '모든 보호자'}
              </Text>
              <Text style={styles.noteTime}>{formatDateTime(first.createdAt)}</Text>
            </View>
            {mealConditionText(first) ? <Text style={styles.noteCare}>{mealConditionText(first)}</Text> : null}
            {noteOf(first) ? (
              <Text style={styles.noteMessage} numberOfLines={4}>
                {noteOf(first)}
              </Text>
            ) : null}
          </Pressable>
          {/* [읽었어요]: 읽음만 저장 (상세로 가지 않음, 요청은 아래 '살펴볼 요청'에 그대로) */}
          <View style={styles.noteActions}>
            {myAckStatus(first, user) === 'saving' ? (
              <Text style={styles.saving}>저장하는 중이에요</Text>
            ) : (
              <Pressable
                onPress={() => save.run(() => acknowledgeHandoff(first.id, user, first), { canQueue: true })}
                disabled={save.busy}
                hitSlop={8}
                style={({ pressed }) => [styles.readButton, pressed && styles.notePressed]}
                accessibilityRole="button"
              >
                <Icon name="checkmark" size={14} color={colors.ink} />
                <Text style={styles.readText}>읽었어요</Text>
              </Pressable>
            )}
          </View>
        </Block>
      ) : (
        <View style={styles.noNote}>
          <Text style={styles.noNoteText}>새 인수인계가 없어요</Text>
          <Button title="인수인계 쓰기" variant="text" size="sm" onPress={() => navigate('HandoffWrite')} />
        </View>
      )}

      <SaveStatus state={save.state} onRetry={save.retry} />

      {/* 3-1. 살펴볼 요청 (접기/펼치기) */}
      {shownRequests.length > 0 ? (
        <View
          style={styles.requestsWrap}
          onLayout={(event) => {
            sectionY.current = event.nativeEvent.layout.y;
          }}
        >
          <Pressable
            onPress={() => {
              setFocusIds([]);
              setShowRequests((value) => !value);
            }}
            style={styles.requestsHead}
            accessibilityRole="button"
            accessibilityState={{ expanded: showRequests }}
            accessibilityLabel={`살펴볼 요청, 처리할 요청 ${requests.length}건`}
          >
            <View style={styles.flex}>
              <Text style={styles.requestsTitle}>살펴볼 요청</Text>
              <View style={styles.requestsCounts}>
                {requests.length > 0 ? <Text style={styles.requestsCount}>처리할 요청 {requests.length}</Text> : null}
                {conflicts.length > 0 ? <Text style={styles.requestsCount}>기록 확인 필요 {conflicts.length}</Text> : null}
              </View>
            </View>
            <Icon name={showRequests ? 'chevron-up' : 'chevron-down'} size={18} color={colors.sub} />
          </Pressable>
          {showRequests
            ? shownRequests.map((request) => (
                <View
                  key={request.id}
                  onLayout={(event) => {
                    if (scrollTarget.current !== request.id) return;
                    scrollTarget.current = null;
                    scrollTo(sectionY.current + event.nativeEvent.layout.y);
                  }}
                >
                  <RequestCard
                    request={request}
                    logs={logs}
                    medications={medications}
                    user={user}
                    run={(task) => save.run(task)}
                    busy={save.busy}
                    handoff={handoffs.find((item) => item.id === request.handoffId)}
                    onOpenHandoff={(handoffId) => navigate('HandoffDetail', { handoffId })}
                    focused={focusIds.includes(request.id)}
                  />
                </View>
              ))
            : null}
        </View>
      ) : null}

      {/* 4. 시간대 */}
      {status.rows.length === 0 && status.unslotted.length === 0 ? (
        <EmptyState
          icon="medkit-outline"
          title="아직 등록된 약이 없어요"
          description="약봉투를 찍으면 필요한 글자만 골라 등록할 수 있어요."
          actionTitle="약 등록하기"
          onAction={() => navigate('RegisterMedication')}
        />
      ) : null}

      {slots.length > 0 ? (
        <Section label="시간대별">
          <View style={styles.tiles}>
            {SLOTS.map((slotInfo) => {
              const slot = slotByKey[slotInfo.key];
              if (!slot) return null;
              const selected = openSlot === slot.slotKey;
              const hasRequest = slot.items.some((item) => doseRequestsFor(item.medication.id, slot.slotKey).length > 0);
              return (
                <Pressable
                  key={slot.slotKey}
                  onPress={() => toggleSlot(slot.slotKey)}
                  style={({ pressed }) => [styles.tile, selected && styles.tileSelected, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: selected }}
                  accessibilityLabel={`${slot.label} ${slot.done}/${slot.total} ${tileWord(slot)}${timeWord(slot) ? `, ${timeWord(slot)}` : ''}`}
                >
                  {hasRequest ? <View style={[styles.amberDot, styles.tileDot]} /> : null}
                  <Text style={styles.tileLabel}>{slot.label}</Text>
                  <Text style={styles.tileCount}>
                    {slot.done}/{slot.total}
                  </Text>
                  <Text style={[styles.tileWord, slot.allDone && styles.tileWordDone]}>{tileWord(slot)}</Text>
                  {timeWord(slot) ? (
                    <View style={[styles.nowTag, slot.phase === 'future' && styles.futureTag, selected && styles.nowTagSelected]}>
                      <Text style={[styles.nowTagText, slot.phase === 'future' && styles.futureTagText]}>{timeWord(slot)}</Text>
                    </View>
                  ) : null}
                  <Icon name={selected ? 'chevron-up' : 'chevron-down'} size={14} color={selected ? colors.action : colors.sub} />
                </Pressable>
              );
            })}
          </View>

          {current ? (
            <View style={styles.panelCard}>
              <View style={styles.panelHead}>
                <Text style={styles.panelTitle}>{current.label} 약</Text>
                <Pressable onPress={() => toggleSlot(current.slotKey)} hitSlop={8} accessibilityLabel="닫기">
                  <Text style={styles.close}>
                    약 {current.total}개 · 닫기 <Icon name="close" size={13} color={colors.sub} />
                  </Text>
                </Pressable>
              </View>
              {current.items.map(({ medication, log }, index) => {
                const row = { medication, slotKey: current.slotKey, log, kind: markKind(log), phase: current.phase };
                const id = `${medication.id}:${current.slotKey}`;
                const open = expanded === id;
                const status2 = log ? normalizeStatus(log.status) : null;
                const asked = doseRequestsFor(medication.id, current.slotKey);
                const conflictRequest = careRequests.find(
                  (request) =>
                    request.medicationId === medication.id &&
                    request.date === todayKeyNow &&
                    request.slot === current.slotKey &&
                    conflictFor(request, logs)
                );
                return (
                  <View key={id}>
                    {index > 0 ? <Divider dashed /> : null}
                    <Pressable
                      onPress={() => setExpanded(open ? null : id)}
                      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                    >
                      <View style={styles.mark}>
                        <StatusMark kind={row.kind} size={14} />
                      </View>
                      <View style={styles.rowText}>
                        <MedName style={styles.rowTitle}>{medication.name}</MedName>
                        <Text style={[styles.rowSub, row.kind === 'self' && styles.rowSubDone]}>
                          {[medication.dose, subLines(row)[0]].filter(Boolean).join(' · ')}
                        </Text>
                        {subLines(row)[1] ? <Text style={styles.rowSub2}>{subLines(row)[1]}</Text> : null}
                        {open && medication.watchSymptoms?.length > 0 ? (
                          <View style={styles.refRow}>
                            <View style={styles.sageDot} />
                            <Text style={styles.ref}>참고: {medication.watchSymptoms.join(', ')}</Text>
                          </View>
                        ) : null}
                        {conflictRequest ? (
                          <Pressable
                            style={styles.request}
                            onPress={() => focusRequests([conflictRequest.id])}
                            accessibilityRole="button"
                          >
                            <Text style={styles.requestText}>
                              <Text style={styles.requestStrong}>답변과 기록이 달라요</Text>
                              {'\n'}미복용이라고 답함 · {conflictFor(conflictRequest, logs).answer.by}
                            </Text>
                          </Pressable>
                        ) : null}
                        {asked.map((item) => (
                          <Pressable
                            key={item.id}
                            style={styles.request}
                            onPress={() => focusRequests([item.id])}
                            accessibilityRole="button"
                          >
                            <Text style={styles.requestText}>
                              <Text style={styles.requestStrong}>복약 여부 확인 요청</Text> · {item.fromName}: {item.detail}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      {asked.length > 0 ? (
                        <Button
                          title="요청 답하기"
                          variant="secondary"
                          size="sm"
                          onPress={() => focusRequests(asked.map((item) => item.id))}
                        />
                      ) : !log && row.phase !== 'future' ? (
                        <Button
                          title="직접 봤어요"
                          variant="secondary"
                          size="sm"
                          onPress={() => confirmWitness(medication, current.slotKey)}
                          disabled={save.busy}
                        />
                      ) : status2 === STATUS.SELF &&
                        !log._pending &&
                        !recordReads(log).some((read) => read.byId === user.memberId) ? (
                        <Button
                          title="기록 읽음"
                          variant="secondary"
                          size="sm"
                          onPress={() => review(log)}
                          disabled={save.busy}
                        />
                      ) : (
                        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.sub} />
                      )}
                    </Pressable>

                    {open ? (
                      <View style={styles.history}>
                        {log ? (
                          (log.history ?? [{ at: log.takenAt, by: log.recordedBy, action: 'self-reported' }]).map(
                            (event, eventIndex) => (
                              <Text key={eventIndex} style={styles.historyText}>
                                {formatTime(event.at)} {event.by} {ACTION_LABELS[event.action] ?? '기록'}
                              </Text>
                            )
                          )
                        ) : (
                          <Text style={styles.historyText}>아직 기록이 없어요.</Text>
                        )}
                        <View style={styles.panelButtons}>
                          {log ? (
                            <Button
                              title="잘못된 기록으로 정정"
                              variant="danger"
                              size="sm"
                              onPress={() => cancel(log)}
                              disabled={save.busy}
                            />
                          ) : null}
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </Section>
      ) : null}

      {status.unslotted.length > 0 ? (
        <Banner
          tone="warning"
          text={`시간대가 없는 약 ${status.unslotted.length}개 (${status.unslotted
            .map((item) => item.medication.name)
            .join(', ')}) · 약 관리에서 시간대를 골라 주세요.`}
        />
      ) : null}

      <Button title="사용자 바꾸기" variant="text" size="md" onPress={onLogout} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  requestsWrap: { gap: 8 },
  requestsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  requestsCounts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2, marginTop: 2 },
  requestsTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  requestsCount: { fontSize: 13, fontWeight: '700', color: colors.warningInk },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  who: { flex: 1, fontSize: 14, color: colors.sub },
  code: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, flexShrink: 0, marginLeft: 12 },
  codeText: { fontSize: 14, fontWeight: '700', color: colors.action, letterSpacing: 0.5 },
  titleBlock: { gap: 2, marginTop: -6 },
  title: { fontSize: 27, lineHeight: 36 },
  subtitle: { fontSize: 15, color: colors.sub },
  pressed: { backgroundColor: colors.pressed },

  summary: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  summaryTop: { backgroundColor: colors.action, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, gap: 4 },
  summaryLabel: { fontSize: 14, color: '#FFFFFF', opacity: 0.9 },
  summaryValue: { fontSize: 16, color: '#FFFFFF' },
  summaryBig: { fontSize: 32, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden', marginTop: 6 },
  trackFill: { height: 6, backgroundColor: '#FFFFFF' },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, paddingHorizontal: 18, paddingVertical: 12, gap: 2 },
  statDivider: { width: 1, backgroundColor: colors.line, marginVertical: 10 },
  statLabel: { fontSize: 13, color: colors.sub },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.ink },
  statWarn: { color: colors.warningInk },
  amberDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warning },

  note: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 6 },
  noteBody: { gap: 6, borderRadius: 10 },
  notePressed: { opacity: 0.7 },
  noteHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  noteMeta: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  noteTime: { fontSize: 13, color: colors.sub },
  noteMessage: { fontSize: 17, fontWeight: '700', color: colors.ink, lineHeight: 25 },
  noteCare: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  noteActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  readButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.surface,
  },
  readText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  saving: { fontSize: 14, color: colors.warningInk, fontWeight: '600' },
  noNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  noNoteText: { fontSize: 15, color: colors.sub },

  tiles: { flexDirection: 'row', gap: 6 },
  tile: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
    gap: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  tileSelected: { borderWidth: 2, borderColor: colors.action, backgroundColor: colors.sageSoft },
  tileDot: { position: 'absolute', top: 7, right: 7 },
  tileLabel: { fontSize: 13, fontWeight: '700', color: colors.ink },
  tileCount: { fontSize: 21, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  tileWord: { fontSize: 11.5, color: colors.sub },
  tileWordDone: { color: colors.actionDark, fontWeight: '700' },
  nowTag: { backgroundColor: colors.sageSoft, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  nowTagSelected: { backgroundColor: colors.surface },
  nowTagText: { fontSize: 11, fontWeight: '700', color: colors.actionDark },
  futureTag: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.rule },
  futureTagText: { color: colors.sub },

  panelCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderTopWidth: 3,
    borderTopColor: colors.action,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    marginTop: 10,
    gap: 2,
  },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 },
  panelTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  close: { fontSize: 13, color: colors.sub },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 11, borderRadius: 8 },
  mark: { paddingTop: 5 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, lineHeight: 22 },
  rowSub: { fontSize: 13, color: colors.sub },
  rowSub2: { fontSize: 12.5, color: colors.sub },
  rowSubDone: { color: colors.actionDark },
  refRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  sageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.sage },
  ref: { flex: 1, fontSize: 12.5, color: colors.sub },
  request: {
    marginTop: 4,
    backgroundColor: colors.warningSoft,
    borderLeftWidth: 3,
    borderLeftColor: colors.warning,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  requestText: { fontSize: 12.5, color: colors.warningInk, lineHeight: 18 },
  requestStrong: { fontWeight: '700' },
  history: { paddingLeft: 24, paddingBottom: 12, gap: 4 },
  historyText: { fontSize: 13, color: colors.sub },
  panelButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
