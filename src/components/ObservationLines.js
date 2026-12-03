// src/components/ObservationLines.js
//
// 인수인계에 담긴 "약 관련 살펴본 것"을 보여 줍니다.
//   확인 요청: 종류 · 약 이름 · 요청 내용 (처리 상태는 살펴볼 요청에서. 예전 기록은 종류 없이 "확인 요청")
//   이상 없었어요: 약 이름들     (한 줄로 짧게)

import { StyleSheet, Text, View } from 'react-native';
import { Icon } from './ui';
import { colors } from '../theme';
import { splitObservations } from '../data/handoff';
import { KIND_LABEL } from '../data/requests';

export default function ObservationLines({ handoff, compact = false }) {
  const { check, ok } = splitObservations(handoff);
  if (check.length === 0 && ok.length === 0) return null;

  return (
    <View style={styles.box}>
      {check.map((item) => (
        <View key={item.medicationId} style={styles.checkRow}>
          <Icon name="alert-circle" size={compact ? 14 : 17} color={colors.warning} />
          <Text style={[styles.checkText, compact && styles.small]}>
            {item.requestKind ? `${KIND_LABEL[item.requestKind]} 요청` : '살펴볼 요청'} · {item.name}
            {item.note ? ` — ${item.note}` : ''}
          </Text>
        </View>
      ))}
      {ok.length > 0 ? (
        <Text style={[styles.okText, compact && styles.small]} numberOfLines={compact ? 1 : undefined}>
          이상 없었어요 · {ok.join(', ')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 4 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  checkText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.warningInk, lineHeight: 21 },
  okText: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  small: { fontSize: 13, lineHeight: 18 },
});
