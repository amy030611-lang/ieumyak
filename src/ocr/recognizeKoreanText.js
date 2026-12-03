// src/ocr/recognizeKoreanText.js
//
// 한글 OCR을 실행하는 유일한 파일입니다.
// (OCR 라이브러리를 바꿔야 하면 이 파일만 고치면 됩니다.)
//
// - 사진은 기기 안에서만 처리하고, 서버로 보내지 않습니다.
// - ML Kit는 신뢰도(confidence) 값을 주지 않으므로, 정확도 점수를 만들지 않습니다.
//
// ⚠️ 주의: 이 함수는 "문자열"이 아니라 "객체"를 돌려줍니다.
//    글자만 필요하면 result.fullText 또는 result.lines 를 쓰세요.

import TextRecognition, { TextRecognitionScript } from '@react-native-ml-kit/text-recognition';

/**
 * @param {string} imageUri 사진 파일 주소 (file://...)
 * @returns {Promise<{ fullText: string, lines: string[], elapsedMs: number }>}
 */
export async function recognizeKoreanText(imageUri) {
  if (!imageUri) {
    throw new Error('사진 주소가 비어 있습니다.');
  }

  const startedAt = Date.now();

  // KOREAN 을 꼭 지정해야 한글 모델이 쓰입니다.
  const result = await TextRecognition.recognize(imageUri, TextRecognitionScript.KOREAN);

  // blocks → lines 순서로 줄 단위 글자를 모읍니다.
  const lines = [];
  for (const block of result.blocks ?? []) {
    for (const line of block.lines ?? []) {
      const text = (line.text ?? '').trim();
      if (text) {
        lines.push(text);
      }
    }
  }

  return {
    fullText: result.text ?? '',
    lines,
    elapsedMs: Date.now() - startedAt,
  };
}
