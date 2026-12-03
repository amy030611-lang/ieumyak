// src/data/medication.js
//
// 약 정보를 화면·음성에 보여 줄 문장으로 바꾸는 함수들입니다.
// 모두 "보호자가 등록한 값"만 사용합니다. (앱이 복용법을 만들어 내지 않음)
//
// 약 등록 항목
//   필수: 약 이름, 복용 시간대
//   권장: 함량, 1회 복용량, 음성 안내 문구
//   선택: 식전/식후, 복용 기간, 인식용 별칭
//   "복용 횟수"는 시간대 개수로 자동 계산합니다.
//   (자유 입력 frequency/timing 필드를 가진 이전 형식 데이터도 그대로 보여 줍니다)

import { frequencyText, slotLabel, sortSlots } from './slots';

export const MEAL_TIMINGS = ['식전', '식후', '상관없음'];

export function slotsText(medication, separator = ' · ') {
  return sortSlots(medication.slots ?? [])
    .map(slotLabel)
    .join(separator);
}

// 식전/식후 선택값, 없으면 이전 형식의 복용 시점 글자
export function mealText(medication) {
  if (medication.mealTiming && medication.mealTiming !== '상관없음') return medication.mealTiming;
  return medication.timing ?? '';
}

// 카드에 쓰는 한 줄 요약. 예: "5mg · 1회 1정 · 식후"
export function shortLine(medication) {
  return [medication.strength, medication.dose ? `1회 ${medication.dose}` : '', mealText(medication)].filter(Boolean).join(' · ');
}

// 횟수: 시간대가 있으면 자동 계산, 없으면 이전 형식의 입력값
export function frequencyOf(medication) {
  return frequencyText(medication.slots ?? []) || medication.frequency || '';
}

// 음성으로 읽을 문장 (보호자 등록 값만 조립)
export function buildSpeechText(medication) {
  if (!medication) return '';
  const parts = [medication.name];
  if (medication.strength) parts.push(medication.strength);
  const slots = slotsText(medication, ', ');
  if (slots) parts.push(`${slots}, 하루 ${(medication.slots ?? []).length}번 드세요`);
  if (medication.dose) parts.push(`한 번에 ${medication.dose}`);
  const meal = mealText(medication);
  if (meal) parts.push(meal);
  if (medication.instructions) parts.push(medication.instructions);
  return parts.join('. ');
}

// 복약 기록에 함께 저장하는 "그때의 약 정보" (나중에 약 정보가 바뀌어도 기록은 그대로)
export function medicationSnapshot(medication) {
  return {
    name: medication.name ?? '',
    strength: medication.strength ?? '',
    dose: medication.dose ?? '',
  };
}

/**
 * 약봉투 OCR의 "복용 시점" 후보(예: "아침 저녁 식후")에서
 * 같은 이름의 버튼만 골라 줍니다. (보호자가 화면에서 다시 확인)
 * "식후"를 시각으로 바꾸는 등 추측은 하지 않습니다.
 */
export function slotsAndMealFromText(text = '') {
  const slots = [];
  if (text.includes('아침')) slots.push('morning');
  if (text.includes('점심')) slots.push('lunch');
  if (text.includes('저녁')) slots.push('evening');
  if (text.includes('취침') || text.includes('자기 전') || text.includes('자기전')) slots.push('bedtime');
  let mealTiming = null;
  if (text.includes('식후')) mealTiming = '식후';
  else if (text.includes('식전')) mealTiming = '식전';
  return { slots, mealTiming };
}

// 시간대 하나에 먹는 약 여러 개를 한 번에 읽어 줄 문장 (보호자 등록 값만 사용)
export function buildSlotSpeechText(slotName, medications) {
  if (!medications || medications.length === 0) return '';
  const intro = `${slotName} 약은 ${medications.length}가지예요.`;
  const each = medications.map((medication) => {
    const parts = [medication.name];
    if (medication.dose) parts.push(`${medication.dose}`);
    const meal = mealText(medication);
    if (meal) parts.push(meal);
    if (medication.instructions) parts.push(medication.instructions);
    return parts.join(', ');
  });
  return [intro, ...each].join(' ');
}
