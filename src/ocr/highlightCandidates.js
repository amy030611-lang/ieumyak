// src/ocr/highlightCandidates.js
//
// 약 등록 첫 화면(1/2)에서 "약봉투 원문 위에 밑줄"을 긋기 위한 함수입니다.
// OCR 한 줄을 [그냥 글자] [후보 글자] [그냥 글자] ... 조각으로 나눕니다.
// 후보는 extractMedicationCandidates 결과를 그대로 쓰고, 새로 만들어 내지 않습니다.
//
// 예) "솔바람정 5mg 1정"
//  → [{text:'솔바람정', field:'name'}, {text:' '}, {text:'5mg', field:'strength'}, {text:' '}, {text:'1정', field:'dose'}]

const FIELDS = ['name', 'strength', 'dose', 'timing', 'days'];

// "1정"을 찾을 때 "21정"의 일부를 잘못 고르지 않도록, 바로 앞 글자가 숫자·점이면 건너뜀
function findWithBoundary(line, value) {
  let from = 0;
  while (from <= line.length) {
    const index = line.indexOf(value, from);
    if (index < 0) return -1;
    const before = index > 0 ? line[index - 1] : '';
    if (!/[0-9.]/.test(before)) return index;
    from = index + 1;
  }
  return -1;
}

export function splitLineIntoSegments(line, candidates) {
  const marks = [];
  for (const field of FIELDS) {
    for (const candidate of candidates[field] ?? []) {
      // 같은 값(예: "1정")이 여러 줄에 있으면 후보 목록에는 한 번만 들어 있으므로, 모든 줄에서 찾음
      const start = findWithBoundary(line, candidate.value);
      if (start >= 0) marks.push({ start, end: start + candidate.value.length, field, value: candidate.value });
    }
  }

  // 앞에서부터, 겹치면 먼저 시작하고 더 긴 것을 남김
  marks.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const chosen = [];
  let lastEnd = -1;
  for (const mark of marks) {
    if (mark.start >= lastEnd) {
      chosen.push(mark);
      lastEnd = mark.end;
    }
  }

  const segments = [];
  let position = 0;
  for (const mark of chosen) {
    if (mark.start > position) segments.push({ text: line.slice(position, mark.start) });
    segments.push({ text: line.slice(mark.start, mark.end), field: mark.field, value: mark.value });
    position = mark.end;
  }
  if (position < line.length) segments.push({ text: line.slice(position) });
  return segments;
}

// 원문에서 위치를 못 찾은 후보 (띄어쓰기 차이 등) → 원문 아래에 따로 보여 주기
export function unplacedCandidates(lines, candidates) {
  const result = [];
  for (const field of FIELDS) {
    for (const candidate of candidates[field] ?? []) {
      if (!lines.some((line) => findWithBoundary(line, candidate.value) >= 0)) {
        result.push({ field, value: candidate.value });
      }
    }
  }
  return result;
}
