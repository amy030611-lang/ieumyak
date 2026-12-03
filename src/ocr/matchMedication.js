// src/ocr/matchMedication.js
//
// OCR로 읽은 글자와 "등록된 약 목록"을 비교합니다.
//
// 안전 원칙
//  - 문자열이 조금 비슷하다는 이유만으로 자동 일치시키지 않습니다.
//  - 정규화한 약 이름이 "명확하게 일치"하는 후보만 돌려줍니다.
//  - 같은 이름의 약에 함량이 여러 개면, 사용자에게 고르게 합니다.
//  - 하나도 못 찾으면 비워서 돌려주고, 화면이 "직접 선택" 안내를 보여줍니다.

import { dateKeyOf, isCurrentOn } from '../data/period';
// 띄어쓰기, 괄호, 쉼표 등을 없애고 소문자로 바꾼 "비교용 키"
function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[(),./·\-]/g, '');
}

/**
 * @param {string[]} ocrLines OCR이 읽은 줄 목록
 * @param {Array} medications  등록된 약 목록 (store.js 의 구조)
 * @returns {{
 *   matched: Array,            // 이름이 정확히 일치한 약들
 *   strengthMismatch: Array,   // 이름은 맞는데 OCR에서 읽힌 함량이 등록값과 다른 경우
 *   recognizedText: string,    // 참고용 (디버그)
 * }}
 */
export function matchMedication(ocrLines, medications) {
  const today = dateKeyOf(new Date());
  const activeList = medications.filter((medication) => isCurrentOn(medication, today));

  // 한 줄에 여러 글자가 섞여 있을 수 있으므로, 줄 전체 + 각 줄을 다 비교에 사용
  const joined = ocrLines.join(' ');
  const normalizedJoined = normalize(joined);
  const normalizedLines = ocrLines.map(normalize);

  const matched = [];
  const strengthMismatch = [];

  for (const medication of activeList) {
    // 이름 또는 별칭 중 하나라도 OCR 글자 안에 그대로 들어 있어야 함
    const needles = [medication.name, ...(medication.aliases ?? [])].filter(Boolean).map(normalize);

    const nameHit = needles.some(
      (needle) =>
        needle.length >= 2 && // 한 글자짜리 별칭은 오인식 위험이 커서 제외
        (normalizedJoined.includes(needle) || normalizedLines.some((line) => line.includes(needle)))
    );

    if (!nameHit) continue;

    // 함량 확인: 등록된 함량이 있는 경우에만 검사
    if (medication.strength) {
      const normalizedStrength = normalize(medication.strength);
      const strengthHit =
        normalizedJoined.includes(normalizedStrength) || normalizedLines.some((line) => line.includes(normalizedStrength));

      if (!strengthHit) {
        // 이름은 같은데 함량이 다른 약(예: 노바스크 5mg vs 10mg)이 있을 수 있으므로,
        // 사용자에게 "읽은 함량과 등록 함량이 다릅니다"라고 보여 줄 목록에 넣습니다.
        strengthMismatch.push(medication);
        continue;
      }
    }

    matched.push(medication);
  }

  return {
    matched,
    strengthMismatch,
    recognizedText: joined,
  };
}
