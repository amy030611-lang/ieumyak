// src/data/labelCompare.js
//
// 약봉투 비교 카드용 계산
//   약 등록 1단계에서 "약봉투에서 고른 글자"와 2단계의 "저장될 내용"을 항목마다 비교합니다.
//     same   : 약봉투에서 고른 그대로
//     edited : 약봉투에서 골랐지만 보호자가 고쳐서 저장
//     manual : 약봉투에서 고르지 않고 직접 입력
//     empty  : 비어 있음 (필수 항목이면 required: true)
//     added  : 약봉투 글자에서 확인된 부분은 같고, 보호자가 원문에 없는 내용을 더함 (예: 원문에 없는 "식후")
//   앱이 맞고 틀림을 판정하지 않고, "무엇이 바뀌었는지"만 보여 줍니다.

import { SLOTS, slotLabel, sortSlots } from './slots';
import { slotsAndMealFromText } from './medication';
import { daysFromText } from './period';

const squash = (text) =>
  String(text ?? '')
    .replace(/\s+/g, '')
    .toLowerCase();

function textRow(key, label, picked, final, required = false) {
  const hasPicked = Boolean(picked);
  const hasFinal = Boolean(String(final ?? '').trim());
  let state;
  if (!hasFinal) state = 'empty';
  else if (!hasPicked) state = 'manual';
  else state = squash(picked) === squash(final) ? 'same' : 'edited';
  return { key, label, picked: picked || '', final: hasFinal ? String(final).trim() : '', state, required };
}

/**
 * @param picks  { name, strength, dose, timing, days } 1단계에서 누른 글자 (없으면 null)
 * @param data   formToMedication() 결과
 */
export function buildLabelComparison(picks, data) {
  const slotText = [
    sortSlots(data.slots ?? [])
      .map(slotLabel)
      .join(' · '),
    data.mealTiming,
  ]
    .filter(Boolean)
    .join(' · ');

  // 시간대: 고른 글자에서 읽은 시간대·식사와 저장될 값이 같은지
  let timing;
  if (!slotText)
    timing = { key: 'timing', label: '시간대', picked: picks.timing || '', final: '', state: 'empty', required: true };
  else if (!picks.timing)
    timing = { key: 'timing', label: '시간대', picked: '', final: slotText, state: 'manual', required: true };
  else {
    const fromLabel = slotsAndMealFromText(picks.timing);
    const sameSlots =
      fromLabel.slots.length > 0 &&
      SLOTS.every((slot) => fromLabel.slots.includes(slot.key) === (data.slots ?? []).includes(slot.key));
    // 식사 관계: 원문에 없는데 보호자가 고른 것은 "같음"이 아니라 "추가"로 구분 (앱이 복용 조건을 정하지 않음)
    const labelMeal = fromLabel.mealTiming ?? null;
    const finalMeal = data.mealTiming && data.mealTiming !== '상관없음' ? data.mealTiming : null;
    let state;
    if (!sameSlots || (labelMeal && labelMeal !== finalMeal)) state = 'edited';
    else if (!labelMeal && finalMeal) state = 'added';
    else state = 'same';
    timing = {
      key: 'timing',
      label: '시간대',
      picked: picks.timing,
      final: slotText,
      state,
      required: true,
      added: state === 'added' ? finalMeal : null,
    };
  }

  // 복용 기간: "총 3일분" → 3일
  const finalDays = data.durationDays ? `${data.durationDays}일` : '';
  let days;
  if (!picks.days)
    days = {
      key: 'days',
      label: '복용 기간',
      picked: '',
      final: finalDays || '계속 먹는 약',
      state: finalDays ? 'manual' : 'empty',
      required: false,
    };
  else
    days = {
      key: 'days',
      label: '복용 기간',
      picked: picks.days,
      final: finalDays || '계속 먹는 약',
      state: daysFromText(picks.days) === data.durationDays ? 'same' : 'edited',
      required: false,
    };
  if (!picks.days && !finalDays) days.state = 'none'; // 기간 없는 약: 비교할 것 없음

  return [
    textRow('name', '약 이름', picks.name, data.name, true),
    textRow('strength', '함량', picks.strength, data.strength),
    textRow('dose', '1회 복용량', picks.dose, data.dose),
    timing,
    days,
  ];
}

export function countComparison(rows) {
  const counts = { same: 0, edited: 0, manual: 0, empty: 0, added: 0 };
  for (const row of rows) if (counts[row.state] !== undefined) counts[row.state] += 1;
  return counts;
}
