// src/screens/elder/TodayLogScreen.js
//
// 오늘 복약 기록 (어르신 설정에서 열림)
// 기록 관리 서비스처럼: 시간대 순서로, 기록마다 현재 상태 + 변경 이력을 한 줄씩
//   도담정 · 아침                         ● 정정됨
//     08:10  김가상  복용했다고 입력
//     08:15  김가상  잘못된 기록으로 정정
// 기록은 덮어쓰지 않고, 누가 언제 무엇을 했는지 모두 남깁니다.

import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import EmptyState from '../../components/EmptyState';
import { Banner, Block, Divider, Screen, Section, StatusMark } from '../../components/ui';
import { colors } from '../../theme';
import { filterTodayLogs, subscribeMedicationLogs, subscribeMedications } from '../../data/store';
import { ACTION_LABELS, SLOTS, markKind, slotLabel, statusInfo } from '../../data/slots';
import { useScaledStyles } from '../../components/TextScale';

function formatTime(ms) {
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function historyOf(log) {
  if (log.history?.length) return log.history;
  return [{ at: log.takenAt, by: log.recordedBy, action: 'self-reported' }];
}

export default function TodayLogScreen({ goBack }) {
  const styles = useScaledStyles(baseStyles);
  const [logs, setLogs] = useState([]);
  const [offline, setOffline] = useState(false);
  const [medications, setMedications] = useState([]);
  useEffect(() => subscribeMedications((items) => setMedications(items)), []);

  // "기록 당시" 함량·복용량은 지금 약 정보와 달라졌을 때만 보여 줌 (약이 바뀐 경우에만 의미가 있음)
  const changedSnapshot = (log) => {
    const snapshot = log.medicationSnapshot;
    if (!snapshot || !(snapshot.strength || snapshot.dose)) return null;
    const now = medications.find((medication) => medication.id === log.medicationId);
    if (now && (now.strength ?? '') === (snapshot.strength ?? '') && (now.dose ?? '') === (snapshot.dose ?? '')) return null;
    return snapshot;
  };

  useEffect(
    () =>
      subscribeMedicationLogs((items, meta) => {
        setLogs(items);
        setOffline(meta.offline);
      }),
    []
  );

  const todayLogs = filterTodayLogs(logs);
  const groups = [...SLOTS.map((slot) => slot.key), null]
    .map((key) => ({
      key,
      items: todayLogs.filter((log) => (log.slot ?? null) === key).sort((a, b) => (a.takenAt ?? 0) - (b.takenAt ?? 0)),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <Screen title="오늘 복약 기록" onBack={goBack} serifTitle={!goBack}>
      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 기록이 최신이 아닐 수 있어요." /> : null}

      {groups.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title="오늘 기록이 아직 없어요"
          description="'먹었어요'를 누르거나 보호자가 기록하면 여기에 순서대로 남아요."
        />
      ) : null}

      {groups.map((group) => (
        <Section key={group.key ?? 'none'} label={group.key ? slotLabel(group.key) : '시간대 없음'}>
          <Block>
            {group.items.map((log, index) => {
              const info = statusInfo(log.status);
              const kind = markKind(log);
              const snapshot = log.medicationSnapshot;
              const changed = changedSnapshot(log);
              return (
                <View key={log.id}>
                  {index > 0 ? <Divider inset={16} /> : null}
                  <View style={styles.record}>
                    <View style={styles.recordHead}>
                      <Text style={styles.name}>{snapshot?.name ?? log.medicationName}</Text>
                      <View style={styles.state}>
                        <StatusMark kind={kind} size={12} />
                        <Text style={[styles.stateText, kind === 'pending' && { color: colors.warningInk }]}>
                          {kind === 'pending' ? '동기화 대기 중' : info.short}
                        </Text>
                      </View>
                    </View>
                    {changed ? (
                      <Text style={styles.snapshot}>
                        기록 당시 {[changed.strength, changed.dose].filter(Boolean).join(' · ')} (지금 약 정보와 다름)
                      </Text>
                    ) : null}
                    {historyOf(log).map((event, eventIndex) => (
                      <View key={`${log.id}-${eventIndex}`} style={styles.event}>
                        <Text style={styles.eventTime}>{formatTime(event.at)}</Text>
                        <Text style={styles.eventBy} numberOfLines={1}>
                          {event.by}
                        </Text>
                        <Text style={styles.eventAction}>{ACTION_LABELS[event.action] ?? '기록'}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })}
          </Block>
        </Section>
      ))}
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  record: { paddingVertical: 12, paddingHorizontal: 16, gap: 4 },
  recordHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 17, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  state: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stateText: { fontSize: 14, fontWeight: '600', color: colors.sub },
  snapshot: { fontSize: 13, color: colors.sub },
  event: { flexDirection: 'row', gap: 10, alignItems: 'baseline' },
  eventTime: { fontSize: 14, color: colors.sub, width: 56, fontVariant: ['tabular-nums'] },
  eventBy: { fontSize: 14, color: colors.ink, fontWeight: '600', width: 64 },
  eventAction: { fontSize: 14, color: colors.sub, flex: 1 },
});
