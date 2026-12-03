// src/ocr/extractMedicationCandidates.js
//
// OCR 글자에서 "후보"만 찾아 주는 함수입니다.
// - 후보를 찾아 보여주기만 하고, 어느 약의 정보인지 자동으로 연결하지 않습니다.
// - 최종 입력은 보호자가 후보를 눌러 선택하거나 직접 고칩니다.

export function extractMedicationCandidates(ocrText = '') {
  const result = {
    name: [],
    strength: [],
    dose: [],
    frequency: [],
    timing: [],
    days: [], // 복용 기간: "3일분", "총 7일분" (보호자가 고르면 복용 기간으로 옮김)
  };

  // 중복 후보 제거
  const add = (key, raw, source) => {
    const value = raw.replace(/\s+/g, ' ').trim();

    if (value && !result[key].some((item) => item.value === value)) {
      result[key].push({ value, source });
    }
  };

  const lines = splitOcrLines(ocrText);

  for (const line of lines) {
    // 함량: 10mg, 5 mg, 0.5g 등
    const strengthRx = /\d+(?:\.\d+)?\s*(?:mcg|mg|µg|μg|g)(?![A-Za-z])/gi;

    // 1회 복용량: 1회 1정, 1회 2포 등
    const doseRx = /1\s*회\s*\d+(?:\.\d+)?\s*(?:정|캡슐|포)(?![가-힣A-Za-z0-9])/g;

    // 복용 횟수: 1일 2회, 하루 3회 등
    const frequencyRx = /(?:1\s*일|하루)\s*\d+\s*회/g;

    // 복용 시점: 아침 저녁 식후 등
    const timingRx = /(?:아침|점심|저녁|취침|식전|식후|식간|공복)(?:[\s,·/]+(?:아침|점심|저녁|취침|식전|식후|식간|공복))*/g;

    for (const value of line.match(strengthRx) || []) {
      add('strength', value, line);
    }

    for (const value of line.match(doseRx) || []) {
      add('dose', value, line);
    }

    // 띄어쓰기로 따로 떨어진 "1정", "2포" 등 (줄 끝·중간·줄 전체 모두)
    // 예: "가상약 A정 10mg 1정", "타이레놀정 500mg 1정 1일 3회"
    // 약 이름과 같은 줄에 있어도 찾습니다.
    // ("1회 1정"처럼 위에서 이미 찾은 줄은 중복 후보를 만들지 않도록 건너뜁니다.)
    const standaloneDoseRx = /(^|\s)(\d+(?:\.\d+)?\s*(?:정|캡슐|포))(?=\s|$)/g;
    if (!doseRx.test(line)) {
      for (const match of line.matchAll(standaloneDoseRx)) {
        add('dose', match[2], line);
      }
    }
    doseRx.lastIndex = 0; // g 플래그 정규식은 test() 후 위치를 기억하므로 초기화

    for (const value of line.match(frequencyRx) || []) {
      add('frequency', value, line);
    }

    for (const value of line.match(timingRx) || []) {
      add('timing', value, line);
    }

    // 복용 기간: 3일분, 총 7일분, 5일치
    const daysRx = /(?:총\s*)?\d{1,3}\s*일\s*(?:분|치)/g;
    for (const value of line.match(daysRx) || []) {
      add('days', value, line);
    }

    // 약 이름 추정 후보: 위 패턴을 지우고 남은 부분이 "~정, ~캡슐…"로 끝나면 후보
    const possibleName = line
      .replace(strengthRx, ' ')
      .replace(doseRx, ' ')
      .replace(standaloneDoseRx, ' ')
      .replace(frequencyRx, ' ')
      .replace(timingRx, ' ')
      .replace(/(?:총\s*)?\d{1,3}\s*일\s*(?:분|치)/g, ' ')
      .replace(/^(?:약품명|약명|약 이름)\s*[:：]\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();

    const namePattern = /^[가-힣A-Za-z][가-힣A-Za-z0-9().\-\s]{0,45}(?:정|캡슐|시럽|산|액|연고|점안액|현탁액)$/;

    if (namePattern.test(possibleName) && !/(복용|주의|하루|총량|용법)/.test(possibleName)) {
      add('name', possibleName, line);
    }
  }

  return result;
}

// OCR 글자를 줄 단위 배열로 나눕니다. (빈 줄 제외)
export function splitOcrLines(ocrText = '') {
  return String(ocrText)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
