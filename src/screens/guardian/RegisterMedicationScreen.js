// src/screens/guardian/RegisterMedicationScreen.js
//
// 약 등록 (두 화면으로 나뉨)
//
//  1/2 약봉투 읽기
//    찍기/앨범 → OCR 자동 실행 → 약봉투 "원문" 위에 후보 글자를 밑줄로 표시
//    → 필요한 글자를 눌러 고르기 (앱이 정하지 않고, 누른 것만 옮김)
//  2/2 확인하고 저장
//    (약봉투를 찍었으면) 약봉투 비교 카드: 고른 글자 → 저장될 내용, 같음/고침/직접 입력 구분
//    "어르신 화면에 이렇게 보여요" 미리보기 + 미리 듣기
//    필수: 약 이름, 복용 시간대 / 권장: 함량, 1회 복용량, 음성 안내 문구
//    선택: 식전·식후, 복용 기간(계속 / N일)
//    입력은 "누가 보는 정보인지"로 나뉩니다.
//      어르신이 보고 듣는 것: 이름·함량·복용량·시간대·식사·기간·음성 안내 문구(복용할 때 할 일만)
//      보호자만 보는 것(선택): 용도, 살펴볼 증상, 보호자 메모, 인식용 별칭 → 음성으로 읽지 않음
//    "1일 N회"는 시간대 개수로 자동 표시
//
// 수정 모드(medicationId)는 2/2 화면부터 시작합니다.

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { Banner, Block, Button, Divider, Hint, Icon, Screen, Section, MedName } from '../../components/ui';
import SpeechButton from '../../components/SpeechButton';
import LabelCompareCard from '../../components/LabelCompareCard';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import { colors, slotColors } from '../../theme';
import { recognizeKoreanText } from '../../ocr/recognizeKoreanText';
import { extractMedicationCandidates, splitOcrLines } from '../../ocr/extractMedicationCandidates';
import { splitLineIntoSegments, unplacedCandidates } from '../../ocr/highlightCandidates';
import { addMedication, editMedication, getMedication } from '../../data/store';
import { SLOTS, frequencyText, slotLabel, sortSlots } from '../../data/slots';
import { MEAL_TIMINGS, buildSpeechText, slotsAndMealFromText } from '../../data/medication';
import { addDays, dateKeyOf, daysFromText, endDateOf, shortDate } from '../../data/period';

const FIELD_LABELS = { name: '약 이름', strength: '함량', dose: '1회 복용량', timing: '시간대', days: '복용 기간' };
const MAX_DAYS = 180;

const emptyForm = () => ({
  name: '',
  strength: '',
  dose: '',
  slots: [],
  mealTiming: null,
  durationDays: null, // null = 계속 먹는 약
  instructions: '',
  purpose: '',
  watchSymptoms: '',
  guardianNote: '',
  aliases: '',
});

function medicationToForm(medication) {
  return {
    name: medication.name ?? '',
    strength: medication.strength ?? '',
    dose: medication.dose ?? '',
    slots: medication.slots ?? [],
    mealTiming: medication.mealTiming ?? null,
    durationDays: medication.durationDays ?? null,
    instructions: medication.instructions ?? '',
    purpose: medication.purpose ?? '',
    watchSymptoms: (medication.watchSymptoms ?? []).join(', '),
    guardianNote: medication.guardianNote ?? '',
    aliases: (medication.aliases ?? []).join(', '),
  };
}

