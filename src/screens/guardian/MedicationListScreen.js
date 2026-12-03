// src/screens/guardian/MedicationListScreen.js
//
// 보호자 "약 관리" 탭
//  "어떤 약을 관리하는가"만 보여 줍니다. (지금 확인할 것은 "오늘" 탭)
//  - 약 등록 (이 화면의 핵심 행동)
//  - 복용 중 / 지난 약(기간 끝남·중단): 이름, 용도·함량·복용량, 시간대, 기간만
//    줄을 누르면 약 상세 → 살펴볼 증상·메모, 정보 수정, 복용 중단/다시 사용, 삭제
//  - 맨 아래 "어르신 폰 설정": 복약 시간 알림, 글자 크기

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import EmptyState from '../../components/EmptyState';
import { Banner, Block, Button, Divider, Icon, Screen, Section, StatusMark, MedName } from '../../components/ui';
import { colors } from '../../theme';
import { subscribeDisplaySettings, subscribeMedications, subscribeReminderSettings } from '../../data/store';
import { TEXT_SCALES } from '../../components/TextScale';
import { medicationState, periodText } from '../../data/period';
import { SLOTS as ALL_SLOTS } from '../../data/slots';
import { displayTime, parseTime } from '../../data/reminderPlan';
import { shortLine } from '../../data/medication';
import { slotLabel, sortSlots } from '../../data/slots';

export default function MedicationListScreen({ user, navigate, goBack }) {
  const [medications, setMedications] = useState([]);
  const [offline, setOffline] = useState(false);

  useEffect(
    () =>
      subscribeMedications((items, meta) => {
        setMedications(items);
        setOffline(meta.offline);
      }),
    []
  );

  const [reminder, setReminder] = useState(null);
  useEffect(() => subscribeReminderSettings((item) => setReminder(item)), []);
  const [display, setDisplay] = useState(null);
  useEffect(() => subscribeDisplaySettings((item) => setDisplay(item)), []);
  const scaleLabel = TEXT_SCALES.find((option) => option.value === (display?.elderTextScale ?? 1))?.label ?? '보통';
  // 짧게: "아침 9:00 외 3개" (자세한 시각은 알림 설정 화면에서)
  const reminderSlots = ALL_SLOTS.filter((slot) => parseTime(reminder?.times?.[slot.key]));
  const reminderText = reminder?.enabled
    ? reminderSlots.length === 0
      ? '켜짐 · 시각 없음'
      : `${reminderSlots[0].label} ${displayTime(reminder.times[reminderSlots[0].key])}${
          reminderSlots.length > 1 ? ` 외 ${reminderSlots.length - 1}개` : ''
        }`
    : '꺼짐';

  const activeList = medications.filter((medication) => medicationState(medication) === 'active');
  const pastList = medications.filter((medication) => ['ended', 'stopped'].includes(medicationState(medication)));

  const renderRow = (medication, index) => {
    const state = medicationState(medication);
    const period = periodText(medication);
    const slots = sortSlots(medication.slots ?? []);
    return (
      <View key={medication.id}>
        {index > 0 ? <Divider inset={16} /> : null}
        <Pressable
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          onPress={() => navigate('GuardianMedication', { medicationId: medication.id })}
          accessibilityRole="button"
          accessibilityLabel={`${medication.name} 약 정보 보기`}
        >
          <View style={styles.rowMain}>
            <MedName style={[styles.name, state !== 'active' && styles.inactive]}>{medication.name}</MedName>
            {[medication.purpose, shortLine(medication)].filter(Boolean).length > 0 ? (
              <Text style={styles.sub}>{[medication.purpose, shortLine(medication)].filter(Boolean).join(' · ')}</Text>
            ) : null}
            <Text style={styles.timing}>
              {slots.length > 0 ? slots.map(slotLabel).join(' · ') : '시간대 없음'}
              {state === 'stopped' ? ' · 복용 중단' : period ? ` · ${period}` : ''}
            </Text>
            {medication._pending ? (
              <View style={styles.pendingRow}>
                <StatusMark kind="pending" size={12} />
                <Text style={styles.pendingText}>동기화 대기 중</Text>
              </View>
            ) : null}
          </View>
          <Icon name="chevron-forward" size={20} color={colors.sub} />
        </Pressable>
      </View>
    );
  };

  return (
    <Screen title="약 관리" onBack={goBack}>
      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 정보가 최신이 아닐 수 있어요." /> : null}
      <Button title="약 등록" icon="add" onPress={() => navigate('RegisterMedication')} />

      <Section label={`복용 중 ${activeList.length}`}>
        {activeList.length === 0 ? (
          <EmptyState
            icon="medkit-outline"
            title="복용 중인 약이 없어요"
            description="위의 '약 등록'에서 약봉투를 찍거나 직접 입력해 등록해 주세요."
          />
        ) : (
          <Block>{activeList.map(renderRow)}</Block>
        )}
      </Section>

      {pastList.length > 0 ? (
        <Section label={`지난 약 ${pastList.length}`}>
          <Block>{pastList.map(renderRow)}</Block>
        </Section>
      ) : null}

      <Section label="어르신 폰 설정">
        <Block>
          <Pressable
            onPress={() => navigate('ReminderSettings')}
            style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Icon name="notifications-outline" size={20} color={colors.sub} />
            <Text style={styles.settingTitle}>복약 시간 알림</Text>
            <Text style={styles.settingValue}>{reminderText}</Text>
            <Icon name="chevron-forward" size={18} color={colors.sub} />
          </Pressable>
          <Divider inset={16} />
          <Pressable
            onPress={() => navigate('ElderDisplaySettings')}
            style={({ pressed }) => [styles.settingRow, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Icon name="text-outline" size={20} color={colors.sub} />
            <Text style={styles.settingTitle}>글자 크기</Text>
            <Text style={styles.settingValue}>{scaleLabel}</Text>
            <Icon name="chevron-forward" size={18} color={colors.sub} />
          </Pressable>
        </Block>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
  rowMain: { flex: 1, paddingVertical: 13, paddingHorizontal: 16, gap: 3 },
  pressed: { backgroundColor: colors.pressed },
  name: { fontSize: 19, lineHeight: 26 },
  inactive: { color: colors.sub },
  sub: { fontSize: 14, color: colors.sub },
  timing: { fontSize: 13.5, color: colors.ink },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pendingText: { fontSize: 13, color: colors.warningInk, fontWeight: '600' },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 16 },
  settingTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  settingValue: { flex: 1, fontSize: 13, color: colors.sub, textAlign: 'right' },
});
