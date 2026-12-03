// src/screens/guardian/HandoffWriteScreen.js
//
// 인수인계 쓰기 (보호자 A → 다음 보호자)
//  1) 오늘 복약 현황 요약은 화면에 보이지 않고 함께 저장만 함 (복약 현황은 오늘·기록 탭에서)
//  2) 돌봄 기록: 식사, 컨디션, 돌봄 메모·전달사항(입력란 하나)
//  3) 약 관련 살펴본 것: 시간대별로 접힌 목록 (아침 약 N개 ▾ …) → 약을 누르면 [이상 없었어요] / [살펴볼 요청]
//     확인 요청은 목적을 골라야 함: 복약 여부 확인(날짜·시간대) / 증상·상태 확인
//     요청 내용은 필수 ("확인 요청 · 암로디핀정"처럼 무엇을 할지 모르는 요청이 생기지 않게)
//     요청은 careRequests 에 따로 저장되어, 인수인계를 읽는 것과 별개로 처리·완료됩니다.
//     아무것도 누르지 않으면 기록하지 않습니다. (자동으로 "이상 없음"이 되지 않음)
//  4) 받는 사람
// 저장 상태: 서버 확인 → 저장되었어요 / 확인 전 → 동기화 대기 중 / 실패 → 다시 시도

import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Block, Button, Divider, Hint, Icon, Screen, Section, MedName } from '../../components/ui';
import ChipGroup from '../../components/ChipGroup';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import { colors } from '../../theme';
import { addHandoff, filterTodayLogs, subscribeMedicationLogs, subscribeMedications, subscribeMembers } from '../../data/store';
import { buildTodayStatus } from '../../data/slots';
import {
  CONDITION_OPTIONS,
  MEAL_OPTIONS,
  OBSERVATION,
  buildObservations,
  buildRecipients,
  summarizeMedicationStatus,
} from '../../data/handoff';
import { addDays, dateKeyOf, isCurrentOn, slotsOn } from '../../data/period';
import { KIND_LABEL, REQUEST_KIND, buildRequest, validateRequestDraft } from '../../data/requests';
import { SLOTS, slotLabel, sortSlots } from '../../data/slots';

const OBSERVATION_OPTIONS = [
  { value: OBSERVATION.OK, label: '이상 없었어요' },
  { value: OBSERVATION.CHECK, label: '살펴볼 요청' },
];

const ALL_GUARDIANS = '__all__';

