// src/screens/elder/SelectMedicationScreen.js
//
// 복용 중인 약 전체 목록 (카드 대신 한 묶음 안의 목록)
// 누르면 약 정보·음성 안내·기록 화면으로 갑니다.

import { dateKeyOf, isCurrentOn } from '../../data/period';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import EmptyState from '../../components/EmptyState';
import { Block, Divider, Icon, Screen, MedName } from '../../components/ui';
import { colors, slotColors } from '../../theme';
import { subscribeMedications } from '../../data/store';
import { shortLine } from '../../data/medication';
import { slotLabel, sortSlots } from '../../data/slots';
import { useScaledStyles } from '../../components/TextScale';

export default function SelectMedicationScreen({ navigate, goBack }) {
  const styles = useScaledStyles(baseStyles);
  const [medications, setMedications] = useState([]);

  useEffect(() => subscribeMedications((items) => setMedications(items)), []);

  const today = dateKeyOf(new Date());
  const activeList = medications.filter((medication) => isCurrentOn(medication, today));

  return (
    <Screen title="전체 약" onBack={goBack}>
      {activeList.length === 0 ? (
        <EmptyState
          size="lg"
          icon="medkit-outline"
          title="아직 등록된 약이 없어요"
          description="보호자가 약을 등록하면 여기에 보여요."
        />
      ) : (
        <Block>
          {activeList.map((medication, index) => (
            <View key={medication.id}>
              {index > 0 ? <Divider inset={18} /> : null}
              <Pressable
                onPress={() => navigate('MedicationDetail', { medicationId: medication.id })}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View style={styles.text}>
                  <MedName style={styles.name}>{medication.name}</MedName>
                  {shortLine(medication) ? <Text style={styles.sub}>{shortLine(medication)}</Text> : null}
                  <View style={styles.slots}>
                    {sortSlots(medication.slots ?? []).map((key) => (
                      <View key={key} style={styles.slot}>
                        <View style={[styles.dot, { backgroundColor: slotColors[key].dot }]} />
                        <Text style={[styles.slotText, { color: slotColors[key].text }]}>{slotLabel(key)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
                <Icon name="chevron-forward" size={22} color={colors.sub} />
              </Pressable>
            </View>
          ))}
        </Block>
      )}
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 18, gap: 10 },
  pressed: { backgroundColor: colors.pressed },
  text: { flex: 1, gap: 4 },
  name: { fontSize: 25, lineHeight: 33 },
  sub: { fontSize: 17, color: colors.sub },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  slotText: { fontSize: 16, fontWeight: '700' },
});
