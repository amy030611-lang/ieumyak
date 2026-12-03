// src/screens/elder/ScanAndTakeScreen.js
//
// 약봉투로 "등록된 약"을 찾는 보조 기능
//
// 안전 원칙
//  - OCR이 약을 하나만 찾아도 바로 넘어가지 않습니다. 항상 "이 약이 맞나요?"를 보여 주고
//    사용자가 눌러야 다음 화면으로 갑니다. (검색 결과가 하나라는 것이 맞는 약이라는 증거는 아님)
//  - 이름은 같지만 함량이 다르면 "일치"로 보지 않고 주의 목록으로 따로 보여 줍니다.
//  - 못 찾으면 "확인하지 못했어요" + 전체 약 목록으로 안내합니다.
// 약의 성분·실제 알약·처방 적절성을 판정하는 기능이 아닙니다.

import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { Banner, Block, Button, Divider, Hint, Icon, Screen, Section, MedName } from '../../components/ui';
import { colors } from '../../theme';
import { recognizeKoreanText } from '../../ocr/recognizeKoreanText';
import { matchMedication } from '../../ocr/matchMedication';
import { subscribeMedications } from '../../data/store';
import { shortLine, slotsText } from '../../data/medication';
import { useScaledStyles } from '../../components/TextScale';

export default function ScanAndTakeScreen({ navigate, goBack }) {
  const styles = useScaledStyles(baseStyles);
  const [medications, setMedications] = useState([]);
  const [photoUri, setPhotoUri] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => subscribeMedications((items) => setMedications(items)), []);

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('카메라 권한이 필요해요', '설정에서 카메라 사용을 허용해 주세요.');
        return;
      }
      const picked = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
      if (picked.canceled || !picked.assets?.[0]) return;

      const uri = picked.assets[0].uri;
      setPhotoUri(uri);
      setResult(null);
      setError('');
      setLoading(true);
      try {
        const ocr = await recognizeKoreanText(uri);
        if (ocr.lines.length === 0) {
          setError('글자를 읽지 못했어요. 밝은 곳에서 글자가 크게 보이게 다시 찍어 주세요.');
          return;
        }
        setResult({ ...matchMedication(ocr.lines, medications), lines: ocr.lines });
      } finally {
        setLoading(false);
      }
    } catch (caught) {
      setLoading(false);
      setError(String(caught?.message ?? caught));
    }
  };

  const open = (medication) => navigate('MedicationDetail', { medicationId: medication.id });

  const renderList = (list, warning) => (
    <Block tone={warning ? 'warning' : undefined}>
      {list.map((medication, index) => (
        <View key={medication.id}>
          {index > 0 ? <Divider inset={18} /> : null}
          <Pressable onPress={() => open(medication)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View style={styles.rowText}>
              <MedName style={styles.name}>{medication.name}</MedName>
              {shortLine(medication) ? <Text style={styles.sub}>{shortLine(medication)}</Text> : null}
              {slotsText(medication) ? <Text style={styles.sub}>{slotsText(medication)}</Text> : null}
            </View>
            <Text style={styles.rowAction}>{warning ? '확인' : '이 약이에요'}</Text>
            <Icon name="chevron-forward" size={20} color={colors.action} />
          </Pressable>
        </View>
      ))}
    </Block>
  );

  const nothingFound = result && result.matched.length === 0 && result.strengthMismatch.length === 0;

  return (
    <Screen title="약봉투로 찾기" onBack={goBack} subtitle="약 이름이 크게 보이게 찍어 주세요. 사진은 폰 안에서만 읽어요.">
      <Button
        title={photoUri ? '다시 찍기' : '약봉투 찍기'}
        icon="camera-outline"
        size="xl"
        variant={result ? 'secondary' : 'primary'}
        onPress={takePhoto}
        disabled={loading}
      />

      {photoUri ? <Image source={{ uri: photoUri }} style={styles.image} /> : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.action} />
          <Text style={styles.sub}>글자를 읽는 중이에요…</Text>
        </View>
      ) : null}

      {error ? <Banner tone="danger" text={error} /> : null}

      {result && result.matched.length > 0 ? (
        <Section label="이 약이 맞나요?">
          <Hint>약봉투의 이름과 같은지 보고 눌러 주세요.</Hint>
          {renderList(result.matched, false)}
        </Section>
      ) : null}

      {result && result.strengthMismatch.length > 0 ? (
        <Section label="함량이 다를 수 있어요">
          <Banner tone="warning" text="약봉투에서 읽은 함량이 등록된 함량과 달라요. 보호자와 확인해 주세요." />
          {renderList(result.strengthMismatch, true)}
        </Section>
      ) : null}

      {nothingFound ? (
        <>
          <Banner tone="danger" text="복약 정보를 정확히 확인하지 못했어요." />
          <Button
            title="전체 약에서 고르기"
            icon="list-outline"
            variant="secondary"
            onPress={() => navigate('SelectMedication')}
          />
        </>
      ) : null}

      {result ? <Hint>읽은 글자: {result.lines.join(' / ')}</Hint> : null}
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  image: { width: '100%', height: 170, resizeMode: 'contain', backgroundColor: colors.line, borderRadius: 12 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 18 },
  pressed: { backgroundColor: colors.pressed },
  rowText: { flex: 1, gap: 2 },
  name: { fontSize: 25, lineHeight: 33 },
  sub: { fontSize: 16, color: colors.sub },
  rowAction: { fontSize: 16, fontWeight: '700', color: colors.action },
});
