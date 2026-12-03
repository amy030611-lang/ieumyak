// src/screens/FamilyEntryScreen.js
//
// 첫 화면 ①: 가족 코드 입력 (처음 한 번만)
//  - 가족 코드가 있으면 → 입력하고 "참여하기"
//  - 우리 가족 첫 사용자라면 → "새 가족 만들기"
// 다음 화면(MemberPickScreen)에서 구성원 목록 중 나를 고릅니다.

import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { BigButton, Screen } from '../components/ui';
import { colors } from '../theme';
import { isFirebaseConfigured } from '../data/firebaseConfig';
import { createFamily, familyExists, normalizeFamilyCode } from '../data/store';
import { createDemoFamily } from '../dev/demoData';

export default function FamilyEntryScreen({ onEnter }) {
  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const configured = isFirebaseConfigured();

  const showNetworkError = (error) => {
    Alert.alert('연결 오류', `인터넷 연결과 firebaseConfig 값을 확인해 주세요.\n\n${String(error?.message ?? error)}`);
  };

  const handleJoin = async () => {
    const code = normalizeFamilyCode(codeInput);
    if (code.length !== 6) {
      Alert.alert('가족 코드를 확인해 주세요', '가족 코드는 6자리입니다.');
      return;
    }
    setLoading(true);
    try {
      if (!(await familyExists(code))) {
        Alert.alert('없는 가족 코드입니다', '보호자 화면에 표시된 코드를 다시 확인해 주세요.');
        return;
      }
      onEnter(code);
    } catch (error) {
      showNetworkError(error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    setLoading(true);
    try {
      const code = await createFamily();
      Alert.alert('가족 코드가 만들어졌습니다', `${code}\n\n다음 화면에서 가족 구성원(보호자, 어르신)을 추가하세요.`);
      onEnter(code);
    } catch (error) {
      showNetworkError(error);
    } finally {
      setLoading(false);
    }
  };

  // [개발자 전용] 데모 가족 만들기 (__DEV__: 개발용 앱에서만 true, 배포용 APK에서는 false)
  const handleDemo = () => {
    Alert.alert(
      '개발용 데모 가족을 만들까요?',
      '새 가족 코드에 가상 약·지난 6일 기록·인수인계가 만들어져요. 기존 가족 데이터는 건드리지 않아요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '만들기',
          onPress: async () => {
            setLoading(true);
            try {
              const code = await createDemoFamily();
              Alert.alert('데모 가족이 만들어졌어요', `${code}\n\n이 코드를 메모해 두고, 다른 폰에서도 이 코드로 참여하세요.`);
              onEnter(code);
            } catch (error) {
              showNetworkError(error);
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Screen title="가족 코드로 시작하기">
      {!configured && (
        <View style={styles.configWarning}>
          <Text style={styles.configWarningText}>
            Firebase 설정값이 아직 없습니다.{'\n'}
            src/data/firebaseConfig.js 파일에 값을 붙여넣어 주세요.
          </Text>
        </View>
      )}

      <Text style={styles.guide}>같은 가족 코드를 쓰는 폰끼리 약 목록, 복약 기록, 인수인계가 공유됩니다.</Text>

      <Text style={styles.label}>가족 코드</Text>
      <TextInput
        style={styles.input}
        value={codeInput}
        onChangeText={(text) => setCodeInput(normalizeFamilyCode(text))}
        placeholder="6자리 코드 (예: K7M2QX)"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
      />

      {loading ? (
        <ActivityIndicator size="large" />
      ) : (
        <>
          <BigButton title="가족 코드로 참여하기" onPress={handleJoin} disabled={!configured} />
          <BigButton title="새 가족 만들기" variant="secondary" onPress={handleCreate} disabled={!configured} />
        </>
      )}

      <Text style={styles.note}>시연용 앱 · 실제 개인정보 및 복약정보를 입력하지 마세요.</Text>

      {__DEV__ && configured && !loading ? (
        <View style={styles.dev}>
          <Text style={styles.devLabel}>개발자 전용 · 배포용 앱에서는 보이지 않아요</Text>
          <BigButton title="데모 가족 만들기" variant="text" onPress={handleDemo} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  guide: { fontSize: 16, color: colors.sub, lineHeight: 23 },
  label: { fontSize: 18, fontWeight: 'bold', marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 14,
    fontSize: 24,
    letterSpacing: 4,
    fontWeight: 'bold',
  },
  note: { fontSize: 14, color: colors.sub, lineHeight: 21 },
  dev: { borderTopWidth: 1, borderTopColor: colors.line, borderStyle: 'dashed', paddingTop: 10, marginTop: 6 },
  devLabel: { fontSize: 12, color: colors.sub, textAlign: 'center' },
  configWarning: { backgroundColor: colors.warningSoft, padding: 14, borderRadius: 10 },
  configWarningText: { fontSize: 15, color: '#8A4B00', lineHeight: 22 },
});
