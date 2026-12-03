// src/components/LabelCompareCard.js
//
// 약봉투 비교 카드 (약 등록 2단계, 약봉투를 찍었을 때만)
//   항목마다 "약봉투에서 고른 글자" → "저장될 내용"을 나란히 보여 주고,
//   같음 / 고쳐서 저장 / 직접 입력 / 비어 있음을 모양과 글자로 구분합니다.
//   앱이 맞다 틀리다를 판정하지 않습니다. 저장 전에 보호자가 약봉투와 대조하도록 돕습니다.

import { StyleSheet, Text, View } from 'react-native';
import { Divider, Icon } from './ui';
import { colors } from '../theme';
import { buildLabelComparison, countComparison } from '../data/labelCompare';

const BADGE = {
  same: { text: '약봉투와 같음', icon: 'checkmark-circle', color: colors.action, bg: colors.actionSoft },
  edited: { text: '고쳐서 저장', icon: 'create', color: colors.warningInk, bg: colors.warningSoft },
  manual: { text: '직접 입력', icon: 'pencil', color: colors.sub, bg: colors.neutralSoft },
  added: { text: '일부 직접 추가', icon: 'add-circle-outline', color: colors.warningInk, bg: colors.warningSoft },
  empty: { text: '비어 있음', icon: 'remove-circle-outline', color: colors.sub, bg: colors.neutralSoft },
};

export default function LabelCompareCard({ picks, data }) {
  const rows = buildLabelComparison(picks, data).filter((row) => row.state !== 'none');
  const counts = countComparison(rows);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Icon name="document-text-outline" size={20} color={colors.ink} />
        <Text style={styles.title}>약봉투와 비교</Text>
      </View>
      <Text style={styles.summary}>
        같음 {counts.same} · 고침 {counts.edited} · 직접 입력 {counts.manual}
        {counts.added > 0 ? ` · 직접 추가 ${counts.added}` : ''}
        {counts.empty > 0 ? ` · 비어 있음 ${counts.empty}` : ''}
      </Text>

      <View style={styles.columns}>
        <Text style={[styles.colLabel, styles.flex]}>약봉투에서 고른 글자</Text>
        <View style={styles.arrowSpace} />
        <Text style={[styles.colLabel, styles.flex]}>저장될 내용</Text>
      </View>

      {rows.map((row, index) => {
        const badge = BADGE[row.state];
        const warnEmpty = row.state === 'empty' && row.required;
        return (
          <View key={row.key}>
            {index > 0 ? <Divider dashed /> : null}
            <View style={styles.row}>
              <View style={styles.rowHead}>
                <Text style={styles.rowLabel}>
                  {row.label}
                  {row.required ? <Text style={styles.required}> *</Text> : null}
                </Text>
                <View style={[styles.badge, { backgroundColor: warnEmpty ? colors.dangerSoft : badge.bg }]}>
                  <Icon name={badge.icon} size={13} color={warnEmpty ? colors.danger : badge.color} />
                  <Text style={[styles.badgeText, { color: warnEmpty ? colors.danger : badge.color }]}>
                    {warnEmpty ? '꼭 입력해 주세요' : badge.text}
                  </Text>
                </View>
              </View>
              <View style={styles.values}>
                <Text style={[styles.picked, styles.flex, !row.picked && styles.none]} numberOfLines={2}>
                  {row.picked || '고르지 않음'}
                </Text>
                <Icon name="arrow-forward" size={16} color={row.state === 'edited' ? colors.warning : colors.rule} />
                <Text
                  style={[
                    styles.final,
                    styles.flex,
                    (row.state === 'edited' || row.state === 'added') && styles.finalEdited,
                    !row.final && styles.none,
                  ]}
                  numberOfLines={2}
                >
                  {row.final || '없음'}
                </Text>
              </View>
              {row.added ? <Text style={styles.addedNote}>약봉투에 없던 "{row.added}"을(를) 직접 골랐어요</Text> : null}
            </View>
          </View>
        );
      })}

      <Text style={styles.note}>저장 전 약 이름·함량·복용량·시간대를 한 번 더 확인해 주세요.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 8,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  summary: { fontSize: 14, color: colors.sub },
  columns: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  colLabel: { fontSize: 12, fontWeight: '700', color: colors.sub, letterSpacing: 0.5 },
  arrowSpace: { width: 24 },
  flex: { flex: 1 },
  row: { paddingVertical: 10, gap: 6 },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowLabel: { fontSize: 14, fontWeight: '700', color: colors.ink },
  required: { color: colors.danger },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  values: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  picked: {
    fontSize: 15,
    color: colors.sub,
    backgroundColor: colors.bg,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.line,
    borderStyle: 'dashed',
  },
  final: { fontSize: 16, fontWeight: '700', color: colors.ink, paddingHorizontal: 8, paddingVertical: 6 },
  finalEdited: { color: colors.warningInk, backgroundColor: colors.warningSoft, borderRadius: 8 },
  none: { color: '#A39A8B', fontWeight: '400' },
  note: { fontSize: 13, color: colors.sub, lineHeight: 19 },
  addedNote: { fontSize: 13, color: colors.warningInk },
});
