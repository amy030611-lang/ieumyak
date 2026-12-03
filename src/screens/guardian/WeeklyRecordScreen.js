// src/screens/guardian/WeeklyRecordScreen.js
//
// 보호자 "기록" 탭 · 최근 7일 복약 기록 현황
//   날짜(줄) × 시간대(칸) 표. 칸마다 "기록이 남았는지"만 보여 줍니다.
//     ● 모두 기록  ◐ 일부 기록(2/3)  ○ 기록 없음  · 해당 약 없음  예정(오늘 남은 시간대)
//   "기록 없음"은 안 드셨다는 뜻이 아니고, "자기보고"도 복용이 입증됐다는 뜻이 아닙니다.
//   그래서 제목도 "복약 성공률"이 아니라 "복약 기록 현황"입니다.
//
// 칸을 누르면 그날 그 시간대에 어떤 약이 어떻게 기록됐는지 아래에 펼쳐집니다.
// 정정된 기록은 "정정됨 · 누가 · 언제" 한 줄, 누르면 변경 전·후. 이 탭은 조회만 하고 아무것도 저장하지 않습니다.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import EmptyState from '../../components/EmptyState';
import { Banner, Block, Button, Divider, Icon, Screen, Section, StatusMark, MedName } from '../../components/ui';
import { colors, slotColors } from '../../theme';
import { subscribeCareRequests, subscribeMedicationLogs, subscribeMedications } from '../../data/store';
import {
  SLOTS,
  buildWeekSummary,
  markKind,
  correctionOf,
  recordInput,
  recordLabel,
  recordTimeText,
  slotLabel,
  statusInfo,
} from '../../data/slots';
import { OUTCOME, conflictAt, doseAnswerFor } from '../../data/requests';

const STATE_TEXT = {
  all: '모두 기록',
  partial: '일부 기록',
  missing: '기록 없음',
  none: '해당 약 없음',
  upcoming: '예정',
};

function dayLabel(day) {
  const weekday = day.date.toLocaleDateString('ko-KR', { weekday: 'short' });
  return { top: day.isToday ? '오늘' : `${day.date.getDate()}일`, bottom: weekday };
}

