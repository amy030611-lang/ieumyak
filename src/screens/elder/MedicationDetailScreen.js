// src/screens/elder/MedicationDetailScreen.js
//
// 약 하나의 등록 정보 + 음성 안내 + 시간대별 오늘 기록
// (약봉투로 찾기, 전체 약 목록에서 들어오는 화면)
// 음성으로 읽는 글은 반드시 보호자가 등록한 내용입니다.

import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Block, Divider, Screen, Section, MedName } from '../../components/ui';
import SpeechButton from '../../components/SpeechButton';
import DoseRow from '../../components/DoseRow';
import { colors, type } from '../../theme';
import { filterTodayLogs, getMedication, subscribeMedicationLogs } from '../../data/store';
import { findSlotLog, slotLabel, sortSlots } from '../../data/slots';
import { buildSpeechText, frequencyOf, mealText } from '../../data/medication';
import { useScaledStyles } from '../../components/TextScale';

function InfoLine({ label, value }) {
  const styles = useScaledStyles(baseStyles);
  if (!value) return null;
  return (
    <View style={styles.infoLine}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export default function MedicationDetailScreen({ user, params, goBack }) {
  const styles = useScaledStyles(baseStyles);
  const medicationId = params?.medicationId;
  const [medication, setMedication] = useState(undefined); // undefined = 불러오는 중, null = 없음
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    if (!medicationId) return undefined;
    getMedication(medicationId)
      .then(setMedication)
      .catch((error) => {
        console.error('[Firestore] 약 정보 불러오기 오류:', error);
        setMedication(null);
      });
    return subscribeMedicationLogs((items) => setLogs(items));
  }, [medicationId]);

  if (medication === undefined) {
    return (
      <Screen title="약 정보" onBack={goBack}>
        <ActivityIndicator size="large" color={colors.action} />
      </Screen>
    );
  }

  if (!medication) {
    return (
      <Screen title="약 정보" onBack={goBack}>
        <Text style={styles.body}>약 정보를 불러오지 못했어요.</Text>
      </Screen>
    );
  }

  const todayLogs = filterTodayLogs(logs);
  const slotKeys = sortSlots(medication.slots ?? []);
  const rows = slotKeys.length > 0 ? slotKeys : [null];
  const slotsLine =
    slotKeys.length > 0 ? `${slotKeys.map(slotLabel).join(' · ')} (${frequencyOf(medication)})` : frequencyOf(medication);

  return (
    <Screen title="약 정보" onBack={goBack}>
      <MedName style={styles.name}>{medication.name}</MedName>

      <View style={styles.info}>
        <InfoLine label="어디에" value={medication.purpose ? `${medication.purpose} 약` : ''} />
        <InfoLine label="함량" value={medication.strength} />
        <InfoLine label="한 번에" value={medication.dose} />
        <InfoLine label="시간대" value={slotsLine} />
        <InfoLine label="식사" value={mealText(medication)} />
      </View>
      {medication.instructions ? <Text style={styles.note}>{medication.instructions}</Text> : null}

      <SpeechButton text={buildSpeechText(medication)} />

      <Section label="오늘 기록">
        <Block style={styles.list}>
          {rows.map((slotKey, index) => {
            const { log, corrected } = findSlotLog(todayLogs, medication.id, slotKey);
            return (
              <View key={slotKey ?? 'none'}>
                {index > 0 ? <Divider dashed /> : null}
                <DoseRow
                  medication={medication}
                  title={slotKey ? slotLabel(slotKey) : '오늘'}
                  showSubline={false}
                  showSpeech={false}
                  slotHeading
                  slotKey={slotKey}
                  log={log}
                  corrected={corrected}
                  user={user}
                />
              </View>
            );
          })}
        </Block>
      </Section>
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  name: { fontSize: 32, lineHeight: 42 },
  body: { fontSize: type.elderBody, color: colors.ink },
  info: { gap: 2 },
  infoLine: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  infoLabel: { width: 80, flexShrink: 0, fontSize: 18, color: colors.sub },
  infoValue: { flex: 1, fontSize: 20, fontWeight: '600', color: colors.ink },
  note: { fontSize: 19, color: colors.ink, lineHeight: 28 },
  list: { paddingHorizontal: 18 },
});
