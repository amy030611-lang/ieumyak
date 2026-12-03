// src/components/BulkRecordSheet.js
//
// "아침 약 다 먹었어요"를 눌렀을 때 뜨는 확인창 (어르신용)
//  - 그 시간대의 아직 기록 안 된 약이 모두 체크된 상태로 보입니다.
//  - 안 드신 약은 체크를 풀면 됩니다.
//  - 체크를 푼 약은 아무것도 기록하지 않습니다 → "안 먹음"이 아니라 "미기록"으로 남습니다.

import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Icon, SerifText, MedName } from './ui';
import { colors } from '../theme';
import { useScaledStyles } from './TextScale';

export default function BulkRecordSheet({ visible, slotLabel, items, onCancel, onConfirm }) {
  const styles = useScaledStyles(baseStyles);
  const [checked, setChecked] = useState([]);

  // 열릴 때마다 전부 체크된 상태로 시작
  useEffect(() => {
    if (visible) setChecked(items.map((item) => item.medication.id));
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id) =>
    setChecked((previous) => (previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]));

  const selected = items.filter((item) => checked.includes(item.medication.id));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <SerifText style={styles.title}>{slotLabel} 약을 드셨나요?</SerifText>
          <Text style={styles.lead}>드신 약만 체크해 주세요.</Text>

          <View style={styles.list}>
            {items.map((item, index) => {
              const on = checked.includes(item.medication.id);
              return (
                <Pressable
                  key={item.medication.id}
                  onPress={() => toggle(item.medication.id)}
                  style={({ pressed }) => [styles.row, index > 0 && styles.rowBorder, pressed && styles.pressed]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={item.medication.name}
                >
                  <View style={[styles.box, on && styles.boxOn]}>
                    {on ? <Icon name="checkmark" size={22} color="#FFFFFF" /> : null}
                  </View>
                  <View style={styles.flex}>
                    <MedName style={[styles.name, !on && styles.nameOff]}>{item.medication.name}</MedName>
                    {item.medication.dose ? <Text style={styles.dose}>{item.medication.dose}</Text> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.note}>체크를 푼 약은 기록하지 않아요.{'\n'}나중에 드시면 그때 따로 눌러 주세요.</Text>

          <Button
            title={selected.length > 0 ? `선택한 ${selected.length}개 약 먹었어요` : '드신 약을 골라 주세요'}
            size="xl"
            onPress={() => onConfirm(selected)}
            disabled={selected.length === 0}
          />
          <Button title="나중에 기록하기" variant="text" size="lg" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(30, 26, 20, 0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
    gap: 12,
  },
  title: { fontSize: 26, lineHeight: 35 },
  lead: { fontSize: 18, color: colors.sub },
  list: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14, minHeight: 68 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.line, borderStyle: 'dashed' },
  pressed: { backgroundColor: colors.pressed },
  box: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  boxOn: { backgroundColor: colors.action, borderColor: colors.action },
  flex: { flex: 1 },
  name: { fontSize: 24, lineHeight: 32 },
  nameOff: { color: colors.sub },
  dose: { fontSize: 16, color: colors.sub },
  note: { fontSize: 16, color: colors.sub, lineHeight: 23 },
});
