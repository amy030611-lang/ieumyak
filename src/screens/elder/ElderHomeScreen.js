// src/screens/elder/ElderHomeScreen.js
//
// 어르신 홈
//
//  1) 인사: "김가상님, 저녁 약 드실 시간이에요" (명조)
//  2) 오늘 진행: "오늘 8개 중 3개 기록했어요" + 시간대 4칸 막대(칸마다 기록한 만큼 채움)
//     집계 단위는 보호자 화면과 같음: 약 1개 × 시간대 1번 = 1건
//     ("드셨어요" 대신 "기록했어요": 앱은 복용을 확인하지 않고 기록만 남김)
//  3) 지금 드실 약 (이 화면의 유일한 카드)
//       약 이름(굵은 고딕) · 복용량, [안내 듣기], [저녁 약 다 먹었어요]
//       → "다 먹었어요"는 체크 확인창에서 드신 약만 골라 하나씩 따로 기록합니다
//  4) 오늘 하루: 네 칸에 기록 상태만 한 단어로 (기록했어요 / 2/4 기록 / 기록 전 / 지금 / 예정)
//     칸을 누르면 그 시간대 화면으로. 약 목록은 그 화면에만 있어 위 카드와 겹치지 않음
//  5) 보조 기능: 약봉투로 찾기, 전체 약 / 설정(톱니바퀴): 오늘 기록, 사용자 바꾸기
//
// "지금" 칸은 화면 강조 위치일 뿐, 복용 시각을 안내하는 것이 아닙니다.

import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import EmptyState from '../../components/EmptyState';
import { Banner, Block, Button, Divider, Hint, Icon, Screen, Section, SerifText, StatusMark, MedName } from '../../components/ui';
import SpeechButton from '../../components/SpeechButton';
import BulkRecordSheet from '../../components/BulkRecordSheet';
import DayStrip from '../../components/DayStrip';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import { colors, type } from '../../theme';
import { filterTodayLogs, recordDose, subscribeMedicationLogs, subscribeMedications, updateDoseStatus } from '../../data/store';
import {
  STATUS,
  buildSlotSummary,
  buildTodayStatus,
  elderStatusText,
  markKind,
  normalizeStatus,
  pickHeroSlot,
  recordTimeText,
} from '../../data/slots';
import { buildSlotSpeechText, mealText } from '../../data/medication';
import { useScaledStyles } from '../../components/TextScale';