export default function HandoffWriteScreen({ user, goBack }) {
  const [medications, setMedications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [members, setMembers] = useState([]);
  const [meal, setMeal] = useState(null);
  const [condition, setCondition] = useState(null);
  const [message, setMessage] = useState('');
  const [to, setTo] = useState(ALL_GUARDIANS);
  const [picks, setPicks] = useState({}); // { 약id: { result, note } }
  const save = useSaveStatus();

  // 저장이 늦게 끝났을 때 이미 화면을 떠났으면 goBack 을 또 부르지 않도록
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );

  useEffect(() => subscribeMedications((items) => setMedications(items)), []);
  useEffect(() => subscribeMedicationLogs((items) => setLogs(items)), []);
  useEffect(() => subscribeMembers((items) => setMembers(items)), []);

  const summary = summarizeMedicationStatus(buildTodayStatus(medications, filterTodayLogs(logs)));
  const today = dateKeyOf(new Date());
  // 오늘 먹는 약 모두 (복약 여부 확인은 살펴볼 증상이 없는 약에도 필요)
  const watchMeds = medications.filter((medication) => isCurrentOn(medication, today));
  const observations = buildObservations(watchMeds, picks).map((item) =>
    item.result === OBSERVATION.CHECK
      ? { ...item, note: picks[item.medicationId].detail?.trim() ?? '', requestKind: picks[item.medicationId].kind }
      : item
  );
  const dateOptions = [
    { value: today, label: '오늘' },
    { value: addDays(today, -1), label: '어제' },
  ];

  const [openObs, setOpenObs] = useState(null); // 펼친 약 하나 ("시간대:약id")
  // 약 목록은 시간대별로 접어 둠 (누르면 그 시간대 약이 펼쳐짐). 여러 시간대에 먹는 약은 각 시간대에 보이고, 고른 내용은 약마다 하나
  const [openGroups, setOpenGroups] = useState([]);
  const toggleGroup = (key) =>
    setOpenGroups((value) => (value.includes(key) ? value.filter((item) => item !== key) : [...value, key]));
  const slotGroups = [
    ...SLOTS.map((slot) => ({
      key: slot.key,
      label: slot.label,
      meds: watchMeds.filter((medication) => slotsOn(medication, today).includes(slot.key)),
    })),
    { key: 'none', label: '시간대 없는', meds: watchMeds.filter((medication) => slotsOn(medication, today).length === 0) },
  ].filter((group) => group.meds.length > 0);
  const pick = (id, result) =>
    setPicks((previous) => ({
      ...previous,
      [id]: { ...previous[id], result: previous[id]?.result === result ? null : result },
    }));
  const setDraft = (id, changes) => setPicks((previous) => ({ ...previous, [id]: { ...previous[id], ...changes } }));
  const resultLabel = (current) =>
    current.result === OBSERVATION.CHECK
      ? current.kind
        ? `${KIND_LABEL[current.kind]} 요청`
        : '살펴볼 요청'
      : OBSERVATION_OPTIONS.find((option) => option.value === current.result)?.label;
  const otherGuardians = members.filter((member) => member.role === 'guardian' && member.id !== user.memberId);
  const toOptions = [
    { value: ALL_GUARDIANS, label: '모든 보호자' },
    ...otherGuardians.map((member) => ({ value: member.id, label: member.name })),
  ];

  const handleSend = () => {
    if (!message.trim() && !meal && !condition && observations.length === 0) {
      Alert.alert('내용을 입력해 주세요', '식사·컨디션·돌봄 메모·약 관련 살펴본 것 중 하나 이상 입력해 주세요.');
      return;
    }
    // 확인 요청은 목적과 내용이 있어야 저장
    for (const medication of watchMeds) {
      const current = picks[medication.id];
      if (current?.result !== OBSERVATION.CHECK) continue;
      const problem = validateRequestDraft(current, medication.name);
      if (problem) {
        // 그 약이 있는 첫 시간대를 펼치고 그 약을 열어 둠
        const group = slotGroups.find((item) => item.meds.some((med) => med.id === medication.id));
        if (group) {
          setOpenGroups((value) => (value.includes(group.key) ? value : [...value, group.key]));
          setOpenObs((value) => (value?.endsWith(`:${medication.id}`) ? value : `${group.key}:${medication.id}`));
        }
        Alert.alert('살펴볼 요청을 마저 적어 주세요', problem);
        return;
      }
    }
    const requests = watchMeds
      .filter((medication) => picks[medication.id]?.result === OBSERVATION.CHECK)
      .map((medication) => buildRequest(medication, picks[medication.id]));
    const toMember = otherGuardians.find((member) => member.id === to) ?? null;
    // 받는 사람은 지금 정해 저장 (나중에 가족이 늘어도 이 인수인계의 받는 사람은 그대로)
    const recipients = buildRecipients(members, user, toMember ? toMember.id : null);
    const toText = toMember
      ? toMember.name
      : recipients.length > 0
        ? `모든 보호자 (${recipients.map((person) => person.name).join(', ')})`
        : '모든 보호자 (아직 다른 보호자가 없어요)';
    Alert.alert('인수인계를 보낼까요?', `받는 사람: ${toText}`, [
      { text: '취소', style: 'cancel' },
      {
        text: '보내기',
        onPress: async () => {
          const result = await save.run(
            () =>
              addHandoff(
                {
                  toMemberId: toMember ? toMember.id : null,
                  toName: toMember ? toMember.name : null,
                  recipients,
                  meal: meal ?? null,
                  condition: condition ?? null,
                  careNote: '', // 메모는 입력란 하나(message)로 저장
                  message: message.trim(),
                  medicationSummary: summary,
                  medObservations: observations,
                },
                user,
                requests
              ),
            { canQueue: true }
          );
          if (result.ok && mounted.current) goBack();
        },
      },
    ]);
  };

  return (
    <Screen
      title="인수인계 쓰기"
      onBack={goBack}
      footer={
        <>
          <SaveStatus state={save.state} onRetry={save.retry} />
          {save.state.status === 'pending' ? (
            <Button title="목록으로 돌아가기" variant="secondary" size="md" onPress={goBack} />
          ) : (
            <Button title={save.busy ? '보내는 중…' : '인수인계 보내기'} onPress={handleSend} disabled={save.busy} />
          )}
        </>
      }
    >
      <Section label="돌봄 기록">
        <Text style={styles.label}>식사</Text>
        <ChipGroup options={MEAL_OPTIONS} value={meal} onChange={setMeal} />
        <Text style={styles.label}>컨디션</Text>
        <ChipGroup options={CONDITION_OPTIONS} value={condition} onChange={setCondition} />
        <Text style={styles.label}>돌봄 메모·전달사항</Text>
        <TextInput
          style={styles.input}
          value={message}
          onChangeText={setMessage}
          placeholder="예: 발목이 조금 부어 보였어요. 저녁에도 부기가 있는지 확인 부탁드려요."
          placeholderTextColor={colors.sub}
          multiline
          accessibilityLabel="돌봄 메모·전달사항"
        />
      </Section>

      {watchMeds.length > 0 ? (
        <Section label="약 관련 살펴본 것">
          {slotGroups.map((group) => (
            <View key={group.key} style={styles.group}>
              <Pressable
                onPress={() => toggleGroup(group.key)}
                style={styles.groupHead}
                accessibilityRole="button"
                accessibilityState={{ expanded: openGroups.includes(group.key) }}
              >
                <Text style={[styles.groupTitle, styles.flex]}>
                  {group.label} 약 {group.meds.length}개
                </Text>
                <Icon name={openGroups.includes(group.key) ? 'chevron-up' : 'chevron-down'} size={18} color={colors.sub} />
              </Pressable>
              {openGroups.includes(group.key) ? (
                <Block>
                  {group.meds.map((medication, index) => {
                    const current = picks[medication.id] ?? {};
                    const obsKey = `${group.key}:${medication.id}`;
                    return (
                      <View key={medication.id}>
                        {index > 0 ? <Divider inset={16} /> : null}
                        <View style={styles.obsRow}>
                          {/* 처음엔 접힘: 약 이름과 고른 결과만. 누르면 살펴볼 증상과 선택지 */}
                          <Pressable
                            onPress={() => setOpenObs((value) => (value === obsKey ? null : obsKey))}
                            style={styles.obsHead}
                            accessibilityRole="button"
                            accessibilityState={{ expanded: openObs === obsKey }}
                            accessibilityLabel={`${medication.name} 살펴본 것${current.result ? `, ${resultLabel(current)}` : ''}`}
                          >
                            <MedName style={[styles.obsName, styles.flex]}>{medication.name}</MedName>
                            {current.result ? (
                              <Text style={[styles.obsResult, current.result === OBSERVATION.CHECK && styles.obsResultCheck]}>
                                {resultLabel(current)}
                              </Text>
                            ) : null}
                            <Icon name={openObs === obsKey ? 'chevron-up' : 'chevron-down'} size={18} color={colors.sub} />
                          </Pressable>
                          {current.result === OBSERVATION.CHECK && current.detail && openObs !== obsKey ? (
                            <Text style={styles.obsSymptoms} numberOfLines={2}>
                              {current.kind === REQUEST_KIND.DOSE && current.date && current.slot
                                ? `${dateOptions.find((option) => option.value === current.date)?.label ?? ''} ${slotLabel(current.slot)} · `
                                : ''}
                              {current.detail}
                            </Text>
                          ) : null}
                          {openObs === obsKey ? (
                            <>
                              {medication.watchSymptoms?.length > 0 ? (
                                <Text style={styles.obsSymptoms}>살펴볼 증상: {medication.watchSymptoms.join(', ')}</Text>
                              ) : null}
                              <View style={styles.obsButtons}>
                                {OBSERVATION_OPTIONS.map((option) => {
                                  const selected = current.result === option.value;
                                  const isCheck = option.value === OBSERVATION.CHECK;
                                  return (
                                    <Pressable
                                      key={option.value}
                                      onPress={() => pick(medication.id, option.value)}
                                      style={[styles.obsButton, selected && (isCheck ? styles.obsCheckOn : styles.obsOkOn)]}
                                      accessibilityRole="radio"
                                      accessibilityState={{ selected }}
                                      accessibilityLabel={`${medication.name} ${option.label}`}
                                    >
                                      <Text style={[styles.obsButtonText, selected && styles.obsButtonTextOn]}>
                                        {option.label}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                              {current.result === OBSERVATION.CHECK ? (
                                <View style={styles.requestBox}>
                                  <View style={styles.chipRow}>
                                    {[REQUEST_KIND.DOSE, REQUEST_KIND.SYMPTOM].map((kind) => (
                                      <Pressable
                                        key={kind}
                                        onPress={() =>
                                          setDraft(
                                            medication.id,
                                            kind === REQUEST_KIND.DOSE
                                              ? {
                                                  kind,
                                                  date: current.date ?? today,
                                                  slot:
                                                    current.slot ??
                                                    (slotsOn(medication, current.date ?? today).length === 1
                                                      ? slotsOn(medication, current.date ?? today)[0]
                                                      : undefined),
                                                }
                                              : { kind }
                                          )
                                        }
                                        style={[styles.chip, current.kind === kind && styles.chipOn]}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected: current.kind === kind }}
                                      >
                                        <Text style={[styles.chipText, current.kind === kind && styles.chipTextOn]}>
                                          {KIND_LABEL[kind]}
                                        </Text>
                                      </Pressable>
                                    ))}
                                  </View>
                                  {current.kind === REQUEST_KIND.DOSE ? (
                                    <View style={styles.chipRow}>
                                      {dateOptions.map((option) => (
                                        <Pressable
                                          key={option.value}
                                          onPress={() => setDraft(medication.id, { date: option.value })}
                                          style={[styles.chip, current.date === option.value && styles.chipOn]}
                                          accessibilityRole="radio"
                                          accessibilityState={{ selected: current.date === option.value }}
                                        >
                                          <Text style={[styles.chipText, current.date === option.value && styles.chipTextOn]}>
                                            {option.label}
                                          </Text>
                                        </Pressable>
                                      ))}
                                    </View>
                                  ) : null}
                                  {/* 날짜 줄과 시간대 줄을 나눠서 (한 줄에 섞이지 않게) */}
                                  {current.kind === REQUEST_KIND.DOSE ? (
                                    <View style={styles.chipRow}>
                                      {sortSlots(slotsOn(medication, current.date ?? today)).map((slotKey) => (
                                        <Pressable
                                          key={slotKey}
                                          onPress={() => setDraft(medication.id, { slot: slotKey })}
                                          style={[styles.chip, current.slot === slotKey && styles.chipOn]}
                                          accessibilityRole="radio"
                                          accessibilityState={{ selected: current.slot === slotKey }}
                                        >
                                          <Text style={[styles.chipText, current.slot === slotKey && styles.chipTextOn]}>
                                            {slotLabel(slotKey)}
                                          </Text>
                                        </Pressable>
                                      ))}
                                    </View>
                                  ) : null}
                                  {current.kind ? (
                                    <TextInput
                                      style={styles.obsNote}
                                      value={current.detail ?? ''}
                                      onChangeText={(value) => setDraft(medication.id, { detail: value })}
                                      placeholder={
                                        current.kind === REQUEST_KIND.DOSE
                                          ? '요청 내용 (예: 드셨는지 여쭤봐 주세요)'
                                          : '요청 내용 (예: 발목 부기가 계속되는지 봐 주세요)'
                                      }
                                      placeholderTextColor={colors.sub}
                                      multiline
                                    />
                                  ) : null}
                                </View>
                              ) : null}
                            </>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </Block>
              ) : null}
            </View>
          ))}
        </Section>
      ) : null}

      <Section label="받는 사람">
        <ChipGroup options={toOptions} value={to} onChange={(value) => setTo(value ?? ALL_GUARDIANS)} />
        {otherGuardians.length === 0 ? <Hint>다른 보호자가 아직 없어요. 가족 코드를 공유해 초대해 주세요.</Hint> : null}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  groupHead: {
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
  groupTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  requestBox: { gap: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  chipText: { fontSize: 14, color: colors.ink },
  chipTextOn: { color: colors.warningInk, fontWeight: '700' },
  flex: { flex: 1 },
  obsHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  obsResult: { fontSize: 13, fontWeight: '700', color: colors.actionDark },
  obsResultCheck: { color: colors.warningInk },
  obsRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  obsName: { fontSize: 18, lineHeight: 25 },
  obsSymptoms: { fontSize: 13, color: colors.sub },
  obsButtons: { flexDirection: 'row', gap: 8, marginTop: 2 },
  obsButton: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  obsOkOn: { backgroundColor: colors.action, borderColor: colors.action },
  obsCheckOn: { backgroundColor: colors.warning, borderColor: colors.warning },
  obsButtonText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  obsButtonTextOn: { color: '#FFFFFF', fontWeight: '700' },
  obsNote: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  label: { fontSize: 15, fontWeight: '700', color: colors.ink, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    minHeight: 80,
    textAlignVertical: 'top',
    color: colors.ink,
    backgroundColor: colors.surface,
  },
});
