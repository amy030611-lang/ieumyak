// src/components/DoseRow.js
//
// 어르신 화면의 "약 하나 × 시간대 하나" 한 줄
//   기록 전:  약 이름 (명조)  1정
//             [듣기]  [먹었어요]
//   기록 후:  ● 08:12 기록했어요      잘못 눌렀어요
//             (동기화 대기 중이면 점선 표식)
// 시간대 화면, 약 상세 화면에서 같이 씁니다.

import { Alert, StyleSheet, Text, View } from 'react-native';
import { Button, StatusMark, MedName } from './ui';
import SpeechButton from './SpeechButton';
import SaveStatus, { useSaveStatus } from './SaveStatus';
import { colors, slotColors, type } from '../theme';
import { STATUS, elderStatusText, markKind, normalizeStatus, recordTimeText, slotLabel } from '../data/slots';
import { buildSpeechText, shortLine } from '../data/medication';
import { recordDose, updateDoseStatus } from '../data/store';
import { useScaledStyles } from './TextScale';

function formatTime(ms) {
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

// title: 화면에 보일 제목 (기본값: 약 이름). 기록에는 항상 실제 약 정보가 저장됩니다.
// slotHeading: 약 상세 화면처럼 제목이 "시간대"일 때 → 약 이름보다 작은 색 라벨로 표시
export default function DoseRow({
  medication,
  slotKey,
  log,
  corrected,
  user,
  title,
  showSubline = true,
  showSpeech = true,
  slotHeading = false,
}) {
  const styles = useScaledStyles(baseStyles);
  const save = useSaveStatus();
  const kind = markKind(log);
  const status = log ? normalizeStatus(log.status) : null;
  const what = slotKey ? `${slotLabel(slotKey)} ${medication.name}` : medication.name;

  const handleTake = () => {
    Alert.alert('약을 드셨나요?', `${what}을(를) 드셨다고 기록할게요.`, [
      { text: '아직이요', style: 'cancel' },
      {
        text: '네, 먹었어요',
        onPress: () => save.run(() => recordDose({ medication, slot: slotKey, status: STATUS.SELF }, user)),
      },
    ]);
  };

  const handleUndo = () => {
    Alert.alert('잘못 누르셨나요?', '기록은 지워지지 않고, 잘못 눌렀다는 이력이 남아요.', [
      { text: '아니요', style: 'cancel' },
      { text: '네, 고칠게요', onPress: () => save.run(() => updateDoseStatus(log.id, STATUS.CANCELLED, user)) },
    ]);
  };

  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <View style={styles.info}>
          {slotHeading && slotKey ? (
            <View style={styles.slotHead}>
              <View style={[styles.slotDot, { backgroundColor: slotColors[slotKey].dot }]} />
              <Text style={[styles.slotText, { color: slotColors[slotKey].text }]}>{title}</Text>
            </View>
          ) : (
            <MedName style={styles.name}>{title ?? medication.name}</MedName>
          )}
          {showSubline && shortLine(medication) ? <Text style={styles.sub}>{shortLine(medication)}</Text> : null}
        </View>
        {!log && medication.dose && !showSubline ? <Text style={styles.dose}>{medication.dose}</Text> : null}
      </View>

      {log ? (
        <View style={styles.doneRow}>
          <StatusMark kind={kind} size={16} />
          <Text style={[styles.doneText, kind === 'pending' && styles.pendingText]}>
            {recordTimeText(log, formatTime)}
            {'\n'}
            {kind === 'pending' ? '동기화 대기 중' : elderStatusText(status)}
          </Text>
          {status === STATUS.SELF && !log._pending ? (
            <Button title="잘못 눌렀어요" variant="text" size="sm" onPress={handleUndo} disabled={save.busy} />
          ) : null}
        </View>
      ) : (
        <View style={styles.actions}>
          {showSpeech ? (
            <View style={styles.flex}>
              <SpeechButton text={buildSpeechText(medication)} size="lg" label="듣기" />
            </View>
          ) : null}
          <View style={styles.flex}>
            <Button title={save.busy ? '저장 중…' : '먹었어요'} size="lg" onPress={handleTake} disabled={save.busy} />
          </View>
        </View>
      )}

      {!log && corrected ? <Text style={styles.corrected}>앞서 누른 기록은 잘못 눌러서 고쳤어요</Text> : null}
      <SaveStatus state={save.state} onRetry={save.retry} />
    </View>
  );
}

const baseStyles = StyleSheet.create({
  row: { gap: 12, paddingVertical: 16 },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  info: { flex: 1, gap: 2 },
  name: { fontSize: type.elderMed, lineHeight: 36 },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slotDot: { width: 10, height: 10, borderRadius: 5 },
  slotText: { fontSize: 19, fontWeight: '700' },
  sub: { fontSize: type.elderSmall + 1, color: colors.sub },
  dose: { fontSize: type.elderBody, color: colors.sub },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  doneText: { flex: 1, fontSize: 18, color: colors.ink, fontWeight: '600' },
  pendingText: { color: colors.warningInk },
  corrected: { fontSize: 15, color: colors.sub },
});