function formatTime(ms) {
  return new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function todayText() {
  return new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
}

export default function ElderHomeScreen({ user, navigate, onLogout }) {
  const styles = useScaledStyles(baseStyles);
  const [medications, setMedications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [offline, setOffline] = useState(false);
  const save = useSaveStatus();

  useEffect(
    () =>
      subscribeMedications((items, meta) => {
        setMedications(items);
        setOffline(meta.offline);
      }),
    []
  );
  useEffect(() => subscribeMedicationLogs((items) => setLogs(items)), []);

  const status = buildTodayStatus(medications, filterTodayLogs(logs));
  const slots = buildSlotSummary(status);
  const hero = pickHeroSlot(slots);
  // 보호자 "오늘의 복약 기록 M/N건"과 같은 단위 (약 × 시간대)
  const totalDoses = slots.reduce((sum, slot) => sum + slot.total, 0);
  const doneDoses = slots.reduce((sum, slot) => sum + slot.done, 0);

  // 인사말
  const greeting = !hero
    ? slots.every((slot) => slot.allDone)
      ? '오늘 약을 모두 기록했어요'
      : '아직 기록 안 된 약이 있어요'
    : hero.allDone
      ? `${hero.label} 약은\n다 기록했어요`
      : `${hero.label} 약 드실\n시간이에요`; // 큰 글씨에서 낱말 중간이 끊기지 않게 줄을 미리 나눔

  // ---------- "OO 약 다 먹었어요" → 체크 확인창 → 체크한 약만 하나씩 기록 ----------
  // 체크를 푼 약은 아무것도 저장하지 않으므로 "미기록"으로 남습니다. (안 먹음으로 판단하지 않음)
  const [sheetOpen, setSheetOpen] = useState(false);
  const targets = hero ? hero.items.filter((item) => !item.log) : [];

  const recordSelected = (selected) => {
    setSheetOpen(false);
    const slotKey = hero.slotKey;
    save.run(async () => {
      for (const item of selected) {
        try {
          await recordDose({ medication: item.medication, slot: slotKey, status: STATUS.SELF }, user);
        } catch (error) {
          if (error?.code !== 'already-recorded') throw error; // 그사이 다른 폰에서 기록된 약은 건너뜀
        }
      }
    });
  };

  const undo = (item) => {
    Alert.alert(`${item.medication.name} 기록을 고칠까요?`, '기록은 지워지지 않고, 잘못 눌렀다는 이력이 남아요.', [
      { text: '아니요', style: 'cancel' },
      { text: '네, 고칠게요', onPress: () => save.run(() => updateDoseStatus(item.log.id, STATUS.CANCELLED, user)) },
    ]);
  };

  const openSettings = () => {
    Alert.alert('설정', `${user.name}님으로 사용 중이에요.`, [
      { text: '닫기', style: 'cancel' },
      { text: '오늘 기록 보기', onPress: () => navigate('TodayLog') },
      { text: '사용자 바꾸기', onPress: onLogout },
    ]);
  };

  const remaining = hero ? hero.items.filter((item) => !item.log).length : 0;

  return (
    <Screen>
      {/* 1. 날짜 · 인사 */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.date}>{todayText()}</Text>
          <Pressable onPress={openSettings} hitSlop={10} style={styles.gear} accessibilityLabel="설정">
            <Icon name="settings-outline" size={24} color={colors.sub} />
          </Pressable>
        </View>
        <SerifText style={styles.greeting}>
          {user.name}님,{'\n'}
          {greeting}
        </SerifText>
      </View>

      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 정보가 최신이 아닐 수 있어요." /> : null}

      {/* 2. 오늘 진행 */}
      {slots.length > 0 ? (
        <View style={styles.progress}>
          <Text style={styles.progressText}>
            오늘 {totalDoses}개 중 <Text style={styles.progressStrong}>{doneDoses}개</Text> 기록했어요
          </Text>
          <View style={styles.bar}>
            {slots.map((slot) => (
              <View key={slot.slotKey} style={[styles.barCell, slot.phase === 'now' && !slot.allDone && styles.barNow]}>
                <View style={[styles.barFill, { width: `${(slot.done / slot.total) * 100}%` }]} />
              </View>
            ))}
          </View>
        </View>
      ) : (
        <EmptyState
          size="lg"
          icon="medkit-outline"
          title="아직 등록된 약이 없어요"
          description="보호자가 약을 등록하면 여기에 드실 약이 보여요."
        />
      )}

      {/* 3. 지금 드실 약 */}
      {hero ? (
        <View style={styles.heroWrap}>
          <View style={styles.heroLabelRow}>
            <View style={[styles.pill, hero.label2 !== '지금' && styles.pillNext]}>
              <Text style={[styles.pillText, hero.label2 !== '지금' && styles.pillTextNext]}>{hero.label2}</Text>
            </View>
            <Text style={styles.heroLabel}>{hero.label} 약</Text>
            <View style={styles.heroRule} />
          </View>

          <Block style={styles.hero}>
            {hero.items.map((item, index) => (
              <View key={item.medication.id}>
                {index > 0 ? <Divider dashed /> : null}
                <View style={styles.medRow}>
                  <View style={styles.medInfo}>
                    <MedName style={styles.medName}>{item.medication.name}</MedName>
                    {[item.medication.dose, mealText(item.medication)].filter(Boolean).length > 0 ? (
                      <Text style={styles.medMeal}>
                        {[item.medication.dose, mealText(item.medication)].filter(Boolean).join(' · ')}
                      </Text>
                    ) : null}
                    {item.log ? (
                      <View style={styles.medStatus}>
                        <StatusMark kind={markKind(item.log)} size={14} />
                        <Text style={[styles.medStatusText, item.log._pending && { color: colors.warningInk }]}>
                          {recordTimeText(item.log, formatTime)}
                          {'\n'}
                          {item.log._pending ? '동기화 대기 중' : elderStatusText(item.log.status)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {item.log && normalizeStatus(item.log.status) === STATUS.SELF && !item.log._pending ? (
                    <Button title="잘못 눌렀어요" variant="text" size="sm" onPress={() => undo(item)} disabled={save.busy} />
                  ) : null}
                </View>
              </View>
            ))}

            <SpeechButton
              text={buildSlotSpeechText(
                hero.label,
                hero.items.map((item) => item.medication)
              )}
              size="lg"
            />
            {remaining > 0 ? (
              <Button
                title={save.busy ? '저장 중…' : `${hero.label} 약 ${remaining < hero.items.length ? '남은 것' : '다'} 먹었어요`}
                size="xl"
                onPress={() => setSheetOpen(true)}
                disabled={save.busy}
              />
            ) : null}
            <SaveStatus state={save.state} onRetry={save.retry} large />
          </Block>
        </View>
      ) : null}

      {/* 4. 오늘 하루: 칸을 누르면 그 시간대 화면 */}
      {slots.length > 0 ? (
        <Section label="오늘 하루">
          <DayStrip slots={slots} onOpenSlot={(slotKey) => navigate('ElderSlot', { slotKey })} />
        </Section>
      ) : null}

      {status.unslotted.length > 0 ? (
        <Section label="시간대가 정해지지 않은 약">
          <Hint>보호자에게 시간대를 정해 달라고 말씀해 주세요.</Hint>
          {status.unslotted.map((item) => (
            <Pressable
              key={item.medication.id}
              onPress={() => navigate('MedicationDetail', { medicationId: item.medication.id })}
            >
              <MedName style={styles.unslotted}>{item.medication.name} ›</MedName>
            </Pressable>
          ))}
        </Section>
      ) : null}

      {/* 5. 보조 기능 */}
      <View style={styles.footerButtons}>
        <Button
          title="약봉투로 찾기"
          icon="camera-outline"
          variant="secondary"
          size="lg"
          onPress={() => navigate('ScanAndTake')}
        />
        <Button title="전체 약" icon="list-outline" variant="secondary" size="lg" onPress={() => navigate('SelectMedication')} />
      </View>

      <BulkRecordSheet
        visible={sheetOpen && targets.length > 0}
        slotLabel={hero?.label ?? ''}
        items={targets}
        onCancel={() => setSheetOpen(false)}
        onConfirm={recordSelected}
      />
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  header: { gap: 6 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  date: { fontSize: 15, color: colors.sub },
  gear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  greeting: { fontSize: 29, lineHeight: 39 },

  progress: { gap: 8 },
  progressText: { fontSize: 18, color: colors.ink },
  progressStrong: { color: colors.action, fontWeight: '700' },
  bar: { flexDirection: 'row', gap: 6 },
  barCell: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.sageTrack, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.action },
  barNow: { borderWidth: 2, borderColor: colors.action, backgroundColor: colors.surface },

  heroWrap: { gap: 10 },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pill: { backgroundColor: colors.action, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  pillNext: { backgroundColor: colors.sageSoft },
  pillText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  pillTextNext: { color: colors.actionDark },
  heroLabel: { fontSize: 17, fontWeight: '700', color: colors.ink },
  heroRule: { flex: 1, height: 1, backgroundColor: colors.rule },
  hero: { borderRadius: 16, padding: 18, gap: 14 },
  medRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  medInfo: { flex: 1, gap: 2 },
  medName: { fontSize: type.elderMed, lineHeight: 35 },
  medMeal: { fontSize: 16, color: colors.sub },
  medStatus: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  medStatusText: { flex: 1, fontSize: 16, color: colors.ink, fontWeight: '600' },

  unslotted: { fontSize: 22, paddingVertical: 6 },
  footerButtons: { gap: 10, marginTop: 4 }, // 위아래로: 큰 글씨·좁은 폰에서도 낱말이 끊기지 않게
});
