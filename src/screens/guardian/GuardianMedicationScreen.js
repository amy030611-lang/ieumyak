// src/screens/guardian/GuardianMedicationScreen.js
//
// 보호자 · 약 상세 (약 관리 목록에서 약을 누르면)
//   등록할 때처럼 "누가 보는 정보인지"로 나눠 보여 줍니다.
//     복약 정보: 함량, 복용량, 시간대, 복용 기간, 음성 안내 (어르신 화면·음성에 쓰임)
//     추가 정보: 용도, 살펴볼 증상, 보호자 메모, 다른 이름 (보호자만 봄)
//   아래: [정보 수정] / [복용 중단] 또는 [다시 사용] / [삭제]
//
// 복용 중단: 오늘부터 다시 사용하기 전까지 일정·알림·어르신 화면에서 빠지고 "지난 약"으로 내려갑니다.
// 다시 사용: 다시 사용한 날부터 일정에 다시 들어갑니다. (중단 기간은 기록 현황에서 빠짐)
// 삭제    : 복용 중인 약은 먼저 [복용 중단]을 안내. 중단했거나 기간이 끝난 약만 목록에서 숨깁니다. 문서를 지우지 않고 보관해서
//           지난 복약 기록, 7일 기록 현황, 인수인계에 남은 약 이름은 그대로입니다.

import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Banner, Block, Button, Divider, Screen, Section, MedName } from '../../components/ui';
import SaveStatus, { useSaveStatus } from '../../components/SaveStatus';
import { colors } from '../../theme';
import { hideMedication, resumeMedication, stopMedication, subscribeMedications } from '../../data/store';
import { medicationState, periodText, shortDate } from '../../data/period';
import { frequencyOf, mealText, slotsText } from '../../data/medication';

function InfoRow({ label, value, empty = '없음' }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, !value && styles.infoEmpty]}>{value || empty}</Text>
    </View>
  );
}

function Rows({ items }) {
  return items.map((item, index) => (
    <View key={item.label}>
      {index > 0 ? <Divider inset={16} /> : null}
      <InfoRow {...item} />
    </View>
  ));
}

export default function GuardianMedicationScreen({ user, params, navigate, goBack }) {
  const [medications, setMedications] = useState(null);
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

  const medication = medications?.find((item) => item.id === params?.medicationId) ?? null;

  if (medications === null) {
    return (
      <Screen title="약 정보" onBack={goBack}>
        <ActivityIndicator size="large" color={colors.action} />
      </Screen>
    );
  }
  if (!medication || medication.hidden) {
    return (
      <Screen title="약 정보" onBack={goBack}>
        <Text style={styles.missing}>목록에서 삭제된 약이에요. 지난 복약 기록과 인수인계에는 남아 있어요.</Text>
        <Button title="약 관리로 돌아가기" variant="secondary" onPress={goBack} />
      </Screen>
    );
  }

  const state = medicationState(medication);
  const period = periodText(medication);
  const stateLine = [
    state === 'active' ? '복용 중' : state === 'stopped' ? '복용 중단' : '복용 기간 끝남',
    medication.startDate ? `${shortDate(medication.startDate)}부터` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const stop = () =>
    Alert.alert(
      '복용을 중단할까요?',
      `${medication.name}이(가) 오늘부터 다시 사용하기 전까지 복약 일정과 알림, 어르신 화면에서 빠져요. 지난 복약 기록과 인수인계는 그대로 남아요.`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '복용 중단',
          style: 'destructive',
          onPress: () => save.run(() => stopMedication(medication, user.name), { canQueue: true }),
        },
      ]
    );

  const reuse = () =>
    Alert.alert(
      '다시 사용할까요?',
      state === 'ended'
        ? '오늘부터 기간 없이 다시 일정에 넣어요. 기간이 필요하면 [정보 수정]에서 정해 주세요.'
        : '오늘부터 다시 일정과 알림에 넣어요. 중단했던 날들은 기록 현황에서 빠져요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '다시 사용', onPress: () => save.run(() => resumeMedication(medication, user.name), { canQueue: true }) },
      ]
    );

  const remove = () =>
    state === 'active'
      ? Alert.alert('먼저 복용을 중단해 주세요', '복용 중인 약은 삭제할 수 없어요. [복용 중단] 후에 삭제해 주세요.')
      : Alert.alert(
          '약 목록에서 삭제할까요?',
          `${medication.name}을(를) 약 관리 목록에서 지워요. 지난 복약 기록과 인수인계에는 약 이름이 그대로 남아요.`,
          [
            { text: '취소', style: 'cancel' },
            {
              text: '삭제',
              style: 'destructive',
              onPress: () =>
                save.run(() => hideMedication(medication, user.name), { canQueue: true }).then((result) => result.ok && goBack()),
            },
          ]
        );

  const timing = [slotsText(medication), frequencyOf(medication), mealText(medication)].filter(Boolean).join(' · ');

  return (
    <Screen title="약 정보" onBack={goBack}>
      {offline ? <Banner text="인터넷 연결을 확인해 주세요. 보이는 정보가 최신이 아닐 수 있어요." /> : null}

      <View style={styles.head}>
        <MedName style={styles.name}>{medication.name}</MedName>
        <Text style={styles.state}>{stateLine}</Text>
      </View>

      <Section label="복약 정보">
        <Block>
          <Rows
            items={[
              { label: '함량', value: medication.strength },
              { label: '복용량', value: medication.dose ? `1회 ${medication.dose}` : '' },
              { label: '시간대', value: timing, empty: '시간대 없음 · 정보 수정에서 골라 주세요' },
              { label: '복용 기간', value: period, empty: '계속 먹는 약' },
              { label: '음성 안내', value: medication.instructions },
            ]}
          />
        </Block>
      </Section>

      <Section label="추가 정보">
        <Block>
          <Rows
            items={[
              { label: '용도', value: medication.purpose },
              { label: '살펴볼 증상', value: (medication.watchSymptoms ?? []).join(', ') },
              { label: '보호자 메모', value: medication.guardianNote },
              { label: '다른 이름', value: (medication.aliases ?? []).join(', ') },
            ]}
          />
        </Block>
      </Section>

      <SaveStatus state={save.state} onRetry={save.retry} />

      <Button
        title="정보 수정"
        icon="create-outline"
        onPress={() => navigate('RegisterMedication', { medicationId: medication.id })}
      />
      <View style={styles.actions}>
        {state === 'active' ? (
          <Button style={styles.flex} title="복용 중단" variant="danger" onPress={stop} disabled={save.busy} />
        ) : (
          <Button style={styles.flex} title="다시 사용" variant="secondary" onPress={reuse} disabled={save.busy} />
        )}
        <Button style={styles.flex} title="삭제" variant="secondary" onPress={remove} disabled={save.busy} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 2 },
  name: { fontSize: 26, lineHeight: 34 },
  state: { fontSize: 14, color: colors.sub },
  missing: { fontSize: 16, color: colors.sub },
  infoRow: { flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  infoLabel: { width: 84, flexShrink: 0, fontSize: 14, color: colors.sub },
  infoValue: { flex: 1, fontSize: 15, color: colors.ink, lineHeight: 21 },
  infoEmpty: { color: colors.sub },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
