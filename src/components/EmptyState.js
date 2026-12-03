// src/components/EmptyState.js
//
// 아직 내용이 없을 때 보여 주는 안내 (글자만 덩그러니 있지 않도록)
//   작은 선 아이콘 + 한 줄 제목 + 짧은 설명 + (있으면) 다음 행동 버튼
// 그림·일러스트는 넣지 않고 앱 아이콘과 같은 선 아이콘만 씁니다.
//
// size: 'md'(보호자) | 'lg'(어르신, 글자 크게)

import { StyleSheet, Text, View } from 'react-native';
import { Button, Icon } from './ui';
import { colors } from '../theme';
import { useScaledStyles } from './TextScale';

export default function EmptyState({ icon, title, description, actionTitle, onAction, size = 'md' }) {
  const styles = useScaledStyles(baseStyles);
  const large = size === 'lg';
  return (
    <View style={[styles.box, large && styles.boxLarge]}>
      <View style={[styles.circle, large && styles.circleLarge]}>
        <Icon name={icon} size={large ? 30 : 24} color={colors.action} />
      </View>
      <Text style={[styles.title, large && styles.titleLarge]}>{title}</Text>
      {description ? <Text style={[styles.description, large && styles.descriptionLarge]}>{description}</Text> : null}
      {actionTitle && onAction ? (
        <Button title={actionTitle} variant="secondary" size={large ? 'lg' : 'md'} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    borderStyle: 'dashed',
  },
  boxLarge: { paddingVertical: 32, gap: 10 },
  circle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.actionSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  circleLarge: { width: 64, height: 64, borderRadius: 32 },
  title: { fontSize: 16, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  titleLarge: { fontSize: 21 },
  description: { fontSize: 14, color: colors.sub, textAlign: 'center', lineHeight: 20 },
  descriptionLarge: { fontSize: 17, lineHeight: 25 },
  action: { marginTop: 6, alignSelf: 'stretch' },
});
