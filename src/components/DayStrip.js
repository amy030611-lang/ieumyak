// src/components/DayStrip.js
//
// 어르신 홈 "오늘 하루": 아침·점심·저녁·자기 전 네 칸 (2×2 큰 버튼)
//   칸마다 기록 상태를 한 단어로만 보여 주고, 누르면 그 시간대 화면(약 목록·하나씩 기록)으로 갑니다.
//   약 목록은 시간대 화면에만 있어서 홈의 "지금 약" 카드와 겹치지 않습니다.
//
//   칸에는 서로 다른 두 가지를 따로 보여 줍니다. (윗줄: 시간대 이름 + 지금/예정, 아랫줄: 기록 상태)
//     기록 상태 (크게) : 기록 전 / 2/4 기록 / ✓ 4/4 기록
//     시간 상태 (작게) : 지금 / 예정        (지난 시간대는 표시 없음)
//   예) 자기 전 약을 이미 기록했어도 지금이 자기 전이면 "✓ 1/1 기록" + "지금"
//   "기록 전"은 기록이 없다는 뜻일 뿐, "안 드셨어요"라고 단정하지 않습니다.
//   시간대는 색으로 나누지 않고 모두 같은 칸입니다.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './ui';
import { useScaledStyles } from './TextScale';
import { colors } from '../theme';
import { SLOTS } from '../data/slots';

export function dayState(slot) {
  if (!slot) return { kind: 'none', text: '약 없음', time: null };
  const time = slot.phase === 'now' ? '지금' : slot.phase === 'future' ? '예정' : null;
  if (slot.done === 0) return { kind: 'before', text: '기록 전', time };
  if (slot.done < slot.total) return { kind: 'partial', text: `${slot.done}/${slot.total} 기록`, time };
  return { kind: 'done', text: `${slot.done}/${slot.total} 기록`, time };
}

export default function DayStrip({ slots, onOpenSlot }) {
  const styles = useScaledStyles(baseStyles);
  const byKey = Object.fromEntries(slots.map((slot) => [slot.slotKey, slot]));

  return (
    <View style={styles.grid}>
      {SLOTS.map((slot) => {
        const data = byKey[slot.key];
        const state = dayState(data);
        const isNow = data?.phase === 'now';
        return (
          <Pressable
            key={slot.key}
            disabled={!data}
            onPress={() => onOpenSlot(slot.key)}
            style={({ pressed }) => [styles.cell, isNow && styles.cellNow, !data && styles.cellEmpty, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !data }}
            accessibilityLabel={`${slot.label} ${state.text}${state.time ? `, ${state.time}` : ''}${data ? ', 눌러서 약 보기' : ''}`}
          >
            <View style={styles.top}>
              <Text style={[styles.label, !data && styles.muted]}>{slot.label}</Text>
              {state.time ? (
                <View style={[styles.tag, state.time === '지금' && styles.tagNow]}>
                  <Text style={[styles.tagText, state.time === '지금' && styles.tagTextNow]}>{state.time}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.stateBox}>
              {state.kind === 'done' ? <Icon name="checkmark-circle" size={18} color={colors.action} /> : null}
              <Text
                style={[
                  styles.state,
                  (state.kind === 'done' || state.kind === 'partial') && styles.stateDone,
                  state.kind === 'none' && styles.muted,
                ]}
              >
                {state.text}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 76,
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  cellNow: { backgroundColor: colors.sageSoft, borderColor: colors.sage },
  cellEmpty: { opacity: 0.55 },
  pressed: { backgroundColor: colors.pressed },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' },
  label: { fontSize: 18, fontWeight: '700', color: colors.ink },
  tag: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, borderWidth: 1, borderColor: colors.rule },
  tagNow: { backgroundColor: colors.action, borderColor: colors.action },
  tagText: { fontSize: 12, fontWeight: '700', color: colors.sub },
  tagTextNow: { color: '#FFFFFF' },
  stateBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  state: { fontSize: 16, fontWeight: '600', color: colors.sub },
  stateDone: { color: colors.actionDark, fontWeight: '700' },
  muted: { color: colors.sub },
});
