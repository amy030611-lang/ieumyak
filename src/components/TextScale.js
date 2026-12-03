// src/components/TextScale.js
//
// 어르신 화면 글자 크기 (보호자가 설정: 보통 / 크게 / 아주 크게)
//  - App.js 가 "어르신으로 사용 중일 때만" 배율을 넣고, 보호자 화면은 항상 1배입니다.
//  - 각 화면은 StyleSheet 를 그대로 두고 useScaledStyles(baseStyles) 로 글자 크기·줄 간격만 키웁니다.

import { createContext, useContext, useMemo } from 'react';

export const TEXT_SCALES = [
  { value: 1, label: '보통' },
  { value: 1.15, label: '크게' },
  { value: 1.3, label: '아주 크게' },
];

const TextScaleContext = createContext(1);

export const TextScaleProvider = TextScaleContext.Provider;

export function useTextScale() {
  return useContext(TextScaleContext);
}

export function scaleStyles(styles, scale) {
  if (!scale || scale === 1) return styles;
  const result = {};
  for (const [key, style] of Object.entries(styles)) {
    const next = { ...style };
    if (typeof next.fontSize === 'number') next.fontSize = Math.round(next.fontSize * scale);
    if (typeof next.lineHeight === 'number') next.lineHeight = Math.round(next.lineHeight * scale);
    result[key] = next;
  }
  return result;
}

export function useScaledStyles(styles) {
  const scale = useTextScale();
  return useMemo(() => scaleStyles(styles, scale), [styles, scale]);
}
