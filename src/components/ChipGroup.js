// src/components/ChipGroup.js
//
// 여러 개 중 하나(또는 여러 개)를 고르는 둥근 버튼 묶음입니다.
//   단일 선택: <ChipGroup options={...} value={값} onChange={...} />
//   여러 개 선택: <ChipGroup multiple options={...} value={[값들]} onChange={...} />
//
// options: 문자열 배열 또는 { value, label } 배열
// 단일 선택에서 이미 선택된 걸 다시 누르면 선택 해제(null)

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export default function ChipGroup({ options, value, onChange, multiple = false }) {
  const items = options.map((option) => (typeof option === 'string' ? { value: option, label: option } : option));

  const isSelected = (itemValue) => (multiple ? (value ?? []).includes(itemValue) : itemValue === value);

  const handlePress = (itemValue) => {
    if (multiple) {
      const current = value ?? [];
      onChange(current.includes(itemValue) ? current.filter((v) => v !== itemValue) : [...current, itemValue]);
    } else {
      onChange(itemValue === value ? null : itemValue);
    }
  };

  return (
    <View style={styles.row}>
      {items.map((item) => {
        const selected = isSelected(item.value);
        return (
          <Pressable
            key={String(item.value)}
            style={[styles.chip, selected && styles.selected]}
            onPress={() => handlePress(item.value)}
          >
            <Text style={[styles.text, selected && styles.selectedText]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.action, borderColor: colors.action },
  text: { fontSize: 16, fontWeight: '600', color: colors.sub },
  selectedText: { color: '#FFFFFF' },
});
