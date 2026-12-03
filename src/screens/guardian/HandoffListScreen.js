// src/screens/guardian/HandoffListScreen.js
//
// 보호자 "인수인계" 탭
//  - 이음 바통: 최근 3건의 보낸 사람 → 받는 사람과 읽음 인원 (보기 전용, 누르지 않음)
//  - 확인할 인수인계: 내가 아직 읽지 않은 것 모두 (1건 이상일 때만, 날짜 제한 없음) → 누르면 상세
//  - 인수인계 기록: 읽은 것·보낸 것을 한곳에. 최근 5건(최신순)만, "전체 기록 보기"로 모두 → 누르면 상세
//    읽지 않은 인수인계는 위 '확인할 인수인계'에 날짜 제한 없이 모두 남고, 요청은 오늘 탭에서 처리하므로 줄여도 빠지는 일이 없음
// 모든 줄은 2~3줄 요약이고, 누르면 인수인계 상세 화면에서 전체 내용·요청·사람별 읽음을 봅니다.
// 읽음은 사람마다 따로 저장되고, 살펴볼 요청의 처리 상태와는 별개입니다.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Banner, Block, Button, Divider, Icon, Screen, Section, StatusMark } from '../../components/ui';
import { colors } from '../../theme';
import { subscribeHandoffs } from '../../data/store';
import { ackState, isCancelled, isPendingFor, mealConditionText, myAckStatus, noteOf } from '../../data/handoff';
import HandoffBaton, { readLabel } from '../../components/HandoffBaton';

function formatDateTime(ms) {
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function summaryLine(handoff) {
  return noteOf(handoff).split('\n')[0] || mealConditionText(handoff) || '복약 현황';
}

// 살펴볼 요청 수: 지금 형식은 requestIds, 이전 형식은 medObservations 의 'check'
function requestCount(handoff) {
  if (handoff.requestIds?.length) return handoff.requestIds.length;
  return (handoff.medObservations ?? []).filter((item) => item.result === 'check').length;
}

export default function HandoffListScreen({ user, navigate, goBack }) {
  const [handoffs, setHandoffs] = useState([]);
  const [offline, setOffline] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(
    () =>
      subscribeHandoffs((items, meta) => {
        setHandoffs(items);
        setOffline(meta.offline);
      }),
    []
  );

  const open = (handoff) => navigate('HandoffDetail', { handoffId: handoff.id });
  const pending = handoffs.filter((handoff) => isPendingFor(handoff, user));
  // 이음 바통은 진행 중인 인수인계만 (취소한 것은 기록에서 "취소됨"으로 봄)
  const active = handoffs.filter((handoff) => !isCancelled(handoff));
  // 확인할 인수인계: 읽지 않은 것 모두 (바통은 보기 전용이라 여는 곳은 여기)
  // 기록: 읽어야 할 것은 위 '확인할 인수인계'에 있으므로 제외
  const recordAll = handoffs.filter((handoff) => !isPendingFor(handoff, user));
  // 기록 목록: 최근 5건만 (최신순), [전체 기록 보기]를 누르면 모두
  const RECENT_COUNT = 5;
  const recent = recordAll.slice(0, RECENT_COUNT);
  const shown = showAll ? recordAll : recent;

  const row = (handoff, index, { showRead }) => {
    const state = ackState(handoff);
    const saving = myAckStatus(handoff, user) === 'saving';
    const requests = requestCount(handoff);
    return (
      <View key={handoff.id}>
        {index > 0 ? <Divider inset={16} /> : null}
        <Pressable
          onPress={() => open(handoff)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`${handoff.fromName}님 인수인계 ${formatDateTime(handoff.createdAt)}`}
        >
          <View style={styles.flex}>
            <View style={styles.rowHead}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {handoff.fromName} → {handoff.toName ?? '모든 보호자'}
              </Text>
              <Text style={styles.time}>{formatDateTime(handoff.createdAt)}</Text>
            </View>
            <Text style={styles.message} numberOfLines={1}>
              {summaryLine(handoff)}
            </Text>
            <View style={styles.metaRow}>
              {requests > 0 ? <Text style={styles.requests}>요청 {requests}건</Text> : null}
              {showRead ? (
                <>
                  <StatusMark kind={handoff._pending ? 'pending' : state.done ? 'reviewed' : 'missing'} size={11} />
                  <Text style={styles.meta}>
                    {handoff._pending ? '동기화 대기 중' : isCancelled(handoff) ? '취소됨' : readLabel(state)}
                  </Text>
                </>
              ) : saving ? (
                <Text style={styles.saving}>확인을 저장하는 중이에요</Text>
              ) : null}
            </View>
          </View>
          <Icon name="chevron-forward" size={18} color={colors.sub} />
        </Pressable>
      </View>
    );
  };

  return (
    <Screen title="인수인계" onBack={goBack}>
      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 정보가 최신이 아닐 수 있어요." /> : null}
      <Button title="인수인계 쓰기" icon="create-outline" onPress={() => navigate('HandoffWrite')} />

      <HandoffBaton handoffs={active} user={user} />

      {pending.length > 0 ? (
        <Section label={`확인할 인수인계 ${pending.length}`}>
          <Block tone="warning">{pending.map((handoff, index) => row(handoff, index, { showRead: false }))}</Block>
        </Section>
      ) : null}

      {handoffs.length === 0 ? (
        <Text style={styles.empty}>돌봄을 넘길 때 복약 현황·식사·전달사항을 한 번에 남겨 보세요.</Text>
      ) : null}

      {recordAll.length > 0 ? (
        <Section
          label="인수인계 기록"
          right={
            recordAll.length > recent.length || showAll ? (
              <Pressable onPress={() => setShowAll((value) => !value)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.link}>{showAll ? '최근 기록만 보기' : '전체 기록 보기'}</Text>
              </Pressable>
            ) : null
          }
        >
          {shown.length > 0 ? <Block>{shown.map((handoff, index) => row(handoff, index, { showRead: true }))}</Block> : null}
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 3 },
  empty: { fontSize: 15, color: colors.sub },
  pressed: { backgroundColor: colors.pressed },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  time: { fontSize: 13, color: colors.sub },
  message: { fontSize: 15, color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  requests: { fontSize: 13, fontWeight: '700', color: colors.warningInk },
  meta: { fontSize: 13, color: colors.sub },
  saving: { fontSize: 13, color: colors.warningInk, fontWeight: '600' },
  link: { fontSize: 14, fontWeight: '700', color: colors.action },
});
