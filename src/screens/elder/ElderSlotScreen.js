// src/screens/elder/ElderSlotScreen.js
//
// 시간표에서 시간대(예: 점심)를 누르면 열리는 화면.
// 그 시간대 약을 하나씩 보고, 듣고, 기록하거나 잘못 누른 기록을 고칠 수 있습니다.
// (지난 시간대에 드셨는데 기록을 못 했을 때 "기록하기"로 들어오는 곳)

import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import EmptyState from '../../components/EmptyState';
import { Banner, Block, Divider, Hint, Screen } from '../../components/ui';
import DoseRow from '../../components/DoseRow';
import SpeechButton from '../../components/SpeechButton';
import { colors, slotColors } from '../../theme';
import { filterTodayLogs, subscribeMedicationLogs, subscribeMedications } from '../../data/store';
import { buildSlotSummary, buildTodayStatus, slotLabel } from '../../data/slots';
import { buildSlotSpeechText } from '../../data/medication';
import { useScaledStyles } from '../../components/TextScale';

export default function ElderSlotScreen({ user, params, goBack }) {
  const styles = useScaledStyles(baseStyles);
  const slotKey = params?.slotKey;
  const [medications, setMedications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [offline, setOffline] = useState(false);

  useEffect(
    () =>
      subscribeMedications((items, meta) => {
        setMedications(items);
        setOffline(meta.offline);
      }),
    []
  );
  useEffect(() => subscribeMedicationLogs((items) => setLogs(items)), []);

  const slot = buildSlotSummary(buildTodayStatus(medications, filterTodayLogs(logs))).find(
    (summary) => summary.slotKey === slotKey
  );
  const label = slotLabel(slotKey);

  return (
    <Screen title={`${label} 약`} onBack={goBack}>
      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 정보가 최신이 아닐 수 있어요." /> : null}

      {!slot ? (
        <EmptyState
          size="lg"
          icon="time-outline"
          title={`${label}에 드실 약이 없어요`}
          description="다른 시간대는 홈의 '오늘 시간표'에서 볼 수 있어요."
        />
      ) : (
        <>
          <View style={styles.summaryRow}>
            <View style={[styles.dot, { backgroundColor: slotColors[slotKey]?.dot ?? colors.sub }]} />
            <Text style={styles.summary}>
              {slot.total}개 중 {slot.done}개 기록했어요
            </Text>
          </View>
          <SpeechButton
            text={buildSlotSpeechText(
              label,
              slot.items.map((item) => item.medication)
            )}
            label={`${label} 약 전체 듣기`}
          />
          <Block style={styles.list}>
            {slot.items.map((item, index) => (
              <View key={item.medication.id}>
                {index > 0 ? <Divider dashed /> : null}
                <DoseRow medication={item.medication} slotKey={slotKey} log={item.log} corrected={item.corrected} user={user} />
              </View>
            ))}
          </Block>
          <Hint>
            지난 시간대 약은 실제로 드신 경우에만 기록해 주세요. 놓친 약을 지금 드셔도 되는지는 보호자나 약사에게 물어보세요.
          </Hint>
        </>
      )}
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  summary: { fontSize: 19, color: colors.ink, fontWeight: '600' },
  list: { paddingHorizontal: 18 },
});
