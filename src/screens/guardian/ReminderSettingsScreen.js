// src/screens/guardian/ReminderSettingsScreen.js
//
// 복약 시간 알림 설정 (보호자)
//  - 보호자가 시간대마다 알림 시각을 직접 정합니다. (앱이 복용 시각을 정하지 않음)
//  - 저장하면 Firestore 에 올라가고, 어르신 폰이 그 설정을 받아 자기 폰에 매일 알림을 예약합니다.
//  - 어르신 폰이 예약을 마치면 "어르신 폰에 반영됨"이 표시됩니다.
//  - 알림 문구는 복용법 없이 고정: "저녁 복약 안내를 확인할 시간이에요"

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Banner, Block, Button, Divider, Hint, Icon, Screen, Section, StatusMark } from '../../components/ui';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import { colors, slotColors } from '../../theme';
import { saveReminderSettings, subscribeMedications, subscribeReminderSettings, subscribeReminderStatus } from '../../data/store';
import { SLOTS } from '../../data/slots';
import { dateKeyOf, isCurrentOn } from '../../data/period';
import { START_TIMES, displayTime, formatTime, parseTime, reminderBody } from '../../data/reminderPlan';

function formatDateTime(ms) {
  return new Date(ms).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function Stepper({ text, onMinus, onPlus, label }) {
  return (
    <View style={styles.stepper}>
      <Pressable onPress={onMinus} style={styles.stepButton} hitSlop={4} accessibilityLabel={`${label} 줄이기`}>
        <Icon name="remove" size={20} color={colors.ink} />
      </Pressable>
      <Text style={styles.stepText}>{text}</Text>
      <Pressable onPress={onPlus} style={styles.stepButton} hitSlop={4} accessibilityLabel={`${label} 늘리기`}>
        <Icon name="add" size={20} color={colors.ink} />
      </Pressable>
    </View>
  );
}

export default function ReminderSettingsScreen({ user, goBack }) {
  const [medications, setMedications] = useState([]);
  const [remote, setRemote] = useState(undefined);
  const [status, setStatus] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [times, setTimes] = useState({});
  const [dirty, setDirty] = useState(false);
  const [showPreview, setShowPreview] = useState(false); // 알림 미리보기는 필요할 때만 펼침
  const save = useSaveStatus();
  const loaded = useRef(false);

  useEffect(() => subscribeMedications((items) => setMedications(items)), []);
  useEffect(() => subscribeReminderStatus((item) => setStatus(item)), []);
  useEffect(
    () =>
      subscribeReminderSettings((item) => {
        setRemote(item);
        // 처음 한 번만 화면 값으로 가져옴 (수정 중인 값을 덮어쓰지 않도록)
        if (!loaded.current) {
          loaded.current = true;
          setEnabled(item?.enabled ?? false);
          setTimes(item?.times ?? {});
        }
      }),
    []
  );

  const today = dateKeyOf(new Date());
  const active = medications.filter((medication) => isCurrentOn(medication, today));
  const medNames = (slotKey) =>
    active.filter((medication) => (medication.slots ?? []).includes(slotKey)).map((medication) => medication.name);

  const change = (updater) => {
    updater();
    setDirty(true);
  };

  const setSlotOn = (slotKey, on) =>
    change(() => setTimes((previous) => ({ ...previous, [slotKey]: on ? START_TIMES[slotKey] : null })));

  const shift = (slotKey, field, delta) =>
    change(() =>
      setTimes((previous) => {
        const time = parseTime(previous[slotKey]) ?? parseTime(START_TIMES[slotKey]);
        if (field === 'hour') time.hour = (time.hour + delta + 24) % 24;
        else time.minute = (time.minute + delta + 60) % 60;
        return { ...previous, [slotKey]: formatTime(time) };
      })
    );

  const handleSave = async () => {
    const clean = {};
    for (const slot of SLOTS) clean[slot.key] = parseTime(times[slot.key]) ? times[slot.key] : null;
    const result = await save.run(() => saveReminderSettings({ enabled, times: clean }, user.name), { canQueue: true });
    if (result.ok) setDirty(false);
  };

  // 어르신 폰 반영 상태
  let applied = null;
  if (remote && status) {
    const upToDate = (status.settingsUpdatedAt ?? 0) >= (remote.updatedAt ?? 0);
    if (status.permission === 'denied') applied = 'denied';
    else if (upToDate) applied = 'applied';
    else applied = 'waiting';
  } else if (remote) {
    applied = 'waiting';
  }

  return (
    <Screen
      title="복약 시간 알림"
      onBack={goBack}
      footer={
        <>
          <SaveStatus state={save.state} onRetry={save.retry} />
          <Button title={save.busy ? '저장 중…' : '저장'} onPress={handleSave} disabled={save.busy || !dirty} />
        </>
      }
    >
      <Block style={styles.switchRow}>
        <View style={styles.flex}>
          <Text style={styles.switchTitle}>복약 시간 알림 사용</Text>
          <Text style={styles.switchSub}>정한 시각에 어르신 폰으로 알림이 와요</Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={(value) => change(() => setEnabled(value))}
          trackColor={{ true: colors.action, false: colors.line }}
          thumbColor="#FFFFFF"
          accessibilityLabel="복약 시간 알림 사용"
        />
      </Block>

      {enabled ? (
        <Section label="시간대별 알림 시각">
          <Block>
            {SLOTS.map((slot, index) => {
              const names = medNames(slot.key);
              const on = parseTime(times[slot.key]) !== null;
              const time = parseTime(times[slot.key]);
              return (
                <View key={slot.key}>
                  {index > 0 ? <Divider inset={16} /> : null}
                  <View style={styles.slotBlock}>
                    <View style={styles.slotHead}>
                      <View style={[styles.dot, { backgroundColor: slotColors[slot.key].dot }]} />
                      <View style={styles.flex}>
                        <Text style={[styles.slotTitle, { color: slotColors[slot.key].text }]}>{slot.label}</Text>
                        <Text style={styles.slotMeds}>
                          {names.length > 0 ? names.join(', ') : '이 시간대에 복용 중인 약이 없어요'}
                        </Text>
                      </View>
                      <Switch
                        value={on}
                        onValueChange={(value) => setSlotOn(slot.key, value)}
                        trackColor={{ true: colors.action, false: colors.line }}
                        thumbColor="#FFFFFF"
                        accessibilityLabel={`${slot.label} 알림`}
                      />
                    </View>
                    {on ? (
                      <View style={styles.timeRow}>
                        <Text style={styles.timeBig}>{displayTime(times[slot.key])}</Text>
                        <View style={styles.steppers}>
                          <Stepper
                            label={`${slot.label} 시`}
                            text={`${time.hour}시`}
                            onMinus={() => shift(slot.key, 'hour', -1)}
                            onPlus={() => shift(slot.key, 'hour', 1)}
                          />
                          <Stepper
                            label={`${slot.label} 분`}
                            text={`${String(time.minute).padStart(2, '0')}분`}
                            onMinus={() => shift(slot.key, 'minute', -10)}
                            onPlus={() => shift(slot.key, 'minute', 10)}
                          />
                        </View>
                        {names.length === 0 ? <Text style={styles.slotWarn}>약이 없는 시간대라 알림이 가지 않아요.</Text> : null}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Block>
        </Section>
      ) : null}

      {enabled ? (
        <View style={styles.previewWrap}>
          <Pressable
            onPress={() => setShowPreview((value) => !value)}
            hitSlop={6}
            style={styles.previewToggle}
            accessibilityRole="button"
            accessibilityState={{ expanded: showPreview }}
          >
            <Text style={styles.previewToggleText}>알림 미리보기</Text>
            <Icon name={showPreview ? 'chevron-up' : 'chevron-down'} size={16} color={colors.sub} />
          </Pressable>
          {showPreview ? (
            <Block style={styles.preview}>
              <Text style={styles.previewTitle}>복약 안내</Text>
              <Text style={styles.previewBody}>{reminderBody('저녁')}</Text>
            </Block>
          ) : null}
        </View>
      ) : null}

      {/* 어르신 폰 반영 상태 */}
      {applied === 'applied' ? (
        <View style={styles.applied}>
          <StatusMark kind="reviewed" size={14} />
          <Text style={styles.appliedText}>
            {['어르신 폰에 반영됨', status.appliedBy, status.appliedAt ? formatDateTime(status.appliedAt) : null]
              .filter(Boolean)
              .join(' · ')}
            {status.scheduled?.length > 0
              ? `\n예약: ${status.scheduled.map((item) => `${SLOTS.find((slot) => slot.key === item.slotKey)?.label} ${displayTime(item.time)}`).join(', ')}`
              : '\n예약된 알림 없음'}
          </Text>
        </View>
      ) : null}
      {applied === 'waiting' ? (
        <Banner tone="warning" text="어르신 폰에 아직 반영되지 않았어요. 어르신 폰에서 앱을 한 번 열면 반영돼요." />
      ) : null}
      {applied === 'denied' ? (
        <Banner tone="danger" text="어르신 폰에서 알림이 꺼져 있어요. 휴대폰 설정 → 애플리케이션 → 이 앱 → 알림을 켜 주세요." />
      ) : null}
      <Hint>약봉투·처방에 따라 알림 시각을 설정해 주세요.</Hint>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  previewWrap: { gap: 8 },
  previewToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 4 },
  previewToggleText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  switchRow: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  switchTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  switchSub: { fontSize: 14, color: colors.sub },

  slotBlock: { paddingHorizontal: 16, paddingVertical: 12, gap: 10 },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  slotTitle: { fontSize: 16, fontWeight: '700' },
  slotMeds: { fontSize: 13, color: colors.sub },
  timeRow: { gap: 8, paddingLeft: 19 },
  timeBig: { fontSize: 26, fontWeight: '700', color: colors.ink },
  steppers: { flexDirection: 'row', gap: 10 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  stepButton: { width: 44, height: 42, alignItems: 'center', justifyContent: 'center' },
  stepText: { minWidth: 46, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.ink },
  slotWarn: { fontSize: 13, color: colors.warningInk },

  preview: { padding: 14, gap: 2 },
  previewTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  previewBody: { fontSize: 15, color: colors.sub },

  applied: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  appliedText: { flex: 1, fontSize: 14, color: colors.ink, lineHeight: 20 },
});
