// src/components/HandoffBaton.js
//
// 이음 바통 (보호자 "인수인계" 탭 맨 위, 최근 3건)
//   보낸 사람 ─ 선 ─ 받는 사람, 가운데에 읽음 인원
//     0/2명 읽음 : 점선
//     1/2명 읽음 : 읽은 비율만큼 초록으로 차오름
//     2/2명 읽음 : 초록 실선
//   예전 방식 기록은 "읽음 / 읽기 전"과 실제로 저장된 확인자·시각만 (사람별 상태를 만들지 않음)
//   보기 전용 요약입니다. 누르지 않고, 열어 보는 것은 아래 '확인할 인수인계'·'인수인계 기록'에서

import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Icon } from './ui';
import { colors } from '../theme';
import { ackState, myAckStatus } from '../data/handoff';

export const BATON_COUNT = 3;

export function shortTime(ms) {
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function initial(name) {
  return (
    String(name ?? '?')
      .trim()
      .slice(-2) || '?'
  );
}

/** 바통 가운데 글자 */
export function readLabel(state) {
  if (state.legacy) return state.done ? '읽음' : '읽기 전';
  if (state.total === 0) return '받는 사람 없음';
  return `${state.count}/${state.total}명 읽음`;
}

function Person({ name, label, open }) {
  return (
    <View style={styles.person}>
      <View style={[styles.node, open && styles.nodeOpen]}>
        <Text style={[styles.nodeText, open && styles.nodeTextOpen]} numberOfLines={1}>
          {label ?? initial(name)}
        </Text>
      </View>
      <Text style={styles.personName} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

function Link({ ratio, text, tone }) {
  const fill = useRef(new Animated.Value(ratio)).current;
  useEffect(() => {
    Animated.timing(fill, { toValue: ratio, duration: 650, useNativeDriver: false }).start();
  }, [ratio, fill]);
  const width = fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const done = tone === 'done';
  return (
    <View style={styles.linkWrap}>
      <View style={styles.track}>
        <View style={styles.dashed} />
        <Animated.View style={[styles.fill, { width }]} />
      </View>
      <View style={[styles.knot, done ? styles.knotDone : tone === 'partial' ? styles.knotPartial : styles.knotOpen]}>
        {done ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}
      </View>
      <Text
        style={[styles.linkText, done ? styles.linkTextDone : tone === 'empty' ? styles.linkTextEmpty : null]}
        numberOfLines={1}
      >
        {text}
      </Text>
    </View>
  );
}

export default function HandoffBaton({ handoffs, user }) {
  const links = handoffs.slice(0, BATON_COUNT).reverse(); // 오래된 것부터 이어지게
  if (links.length === 0) return null;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>이음 바통</Text>
        <Text style={styles.count}>최근 {links.length}건</Text>
      </View>

      {links.map((handoff, index) => {
        const state = ackState(handoff);
        const mine = myAckStatus(handoff, user);
        const toAll = !handoff.toMemberId;
        const tone = !state.legacy && state.total === 0 ? 'empty' : state.done ? 'done' : state.count > 0 ? 'partial' : 'open';
        const label = readLabel(state);
        const under =
          mine === 'needed'
            ? '내가 읽을 차례예요'
            : state.legacy && state.acker
              ? [state.acker.name, state.acker.at && shortTime(state.acker.at)].filter(Boolean).join(' · ')
              : state.done && state.lastAt
                ? `${shortTime(state.lastAt)} 읽음`
                : ' ';
        return (
          <View key={handoff.id}>
            {index > 0 ? <View style={styles.sep} /> : null}
            <View
              style={[styles.row, mine === 'needed' && styles.rowMine]}
              accessible
              accessibilityLabel={`${handoff.fromName}님이 ${toAll ? '모든 보호자' : handoff.toName}에게 남긴 인수인계, ${label}`}
            >
              <Text style={styles.when}>{shortTime(handoff.createdAt)}</Text>
              <View style={styles.chain}>
                <Person name={handoff.fromName} />
                <Link ratio={state.total > 0 ? state.count / state.total : 0} text={label} tone={tone} />
                <Person name={toAll ? '모든 보호자' : handoff.toName} label={toAll ? '모두' : undefined} open={!state.done} />
              </View>
              <Text style={[styles.under, mine === 'needed' && styles.underMine]}>{under}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const NODE = 40;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
  },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 2, marginBottom: 4 },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  count: { fontSize: 13, color: colors.sub },
  sep: { height: 1, backgroundColor: colors.line, marginHorizontal: 2 },
  row: { borderRadius: 12, paddingHorizontal: 4, paddingVertical: 10, gap: 6 },
  rowMine: { backgroundColor: colors.warningSoft },
  when: { fontSize: 12, color: colors.sub, paddingHorizontal: 4 },
  chain: { flexDirection: 'row', alignItems: 'flex-start' },
  under: { fontSize: 12, color: colors.sub, textAlign: 'center', marginTop: 10 },
  underMine: { color: colors.warningInk, fontWeight: '700' },
  person: { width: 64, alignItems: 'center', gap: 4 },
  node: {
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.action,
  },
  nodeOpen: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.rule, borderStyle: 'dashed' },
  nodeText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  nodeTextOpen: { color: colors.sub },
  personName: { fontSize: 12, color: colors.ink, maxWidth: 64 },
  linkWrap: { flex: 1, height: NODE, justifyContent: 'center', alignItems: 'center' },
  track: { alignSelf: 'stretch', height: 4, justifyContent: 'center' },
  dashed: { height: 0, borderTopWidth: 2, borderColor: colors.rule, borderStyle: 'dashed' },
  fill: { position: 'absolute', left: 0, height: 3, borderRadius: 2, backgroundColor: colors.action },
  knot: { position: 'absolute', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  knotDone: { backgroundColor: colors.action },
  knotPartial: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.warning },
  knotOpen: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.rule },
  linkText: { position: 'absolute', bottom: -18, fontSize: 12, fontWeight: '700', color: colors.warningInk },
  linkTextDone: { color: colors.actionDark },
  linkTextEmpty: { color: colors.sub, fontWeight: '400' },
});
