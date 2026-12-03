// src/components/SpeechButton.js
//
// 보호자가 등록한 안내 문장을 한국어로 읽어 주는 버튼 (보조 버튼 스타일).
//  - 누르면 읽기 시작, 읽는 중에 다시 누르면 멈춤
//  - 다른 화면으로 가면 자동으로 멈춤

import { useEffect, useState } from 'react';
import * as Speech from 'expo-speech';
import { Button } from './ui';

export default function SpeechButton({ text, size = 'lg', label = '안내 듣기', style }) {
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(
    () => () => {
      Speech.stop();
    },
    []
  );

  const disabled = !text || text.trim() === '';

  const handlePress = () => {
    if (isSpeaking) {
      Speech.stop();
      setIsSpeaking(false);
      return;
    }
    Speech.stop();
    Speech.speak(text, {
      language: 'ko-KR',
      rate: 0.9,
      onStart: () => setIsSpeaking(true),
      onDone: () => setIsSpeaking(false),
      onStopped: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  return (
    <Button
      title={isSpeaking ? '멈추기' : label}
      icon={isSpeaking ? 'stop-circle-outline' : 'volume-high-outline'}
      variant="secondary"
      size={size}
      onPress={handlePress}
      disabled={disabled}
      style={style}
    />
  );
}
