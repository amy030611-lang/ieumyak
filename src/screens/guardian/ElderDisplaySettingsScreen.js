// src/screens/guardian/ElderDisplaySettingsScreen.js
//
// 어르신 화면 글자 크기 (보호자가 설정)
//  - 보통 / 크게 / 아주 크게 중에서 고르면 어르신으로 쓰는 모든 폰에 바로 반영됩니다.
//  - 보호자 화면 글자 크기는 바뀌지 않습니다.
//  - 고르는 동안 아래 미리보기가 그 크기로 바뀝니다.

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Block, Button, Icon, Screen, Section, MedName } from '../../components/ui';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import { TEXT_SCALES, TextScaleProvider, useScaledStyles } from '../../components/TextScale';
import { colors, slotColors, type } from '../../theme';
import { saveDisplaySettings, subscribeDisplaySettings } from '../../data/store';

// 어르신 홈의 "지금 드실 약" 카드를 작게 흉내 낸 미리보기
function Preview() {
  const styles = useScaledStyles(previewBase);
  return (
    <Block style={styles.card}>
      <Text style={[styles.label, { color: slotColors.morning.text }]}>지금 · 아침 약</Text>
      <MedName style={styles.name}>암로디핀정</MedName>
      <Text style={styles.sub}>1정 · 아침</Text>
      <Button title="아침 약 다 먹었어요" size="xl" onPress={() => {}} />
    </Block>
  );
}

export default function ElderDisplaySettingsScreen({ user, goBack }) {
  const [saved, setSaved] = useState(null);
  const [scale, setScale] = useState(1);
  const save = useSaveStatus();
  const loaded = useRef(false);

  useEffect(
    () =>
      subscribeDisplaySettings((item) => {
        const value = item?.elderTextScale ?? 1;
        setSaved(value);
        if (!loaded.current) {
          loaded.current = true; // 처음 한 번만 화면 값으로 (고르는 중인 값을 덮어쓰지 않도록)
          setScale(value);
        }
      }),
    []
  );

  const changed = saved !== null && scale !== saved;

  return (
    <Screen
      title="어르신 화면 글자 크기"
      onBack={goBack}
      footer={
        <>
          <SaveStatus state={save.state} onRetry={save.retry} />
          <Button
            title={save.busy ? '저장 중…' : '저장'}
            onPress={() => save.run(() => saveDisplaySettings({ elderTextScale: scale }, user.name), { canQueue: true })}
            disabled={save.busy || !changed}
          />
        </>
      }
    >
      <Block>
        {TEXT_SCALES.map((option, index) => {
          const selected = option.value === scale;
          return (
            <Pressable
              key={option.value}
              onPress={() => setScale(option.value)}
              style={({ pressed }) => [styles.option, index > 0 && styles.optionBorder, pressed && styles.pressed]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.optionText, { fontSize: Math.round(17 * option.value) }]}>{option.label}</Text>
              {option.value === saved ? <Text style={styles.current}>지금 설정</Text> : null}
              <View style={[styles.radio, selected && styles.radioOn]}>
                {selected ? <Icon name="checkmark" size={16} color="#FFFFFF" /> : null}
              </View>
            </Pressable>
          );
        })}
      </Block>

      <Section label="미리보기">
        <TextScaleProvider value={scale}>
          <Preview />
        </TextScaleProvider>
      </Section>
    </Screen>
  );
}

const previewBase = StyleSheet.create({
  card: { padding: 18, gap: 8 },
  label: { fontSize: 16, fontWeight: '700' },
  name: { fontSize: type.elderMed, lineHeight: 36 },
  sub: { fontSize: 16, color: colors.sub, marginBottom: 6 },
});

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 58 },
  optionBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  pressed: { backgroundColor: colors.pressed },
  optionText: { flex: 1, fontWeight: '700', color: colors.ink },
  current: { fontSize: 13, color: colors.sub },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: colors.action, borderColor: colors.action },
});