function formatDateTime(ms) {
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatTime(ms) {
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function Cell({ cell, selected, onPress, flagged }) {
  let mark;
  if (cell.state === 'all') {
    mark = (
      <View style={[styles.circle, styles.circleAll]}>
        <Icon name="checkmark" size={16} color="#FFFFFF" />
      </View>
    );
  } else if (cell.state === 'partial') {
    mark = (
      <View style={[styles.circle, styles.circlePartial]}>
        <Text style={styles.fraction}>
          {cell.done}/{cell.total}
        </Text>
      </View>
    );
  } else if (cell.state === 'missing') {
    mark = <View style={[styles.circle, styles.circleMissing]} />;
  } else if (cell.state === 'upcoming') {
    mark = <Text style={styles.upcoming}>예정</Text>;
  } else {
    mark = <Text style={styles.none}>·</Text>;
  }

  const pressable = cell.state !== 'none';
  return (
    <Pressable
      onPress={pressable ? onPress : undefined}
      style={[styles.cell, selected && styles.cellSelected]}
      accessibilityRole={pressable ? 'button' : undefined}
      accessibilityLabel={`${slotLabel(cell.slotKey)} ${STATE_TEXT[cell.state]}`}
    >
      {mark}
      {flagged ? <View style={styles.flag} /> : null}
    </Pressable>
  );
}

function CorrectionLine({ correction, open, onToggle }) {
  const text = (record) => (record ? `${statusInfo(record.status).short} · ${record.by ?? ''}` : '기록 없음');
  return (
    <Pressable onPress={onToggle} hitSlop={6} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <Text style={styles.detailSub}>
        정정됨 · {correction.by} · {formatTime(correction.at)} <Icon name={open ? 'chevron-up' : 'chevron-down'} size={12} />
      </Text>
      {open ? (
        <Text style={styles.detailSub}>
          변경 전: {text(correction.before)}
          {'\n'}변경 후: {text(correction.after)}
        </Text>
      ) : null}
    </Pressable>
  );
}

export default function WeeklyRecordScreen({ navigate, goBack, goTab }) {
  const [medications, setMedications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [offline, setOffline] = useState(false);
  const [picked, setPicked] = useState(null); // { dateKey, slotKey }
  const [openCorrection, setOpenCorrection] = useState(null); // 정정 내용을 펼친 약 id

  useEffect(() => subscribeMedications((items) => setMedications(items)), []);
  const [careRequests, setCareRequests] = useState([]);
  useEffect(() => subscribeCareRequests((items) => setCareRequests(items)), []);
  useEffect(
    () =>
      subscribeMedicationLogs((items, meta) => {
        setLogs(items);
        setOffline(meta.offline);
      }),
    []
  );

  const week = buildWeekSummary(medications, logs);
  // 7일 내내 약이 없는 시간대 칸은 숨김
  const columns = SLOTS.filter((slot) =>
    week.some((day) => day.cells.find((cell) => cell.slotKey === slot.key).state !== 'none')
  );

  // 복약 여부 확인 요청에서 "안 드셨다고 들음"이 저장된 칸 (기록 없음과 구분)
  const heardNot = (item) => {
    const answer = doseAnswerFor(careRequests, logs, item.medication.id, picked.dateKey, picked.slotKey);
    return answer?.outcome === OUTCOME.DOSE_HEARD_NOT ? answer : null;
  };
  const pickedDay = picked ? week.find((day) => day.dateKey === picked.dateKey) : null;
  const pickedCell = pickedDay ? pickedDay.cells.find((cell) => cell.slotKey === picked.slotKey) : null;

  return (
    <Screen title="복약 기록 현황" subtitle="최근 7일 · 시간대별" serifTitle={!goBack} onBack={goBack}>
      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 기록이 최신이 아닐 수 있어요." /> : null}

      {columns.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title="아직 볼 기록이 없어요"
          description="시간대가 정해진 약을 등록하면 최근 7일 기록 현황이 여기에 쌓여요."
          actionTitle={goTab ? '약 관리로 가기' : undefined}
          onAction={goTab ? () => goTab('meds') : undefined}
        />
      ) : (
        <>
          <Block style={styles.table}>
            {/* 머리줄: 시간대 */}
            <View style={styles.row}>
              <View style={styles.dateCol} />
              {columns.map((slot) => (
                <View key={slot.key} style={styles.headCell}>
                  <View style={[styles.dot, { backgroundColor: slotColors[slot.key].dot }]} />
                  <Text style={[styles.headText, { color: slotColors[slot.key].text }]}>{slot.label}</Text>
                </View>
              ))}
            </View>
            <Divider />
            {week.map((day) => {
              const label = dayLabel(day);
              return (
                <View key={day.dateKey} style={[styles.row, day.isToday && styles.todayRow]}>
                  <View style={styles.dateCol}>
                    <Text style={[styles.dateTop, day.isToday && styles.dateToday]}>{label.top}</Text>
                    <Text style={styles.dateBottom}>{label.bottom}</Text>
                  </View>
                  {columns.map((slot) => {
                    const cell = day.cells.find((item) => item.slotKey === slot.key);
                    const selected = picked?.dateKey === day.dateKey && picked?.slotKey === slot.key;
                    return (
                      <Cell
                        key={slot.key}
                        cell={cell}
                        selected={selected}
                        flagged={cell.items.some(
                          (item) => item.log && conflictAt(careRequests, logs, item.medication.id, day.dateKey, slot.key)
                        )}
                        onPress={() => setPicked(selected ? null : { dateKey: day.dateKey, slotKey: slot.key })}
                      />
                    );
                  })}
                </View>
              );
            })}
          </Block>

          {/* 범례 */}
          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendMark, styles.circleAll]} />
              <Text style={styles.legendText}>모두 기록</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendMark, styles.circlePartial]} />
              <Text style={styles.legendText}>일부 기록</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendMark, styles.circleMissing]} />
              <Text style={styles.legendText}>기록 없음</Text>
            </View>
            <View style={styles.legendItem}>
              <Text style={styles.none}>·</Text>
              <Text style={styles.legendText}>해당 약 없음</Text>
            </View>
          </View>

          {/* 칸 자세히 */}
          {pickedCell ? (
            <Section
              label={`${pickedDay.isToday ? '오늘' : `${pickedDay.date.getMonth() + 1}월 ${pickedDay.date.getDate()}일`} ${slotLabel(pickedCell.slotKey)} · ${STATE_TEXT[pickedCell.state]}`}
            >
              <Block>
                {pickedCell.items.map((item, index) => (
                  <View key={item.medication.id}>
                    {index > 0 ? <Divider dashed inset={16} /> : null}
                    <View style={styles.detailRow}>
                      <StatusMark kind={markKind(item.log)} size={14} />
                      <View style={styles.flex}>
                        {/* 첫 줄: 약 이름 · 기록 유형 / 둘째 줄: 앱에 입력한 시각 · 기록한 사람 (실제 복용 시각이 아님) */}
                        <Text style={styles.detailLine}>
                          <MedName style={styles.detailName}>{item.medication.name}</MedName>
                          <Text style={styles.detailType}>
                            {' '}
                            · {item.log ? recordLabel(item.log) : heardNot(item) ? '기록 없음 · 미복용이라고 답함' : '기록 없음'}
                          </Text>
                        </Text>
                        {!item.log && heardNot(item) ? (
                          <Text style={styles.detailSub}>
                            답변 확인 {formatDateTime(heardNot(item).at)} · {heardNot(item).by}
                          </Text>
                        ) : null}
                        {item.log && conflictAt(careRequests, logs, item.medication.id, picked.dateKey, picked.slotKey) ? (
                          <Text style={styles.conflict}>
                            답변과 기록이 달라요{'\n'}미복용이라고 답함 ·{' '}
                            {conflictAt(careRequests, logs, item.medication.id, picked.dateKey, picked.slotKey).answer.by}
                          </Text>
                        ) : null}
                        {item.log ? (
                          <Text style={styles.detailSub}>
                            {recordTimeText(item.log, formatTime).replace(/^(?!입력)/, '입력 ')} ·{' '}
                            {recordInput(item.log).by ?? ''}
                          </Text>
                        ) : null}
                        {/* 정정 이력: 한 줄, 누르면 변경 전·후 */}
                        {correctionOf(item.log ?? item.corrected) ? (
                          <CorrectionLine
                            correction={correctionOf(item.log ?? item.corrected)}
                            open={openCorrection === item.medication.id}
                            onToggle={() =>
                              setOpenCorrection((value) => (value === item.medication.id ? null : item.medication.id))
                            }
                          />
                        ) : null}
                      </View>
                    </View>
                  </View>
                ))}
              </Block>
            </Section>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const CELL = 44;

const styles = StyleSheet.create({
  table: { paddingVertical: 8, paddingHorizontal: 8 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50 },
  todayRow: { backgroundColor: colors.actionSoft, borderRadius: 10 },
  dateCol: { width: 52, paddingLeft: 6 },
  dateTop: { fontSize: 15, fontWeight: '700', color: colors.ink },
  dateToday: { color: colors.actionDark },
  dateBottom: { fontSize: 12, color: colors.sub },
  headCell: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 6 },
  headText: { fontSize: 13, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  cell: { flex: 1, height: CELL, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  cellSelected: { backgroundColor: colors.pressed, borderWidth: 1, borderColor: colors.rule },
  circle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  circleAll: { backgroundColor: colors.action },
  circlePartial: { borderWidth: 2, borderColor: colors.action, backgroundColor: colors.actionSoft },
  circleMissing: { borderWidth: 2, borderColor: colors.rule, backgroundColor: colors.surface },
  fraction: { fontSize: 11, fontWeight: '700', color: colors.actionDark },
  upcoming: { fontSize: 12, color: colors.sub },
  none: { fontSize: 20, color: colors.rule, lineHeight: 22 },

  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendMark: { width: 14, height: 14, borderRadius: 7 },
  legendText: { fontSize: 13, color: colors.sub },

  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16 },
  flex: { flex: 1 },
  detailLine: { fontSize: 17, lineHeight: 24 },
  detailName: { fontSize: 17 },
  flag: { position: 'absolute', top: 5, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.warning },
  conflict: { fontSize: 13, fontWeight: '700', color: colors.warningInk },
  detailType: { fontSize: 15, fontWeight: '700', color: colors.actionDark },
  detailSub: { fontSize: 13, color: colors.sub },
});