// "발목 부종, 어지러움" → ['발목 부종', '어지러움']
function splitList(text) {
  return text
    .split(/[,，\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

// 빈칸은 빈칸 그대로 저장 (임의로 채우지 않음)
// startDate: 복용 시작일 (새 약은 오늘, 수정할 때는 처음 등록한 날 유지)
function formToMedication(form, startDate) {
  return {
    startDate,
    durationDays: form.durationDays ?? null,
    endDate: endDateOf(startDate, form.durationDays),
    name: form.name.trim(),
    strength: form.strength.trim(),
    dose: form.dose.trim(),
    slots: sortSlots(form.slots),
    mealTiming: form.mealTiming ?? null,
    instructions: form.instructions.trim(),
    purpose: form.purpose.trim(),
    watchSymptoms: splitList(form.watchSymptoms),
    guardianNote: form.guardianNote.trim(),
    aliases: form.aliases
      .split(',')
      .map((alias) => alias.trim())
      .filter(Boolean),
  };
}

function Progress({ step }) {
  return (
    <View style={styles.progress}>
      <View style={[styles.progressCell, styles.progressOn]} />
      <View style={[styles.progressCell, step === 2 && styles.progressOn]} />
    </View>
  );
}

// 설정 목록 형태의 입력 한 줄: 왼쪽 라벨, 오른쪽 입력칸
function FieldRow({ label, required, value, onChangeText, placeholder }) {
  return (
    <View style={styles.fieldRow}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#A39A8B"
        accessibilityLabel={label}
      />
    </View>
  );
}

export default function RegisterMedicationScreen({ user, params, goBack }) {
  const medicationId = params?.medicationId ?? null;
  const isEditMode = medicationId !== null;

  const [step, setStep] = useState(isEditMode ? 2 : 1);
  const [photoUri, setPhotoUri] = useState(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrError, setOcrError] = useState('');
  const [loading, setLoading] = useState(false);
  const [timingPicked, setTimingPicked] = useState(null);
  // 약봉투에서 실제로 누른 글자 (비교 카드에 "약봉투에서 고른 글자"로 표시)
  const [ocrPicks, setOcrPicks] = useState({});
  const remember = (field, value) => setOcrPicks((previous) => ({ ...previous, [field]: value }));
  const [showOriginal, setShowOriginal] = useState(false);
  const [showExtra, setShowExtra] = useState(false); // 추가 정보 · 선택: 처음엔 접힘 (입력값은 form 에 그대로 유지)
  // 복용 기간은 자동으로 정하지 않음: 보호자가 "계속 먹어요" 또는 기간을 직접 고르거나, 약봉투 글자에서 골라야 함
  const [periodChosen, setPeriodChosen] = useState(medicationId !== null);
  // 복용 기간 숫자 직접 입력 중인 글자 (null = 입력 중 아님 → form.durationDays 그대로 표시)
  const [daysDraft, setDaysDraft] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [meta, setMeta] = useState(null); // 수정 모드: 마지막 수정자
  const [startDate, setStartDate] = useState(dateKeyOf(new Date()));
  const save = useSaveStatus();

  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );

  useEffect(() => {
    if (!isEditMode) return;
    getMedication(medicationId).then((medication) => {
      if (medication) {
        setForm(medicationToForm(medication));
        setStartDate(medication.startDate ?? dateKeyOf(new Date(medication.createdAt ?? Date.now())));
        setMeta({ by: medication.updatedBy, at: medication.updatedAt, endDate: medication.endDate ?? null });
      }
    });
  }, [isEditMode, medicationId]);

  const candidates = extractMedicationCandidates(ocrText);
  const ocrLines = splitOcrLines(ocrText);
  const extra = unplacedCandidates(ocrLines, candidates);
  const update = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));

  // ---------- 사진 → OCR 자동 실행 ----------
  const pickImage = async (fromCamera) => {
    try {
      if (fromCamera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('카메라 권한이 필요해요', '설정에서 카메라 사용을 허용해 주세요.');
          return;
        }
      }
      const options = { mediaTypes: ['images'], allowsEditing: false, quality: 1 };
      const picked = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (picked.canceled || !picked.assets?.[0]) return;

      setPhotoUri(picked.assets[0].uri);
      setOcrText('');
      setOcrError('');
      setTimingPicked(null);
      setOcrPicks({});
      setLoading(true);
      try {
        const result = await recognizeKoreanText(picked.assets[0].uri);
        const text = result.lines.join('\n');
        if (!text) setOcrError('글자를 읽지 못했어요. 밝은 곳에서 글자가 크게 보이게 다시 찍어 주세요.');
        else setOcrText(text);
      } finally {
        setLoading(false);
      }
    } catch (error) {
      setLoading(false);
      setOcrError(String(error?.message ?? error));
    }
  };

  // 밑줄 친 글자 누르기: 같은 칸이면 선택 해제, 시간 글자는 같은 이름의 시간대 버튼만 선택
  const pickSegment = (field, value) => {
    if (field === 'days') {
      const days = daysFromText(value);
      const off = form.durationDays === days;
      update('durationDays', off ? null : days);
      remember('days', off ? null : value);
      if (!off) setPeriodChosen(true);
      return;
    }
    if (field === 'timing') {
      if (timingPicked === value) {
        setTimingPicked(null);
        remember('timing', null);
        return;
      }
      remember('timing', value);
      const { slots, mealTiming } = slotsAndMealFromText(value);
      setTimingPicked(value);
      setForm((previous) => ({
        ...previous,
        slots: slots.length > 0 ? slots : previous.slots,
        mealTiming: mealTiming ?? previous.mealTiming,
      }));
      return;
    }
    const off = form[field] === value;
    update(field, off ? '' : value);
    remember(field, off ? null : value);
  };

  const isPicked = (field, value) => {
    if (field === 'timing') return timingPicked === value;
    if (field === 'days') return form.durationDays === daysFromText(value);
    return form[field] === value;
  };

  const periodLabel = (days) =>
    days ? `${days}일 · ${shortDate(startDate)} ~ ${shortDate(endDateOf(startDate, days))}` : '계속 먹는 약';

  // ---------- 저장 ----------
  const save2 = () => {
    const data = formToMedication(form, startDate);
    if (!data.name) {
      Alert.alert('약 이름을 입력해 주세요');
      return;
    }
    if (data.slots.length === 0) {
      Alert.alert('복용 시간대를 골라 주세요', '아침·점심·저녁·자기 전 중 하나 이상 골라 주세요.');
      return;
    }
    if (!periodChosen) {
      Alert.alert('복용 기간을 골라 주세요', '약봉투·처방을 보고 "계속 먹어요" 또는 기간을 골라 주세요.');
      return;
    }
    // 지난 날짜의 일정은 바꾸지 않음: 끝나는 날을 어제보다 앞으로 당길 수 없음
    const yesterday = addDays(dateKeyOf(new Date()), -1);
    if (isEditMode && data.endDate && data.endDate < yesterday && (!meta?.endDate || data.endDate < meta.endDate)) {
      Alert.alert('복용 기간을 확인해 주세요', '지난 날짜의 일정은 바꿀 수 없어요. 끝나는 날을 어제보다 앞으로 당길 수 없어요.');
      return;
    }
    const summary = [
      `약 이름: ${data.name}`,
      `함량: ${data.strength || '(비어 있음)'}`,
      `1회 복용량: ${data.dose || '(비어 있음)'}`,
      `시간대: ${data.slots.map(slotLabel).join(', ')} (${frequencyText(data.slots)})`,
      data.mealTiming ? `식사: ${data.mealTiming}` : '',
      `복용 기간: ${periodLabel(data.durationDays)}`,
      data.purpose ? `용도: ${data.purpose}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    Alert.alert('약봉투와 같은지 확인해 주세요', summary, [
      { text: '다시 볼게요', style: 'cancel' },
      {
        text: '저장',
        onPress: async () => {
          const result = await save.run(
            () => (isEditMode ? editMedication(medicationId, data, user.name) : addMedication(data, user.name)),
            { canQueue: true }
          );
          if (result.ok && mounted.current) goBack();
        },
      },
    ]);
  };

  const preview = formToMedication(form, startDate);
  const extraCount = [form.purpose, form.watchSymptoms, form.guardianNote, form.aliases].filter((value) =>
    String(value ?? '').trim()
  ).length;
  const firstSlot = preview.slots[0];

  // =========================================================
  // 1/2 약봉투 읽기
  // =========================================================
  if (step === 1) {
    const picked = [
      ['약 이름', form.name],
      ['함량 · 1회', [form.strength, form.dose].filter(Boolean).join(' · ')],
      ['시간대', [sortSlots(form.slots).map(slotLabel).join(' · '), form.mealTiming].filter(Boolean).join(' · ')],
      ['복용 기간', form.durationDays ? `${form.durationDays}일` : ''],
    ];

    return (
      <Screen
        title="약 등록"
        onBack={goBack}
        right={<Text style={styles.stepText}>1 / 2</Text>}
        footer={
          <>
            <Button title="다음 · 확인하기" onPress={() => setStep(2)} disabled={loading} />
            {!ocrText ? <Button title="사진 없이 직접 입력" variant="text" size="md" onPress={() => setStep(2)} /> : null}
          </>
        }
      >
        <Progress step={1} />

        {!photoUri ? (
          <>
            <View style={styles.twoButtons}>
              <Button style={styles.flex} title="약봉투 찍기" icon="camera-outline" onPress={() => pickImage(true)} />
              <Button
                style={styles.flex}
                title="앨범에서"
                icon="images-outline"
                variant="secondary"
                onPress={() => pickImage(false)}
              />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.lead}>약봉투에서 필요한{'\n'}글자를 눌러 고르세요</Text>
            <View style={styles.photoRow}>
              <Image source={{ uri: photoUri }} style={styles.thumb} />
              <View style={styles.flex}>
                <Text style={styles.photoTitle}>
                  {loading
                    ? '글자를 읽는 중이에요…'
                    : ocrLines.length > 0
                      ? `글자 ${ocrLines.length}줄을 읽었어요`
                      : '글자를 읽지 못했어요'}
                </Text>
              </View>
              <Button title="다시 찍기" variant="text" size="sm" onPress={() => pickImage(true)} disabled={loading} />
            </View>
          </>
        )}

        {loading ? <ActivityIndicator size="large" color={colors.action} /> : null}
        {ocrError ? <Banner tone="danger" text={ocrError} /> : null}

        {ocrLines.length > 0 ? (
          <Block style={styles.sheet}>
            {ocrLines.map((line, lineIndex) => (
              <Text key={`${lineIndex}-${line}`} style={styles.sheetLine}>
                {splitLineIntoSegments(line, candidates).map((segment, index) =>
                  segment.field ? (
                    <Text
                      key={index}
                      onPress={() => pickSegment(segment.field, segment.value)}
                      style={[styles.token, isPicked(segment.field, segment.value) && styles.tokenPicked]}
                      accessibilityRole="button"
                      accessibilityLabel={`${FIELD_LABELS[segment.field]} 후보 ${segment.text}`}
                    >
                      {segment.text}
                    </Text>
                  ) : (
                    <Text key={index} style={styles.plain}>
                      {segment.text}
                    </Text>
                  )
                )}
              </Text>
            ))}
            {extra.length > 0 ? (
              <Text style={styles.sheetLine}>
                <Text style={styles.plain}>그 밖의 후보: </Text>
                {extra.map((item, index) => (
                  <Text
                    key={index}
                    onPress={() => pickSegment(item.field, item.value)}
                    style={[styles.token, isPicked(item.field, item.value) && styles.tokenPicked]}
                  >
                    {item.value}
                  </Text>
                ))}
              </Text>
            ) : null}
            <Divider />
            <Hint>밑줄 친 글자가 후보예요. 앱이 정하지 않고, 누르신 것만 옮겨요.</Hint>
          </Block>
        ) : null}

        {candidates.name.length > 1 ? (
          <Banner
            tone="warning"
            text="약 이름이 여러 개 보여요. 이번에는 약 하나만 골라 등록하고, 나머지는 다시 등록해 주세요."
          />
        ) : null}

        {ocrLines.length > 0 ? (
          <Section label="고른 내용">
            <View>
              {picked.map(([label, value], index) => (
                <View key={label} style={[styles.pickedRow, index > 0 && styles.pickedBorder]}>
                  <Text style={styles.pickedLabel}>{label}</Text>
                  <Text style={[styles.pickedValue, !value && styles.pickedEmpty]}>{value || '고르지 않음'}</Text>
                </View>
              ))}
            </View>
          </Section>
        ) : null}
      </Screen>
    );
  }

  // =========================================================
  // 2/2 확인하고 저장
  // =========================================================
  return (
    <Screen
      title={isEditMode ? '약 정보 수정' : '약 등록'}
      onBack={isEditMode ? goBack : () => setStep(1)}
      right={!isEditMode ? <Text style={styles.stepText}>2 / 2</Text> : undefined}
      footer={
        <>
          <SaveStatus state={save.state} onRetry={save.retry} />
          {save.state.status === 'pending' ? (
            <Button title="목록으로 돌아가기" variant="secondary" size="md" onPress={goBack} />
          ) : (
            <Button title={save.busy ? '저장 중…' : isEditMode ? '저장' : '약 등록하기'} onPress={save2} disabled={save.busy} />
          )}
        </>
      }
    >
      {!isEditMode ? <Progress step={2} /> : null}

      {/* 약봉투를 찍었으면: 고른 글자와 저장될 내용 비교 */}
      {ocrLines.length > 0 ? <LabelCompareCard picks={ocrPicks} data={preview} /> : null}

      {/* 미리보기 */}
      <Section label="미리보기">
        <Block style={styles.preview}>
          <View style={styles.flex}>
            {firstSlot ? (
              <Text style={[styles.previewSlot, { color: slotColors[firstSlot].text }]}>
                {[
                  preview.slots.map(slotLabel).join(' · '),
                  preview.mealTiming && preview.mealTiming !== '상관없음' ? preview.mealTiming : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : (
              <Text style={[styles.previewSlot, { color: colors.warningInk }]}>시간대를 골라 주세요</Text>
            )}
            <MedName style={styles.previewName}>{preview.name || '약 이름'}</MedName>
            <Text style={styles.previewSub}>
              {[preview.strength, preview.dose].filter(Boolean).join(' · ') || '함량 · 복용량'}
            </Text>
            {preview.endDate ? <Text style={styles.previewSub}>{shortDate(preview.endDate)}까지</Text> : null}
          </View>
          <SpeechButton text={preview.name ? buildSpeechText(preview) : ''} size="md" label="미리 듣기" />
        </Block>
      </Section>

      {/* 복약 정보 (어르신 화면·음성에 쓰임) */}
      <Section label="복약 정보">
        <Block>
          <FieldRow
            label="약 이름"
            required
            value={form.name}
            onChangeText={(value) => update('name', value)}
            placeholder="예: 솔바람정"
          />
          <Divider inset={14} />
          <FieldRow
            label="함량"
            value={form.strength}
            onChangeText={(value) => update('strength', value)}
            placeholder="예: 5mg"
          />
          <Divider inset={14} />
          <FieldRow label="1회 복용량" value={form.dose} onChangeText={(value) => update('dose', value)} placeholder="예: 1정" />
          <Divider inset={14} />
          <View style={styles.blockSection}>
            <View style={styles.blockHead}>
              <Text style={styles.fieldLabel}>
                시간대<Text style={styles.required}> *</Text>
              </Text>
              {form.slots.length > 0 ? <Text style={styles.auto}>{frequencyText(form.slots)}</Text> : null}
            </View>
            <View style={styles.slotGrid}>
              {SLOTS.map((slot) => {
                const selected = form.slots.includes(slot.key);
                return (
                  <Pressable
                    key={slot.key}
                    onPress={() =>
                      update('slots', selected ? form.slots.filter((key) => key !== slot.key) : [...form.slots, slot.key])
                    }
                    style={[styles.slotButton, selected && styles.slotSelected]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                  >
                    <Text style={[styles.slotText, selected && styles.slotTextSelected]}>{slot.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {isEditMode ? <Hint>복용 시간대 변경은 내일부터 적용돼요.</Hint> : null}
          </View>
          <Divider inset={14} />
          <View style={[styles.blockSection, styles.mealRow]}>
            <Text style={[styles.fieldLabel, styles.mealLabel]}>식사</Text>
            <View style={styles.segment}>
              {MEAL_TIMINGS.map((option) => {
                const selected = form.mealTiming === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => update('mealTiming', selected ? null : option)}
                    style={[styles.segmentItem, selected && styles.segmentSelected]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Divider inset={14} />
          <View style={styles.blockSection}>
            <View style={styles.mealRow}>
              <Text style={[styles.fieldLabel, styles.mealLabel]}>
                복용 기간<Text style={styles.required}> *</Text>
              </Text>
              <View style={styles.segment}>
                {[
                  ['계속 먹어요', null],
                  ['기간 정하기', form.durationDays ?? 3],
                ].map(([label, value]) => {
                  const selected = periodChosen && (form.durationDays === null) === (value === null);
                  return (
                    <Pressable
                      key={label}
                      onPress={() => {
                        setPeriodChosen(true);
                        update('durationDays', value);
                      }}
                      style={[styles.segmentItem, selected && styles.segmentSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {form.durationDays ? (
              <View style={styles.daysRow}>
                <View style={styles.stepper}>
                  <Pressable
                    onPress={() => {
                      setDaysDraft(null);
                      update('durationDays', Math.max(1, form.durationDays - 1));
                    }}
                    style={styles.stepButton}
                    accessibilityLabel="기간 줄이기"
                  >
                    <Icon name="remove" size={20} color={colors.ink} />
                  </Pressable>
                  <View style={styles.dayInputWrap}>
                    <TextInput
                      style={styles.dayInput}
                      value={daysDraft ?? String(form.durationDays)}
                      onFocus={() => setDaysDraft(String(form.durationDays))}
                      onChangeText={(text) => {
                        const digits = text.replace(/[^0-9]/g, '').slice(0, 3);
                        const n = Number(digits);
                        if (digits && n >= 1) {
                          const days = Math.min(MAX_DAYS, n);
                          setDaysDraft(String(days));
                          update('durationDays', days);
                        } else {
                          // 지우는 중이거나 0: 입력칸만 비우고 기존 기간은 그대로 둠
                          setDaysDraft(digits === '0' ? '' : digits);
                        }
                      }}
                      onBlur={() => setDaysDraft(null)}
                      keyboardType="number-pad"
                      returnKeyType="done"
                      selectTextOnFocus
                      maxLength={3}
                      accessibilityLabel={`복용 기간, 현재 ${form.durationDays}일. 숫자를 눌러 직접 입력`}
                    />
                    <Text style={styles.dayUnit}>일</Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setDaysDraft(null);
                      update('durationDays', Math.min(MAX_DAYS, form.durationDays + 1));
                    }}
                    style={styles.stepButton}
                    accessibilityLabel="기간 늘리기"
                  >
                    <Icon name="add" size={20} color={colors.ink} />
                  </Pressable>
                </View>
                <View style={styles.daysText}>
                  <Text style={styles.daysRange}>
                    {shortDate(startDate)} ~ {shortDate(endDateOf(startDate, form.durationDays))}
                  </Text>
                  <Text style={styles.daysNote}>종료 후 지난 약으로 이동</Text>
                </View>
              </View>
            ) : null}
          </View>
        </Block>
      </Section>

      {/* 음성 안내 (선택) */}
      <Section label="음성 안내">
        <View style={styles.instructions}>
          <TextInput
            style={styles.textarea}
            value={form.instructions}
            onChangeText={(value) => update('instructions', value)}
            placeholder="예: 혈압약이에요. 아침에 물과 함께 드세요."
            placeholderTextColor="#A39A8B"
            multiline
          />
        </View>
      </Section>

      {/* 추가 정보 · 선택: 처음엔 접힘 */}
      <Pressable
        onPress={() => setShowExtra((value) => !value)}
        style={styles.extraToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: showExtra }}
      >
        <Text style={styles.extraToggleText}>추가 정보 · 선택</Text>
        {extraCount > 0 ? <Text style={styles.extraCount}>{extraCount}개 입력됨</Text> : null}
        <View style={styles.flex} />
        <Icon name={showExtra ? 'chevron-up' : 'chevron-down'} size={18} color={colors.sub} />
      </Pressable>
      {showExtra ? (
        <View style={styles.extraBody}>
          <Block>
            <FieldRow
              label="용도"
              value={form.purpose}
              onChangeText={(value) => update('purpose', value)}
              placeholder="예: 고혈압"
            />
            <Divider inset={14} />
            <View style={styles.blockSection}>
              <Text style={styles.longLabel}>살펴볼 증상</Text>
              <TextInput
                style={styles.textarea}
                value={form.watchSymptoms}
                onChangeText={(value) => update('watchSymptoms', value)}
                placeholder="예: 발목 부종, 심한 어지러움"
                placeholderTextColor="#A39A8B"
                multiline
              />
            </View>
            <Divider inset={14} />
            <View style={styles.blockSection}>
              <Text style={styles.longLabel}>보호자 메모</Text>
              <TextInput
                style={styles.textarea}
                value={form.guardianNote}
                onChangeText={(value) => update('guardianNote', value)}
                placeholder="예: 시술·치과 치료 전에는 먹는다고 꼭 말하기"
                placeholderTextColor="#A39A8B"
                multiline
              />
            </View>
            <Divider inset={14} />
            <View style={styles.blockSection}>
              <Text style={styles.longLabel}>다른 이름</Text>
              <TextInput
                style={styles.input}
                value={form.aliases}
                onChangeText={(value) => update('aliases', value)}
                placeholder="약봉투에 다르게 적힌 이름이 있으면"
                placeholderTextColor="#A39A8B"
              />
            </View>
          </Block>
        </View>
      ) : null}

      {ocrLines.length > 0 ? (
        <>
          <Pressable onPress={() => setShowOriginal((value) => !value)} hitSlop={6}>
            <Text style={styles.link}>{showOriginal ? '약봉투 원문 접기' : '약봉투 원문 보기'}</Text>
          </Pressable>
          {showOriginal ? (
            <Block style={styles.sheet}>
              {ocrLines.map((line, index) => (
                <Text key={`${index}-${line}`} style={styles.plain}>
                  {line}
                </Text>
              ))}
            </Block>
          ) : null}
        </>
      ) : null}

      {meta ? (
        <Hint>
          마지막 수정 {meta.by} ·{' '}
          {new Date(meta.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
        </Hint>
      ) : null}
      <Hint>약봉투·약사 설명에 있는 내용만 입력해 주세요.</Hint>
    </Screen>
  );
}

const styles = StyleSheet.create({
  extraToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  extraToggleText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  extraCount: { fontSize: 13, color: colors.sub },
  extraBody: { gap: 10 },
  stepText: { fontSize: 14, color: colors.sub, paddingRight: 14 },
  progress: { flexDirection: 'row', gap: 4 },
  progressCell: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  progressOn: { backgroundColor: colors.action },
  lead: { fontSize: 22, fontWeight: '700', color: colors.ink, lineHeight: 31 },
  twoButtons: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },

  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 60, height: 60, borderRadius: 10, backgroundColor: colors.line },
  photoTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },

  sheet: { padding: 16, gap: 10 },
  sheetLine: { fontSize: 16, lineHeight: 28 },
  plain: { fontSize: 16, color: colors.sub, lineHeight: 26 },
  token: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.actionDark,
    backgroundColor: colors.actionSoft,
    textDecorationLine: 'underline',
  },
  tokenPicked: { color: '#FFFFFF', backgroundColor: colors.action, textDecorationLine: 'none' },

  pickedRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  pickedBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  pickedLabel: { fontSize: 15, color: colors.sub },
  pickedValue: { fontSize: 15, fontWeight: '700', color: colors.ink },
  pickedEmpty: { color: '#A39A8B', fontWeight: '400' },

  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  previewSlot: { fontSize: 14, fontWeight: '700' },
  previewName: { fontSize: 25, lineHeight: 33 },
  previewSub: { fontSize: 15, color: colors.sub },

  fieldRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 52 },
  fieldLabel: { width: 96, flexShrink: 0, fontSize: 15, color: colors.sub },
  required: { color: colors.danger },
  fieldInput: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '600', color: colors.ink, paddingVertical: 12 },
  blockSection: { paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  blockHead: { flexDirection: 'row', justifyContent: 'space-between' },
  auto: { fontSize: 14, fontWeight: '700', color: colors.action },
  slotGrid: { flexDirection: 'row', gap: 6 },
  slotButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotSelected: { backgroundColor: colors.action, borderColor: colors.action },
  slotText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  slotTextSelected: { color: '#FFFFFF', fontWeight: '700' },
  mealRow: { flexDirection: 'row', alignItems: 'center' },
  mealLabel: { width: 82, flexShrink: 0 },
  segment: { flex: 1, flexDirection: 'row', backgroundColor: colors.neutralSoft, borderRadius: 10, padding: 3 },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segmentSelected: { backgroundColor: colors.surface },
  segmentText: { fontSize: 14, fontWeight: '600', color: colors.sub },
  segmentTextSelected: { color: colors.ink, fontWeight: '700' },

  daysRow: { gap: 8, alignItems: 'flex-start' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  stepButton: { width: 44, height: 42, alignItems: 'center', justifyContent: 'center' },
  dayStepText: { minWidth: 48, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.ink },
  dayInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 4,
    paddingHorizontal: 8,
    minHeight: 40,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  dayInput: { width: 48, paddingVertical: 4, paddingHorizontal: 0, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.ink },
  dayUnit: { fontSize: 16, fontWeight: '700', color: colors.ink },
  daysText: { gap: 2 },
  daysRange: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 20 },
  daysNote: { fontSize: 13, color: colors.sub, lineHeight: 18 },
  instructions: { gap: 6 },
  longLabel: { fontSize: 15, color: colors.sub },
  textarea: {
    minHeight: 78,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
    textAlignVertical: 'top',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  link: { fontSize: 15, fontWeight: '700', color: colors.action, paddingVertical: 2 },
});
