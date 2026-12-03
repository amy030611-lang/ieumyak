// src/components/ui.js
//
// 앱 전체에서 같이 쓰는 기본 부품. 색·크기는 src/theme.js 에서 가져옵니다.
//
//  Screen      화면 틀. onBack 이 있으면 안드로이드식 상단바(뒤로 + 제목), 없으면 큰 제목
//  SerifText   명조 글자 (인사말·화면 큰 제목에만)
//  MedName     약 이름 (굵은 고딕: 획이 굵어 시력이 약해도 잘 읽힘)
//  Button      버튼. 채운 버튼(primary)은 화면당 1개만 쓰는 것이 원칙
//  Section     편집 디자인식 구역 제목: "라벨 ———————"
//  Block       흰 바탕 묶음 (목록·카드). 모든 내용을 감싸지 말고 필요한 곳에만
//  Divider     목록 사이 얇은 선
//  StatusMark  기록 상태 표식 (색이 아니라 모양으로도 구분)
//  Banner      화면 위 안내 띠
//  Hint        작은 회색 안내문
//  Icon        아이콘 (Ionicons 외곽선)
//
// 글자 크기는 useScaledStyles 로 어르신 글자 크기 설정을 따릅니다. (보호자 화면은 항상 1배)

import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useScaledStyles } from './TextScale';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, type } from '../theme';

export function Icon({ name, size = 22, color = colors.ink }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function SerifText({ style, children, ...props }) {
  const styles = useScaledStyles(baseStyles);
  return (
    <Text {...props} style={[styles.serifBase, style, fonts.serif ? { fontFamily: fonts.serif, fontWeight: 'normal' } : null]}>
      {children}
    </Text>
  );
}

export function MedName({ style, children, ...props }) {
  const styles = useScaledStyles(baseStyles);
  return (
    <Text {...props} style={[styles.medName, style, { fontFamily: undefined, fontWeight: '800' }]}>
      {children}
    </Text>
  );
}

// 키보드가 올라오면 화면 아래를 키보드 높이만큼 비우고, 입력 중인 칸이 보이도록 스크롤합니다.
// (안드로이드 전체 화면 모드에서는 화면이 자동으로 줄어들지 않기 때문)
function useKeyboardSpace(rootRef, scrollRef, footerHeight) {
  const [space, setSpace] = useState(0);
  const offset = useRef(0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      const keyboardTop = event.endCoordinates.screenY;
      rootRef.current?.measureInWindow((x, y, width, height) => {
        setSpace(Math.max(0, y + height - keyboardTop));
        // 여백이 생긴 뒤, 입력 중인 칸이 키보드·아래 버튼에 가려지면 그만큼 올림
        setTimeout(() => {
          const input = TextInput.State.currentlyFocusedInput?.();
          if (!input?.measureInWindow) return;
          input.measureInWindow((ix, iy, iw, ih) => {
            const visibleBottom = keyboardTop - footerHeight.current - 16;
            const overflow = iy + ih - visibleBottom;
            if (overflow > 0) scrollRef.current?.scrollTo({ y: offset.current + overflow, animated: true });
          });
        }, 80);
      });
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setSpace(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [rootRef, scrollRef, footerHeight]);

  const onScroll = (event) => {
    offset.current = event.nativeEvent.contentOffset.y;
  };
  return { space, onScroll };
}

// footer: 화면 아래에 고정되는 영역 (저장 버튼 등)
export function Screen({
  title,
  subtitle,
  serifTitle = false,
  onBack,
  right,
  footer,
  children,
  contentStyle,
  scrollRef: outerScrollRef,
}) {
  const styles = useScaledStyles(baseStyles);
  const rootRef = useRef(null);
  const innerScrollRef = useRef(null);
  const scrollRef = outerScrollRef ?? innerScrollRef; // 화면 안의 특정 위치로 이동할 때 바깥에서 넘겨 받음
  const footerHeight = useRef(0);
  const keyboard = useKeyboardSpace(rootRef, scrollRef, footerHeight);

  return (
    <View ref={rootRef} style={[styles.screen, { paddingBottom: keyboard.space }]}>
      {onBack ? (
        <View style={styles.appBar}>
          <Pressable onPress={onBack} hitSlop={8} style={styles.iconButton} accessibilityLabel="뒤로">
            <Icon name="chevron-back" size={26} />
          </Pressable>
          <Text style={styles.appBarTitle} numberOfLines={1}>
            {title}
          </Text>
          {right ?? <View style={styles.iconButton} />}
        </View>
      ) : null}
      <ScrollView
        ref={scrollRef}
        onScroll={keyboard.onScroll}
        scrollEventThrottle={32}
        style={styles.scroll}
        contentContainerStyle={[styles.content, onBack ? styles.contentWithBar : null, contentStyle]}
        keyboardShouldPersistTaps="handled"
      >
        {!onBack && title ? (
          <View style={styles.header}>
            <View style={styles.headerText}>
              {serifTitle ? <SerifText style={styles.serifTitle}>{title}</SerifText> : <Text style={styles.title}>{title}</Text>}
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            {right ?? null}
          </View>
        ) : null}
        {onBack && subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[styles.footer, keyboard.space > 0 && styles.footerWithKeyboard]}
          onLayout={(event) => {
            footerHeight.current = event.nativeEvent.layout.height;
          }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

// variant: primary(채움) | secondary(테두리) | text(글자만) | danger(빨간 글자)
// size: xl(66, 어르신 핵심) | lg(56) | md(46) | sm(36)
export function Button({ title, onPress, variant = 'primary', size = 'lg', icon, disabled = false, style }) {
  const styles = useScaledStyles(baseStyles);
  const textColor =
    variant === 'primary' ? '#FFFFFF' : variant === 'danger' ? colors.danger : variant === 'text' ? colors.action : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        styles[`button_${size}`],
        styles[`button_${variant}`],
        pressed && !disabled && (variant === 'primary' ? styles.primaryPressed : styles.otherPressed),
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 22} color={textColor} /> : null}
      <Text style={[styles.buttonText, styles[`buttonText_${size}`], { color: textColor }]}>{title}</Text>
    </Pressable>
  );
}

// 첫 화면에서 쓰는 큰 버튼 (Button 과 같고, variant 이름을 더 넓게 받음)
export function BigButton({ variant = 'primary', ...props }) {
  const map = { primary: 'primary', secondary: 'secondary', success: 'primary', danger: 'danger' };
  return <Button variant={map[variant] ?? 'primary'} {...props} />;
}

export function Section({ label, right, children, style }) {
  const styles = useScaledStyles(baseStyles);
  return (
    <View style={[styles.section, style]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionLabel}>{label}</Text>
        <View style={styles.sectionRule} />
        {right ?? null}
      </View>
      {children}
    </View>
  );
}

// tone: undefined(흰 바탕) | 'warning'(인수인계 메모 등)
export function Block({ children, style, tone }) {
  const styles = baseStyles;
  return <View style={[styles.block, tone === 'warning' && styles.blockWarning, style]}>{children}</View>;
}

export function Divider({ inset = 0, dashed = false }) {
  const styles = baseStyles;
  return <View style={[dashed ? styles.dashed : styles.divider, { marginLeft: inset }]} />;
}

// kind: missing | self | reviewed | witnessed | cancelled | pending
export function StatusMark({ kind, size = 14 }) {
  const base = { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' };
  if (kind === 'self') return <View style={[base, { backgroundColor: colors.action }]} />;
  if (kind === 'witnessed')
    return (
      <View style={[base, { backgroundColor: colors.ink }]}>
        <Icon name="checkmark" size={size - 4} color="#FFFFFF" />
      </View>
    );
  if (kind === 'reviewed')
    return (
      <View style={[base, { borderWidth: 2, borderColor: colors.ink }]}>
        <Icon name="checkmark" size={size - 6} color={colors.ink} />
      </View>
    );
  if (kind === 'pending') return <View style={[base, { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.warning }]} />;
  return <View style={[base, { borderWidth: 2, borderColor: '#A39A8B' }]} />;
}

// tone: neutral(연결 확인) | warning | danger
export function Banner({ text, tone = 'neutral' }) {
  const styles = useScaledStyles(baseStyles);
  return (
    <View style={[styles.banner, styles[`banner_${tone}`]]}>
      <Text style={[styles.bannerText, styles[`bannerText_${tone}`]]}>{text}</Text>
    </View>
  );
}

export function Hint({ children, style }) {
  const styles = useScaledStyles(baseStyles);
  return <Text style={[styles.hint, style]}>{children}</Text>;
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 52, paddingBottom: 40, gap: 18 },
  contentWithBar: { paddingTop: 8 },

  appBar: {
    height: 56,
    marginTop: 36,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
  },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  appBarTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.ink },

  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1, gap: 4 },
  title: { fontSize: type.title, fontWeight: '700', color: colors.ink },
  serifBase: { color: colors.ink, fontWeight: '700' },
  medName: { color: colors.ink, fontWeight: '800', letterSpacing: -0.3 },
  serifTitle: { fontSize: 28, lineHeight: 37 },
  subtitle: { fontSize: 15, color: colors.sub, lineHeight: 21 },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 22,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.bg,
  },
  footerWithKeyboard: { paddingBottom: 10 },

  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.button,
  },
  button_xl: { minHeight: 66, paddingHorizontal: 18 },
  button_lg: { minHeight: 56, paddingHorizontal: 18 },
  button_md: { minHeight: 46, paddingHorizontal: 14, borderRadius: 12 },
  button_sm: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.small },
  button_primary: { backgroundColor: colors.action },
  button_secondary: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.rule },
  button_text: { backgroundColor: 'transparent', paddingHorizontal: 4 },
  button_danger: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  primaryPressed: { backgroundColor: colors.actionDark },
  otherPressed: { backgroundColor: colors.pressed },
  disabled: { opacity: 0.45 },
  buttonText: { fontWeight: '700' },
  buttonText_xl: { fontSize: 21 },
  buttonText_lg: { fontSize: 18 },
  buttonText_md: { fontSize: 16 },
  buttonText_sm: { fontSize: 14 },

  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionLabel: { fontSize: 14, fontWeight: '700', letterSpacing: 1, color: colors.sub },
  sectionRule: { flex: 1, height: 1, backgroundColor: colors.rule },

  block: {
    backgroundColor: colors.surface,
    borderRadius: radius.block,
    borderWidth: 1,
    borderColor: colors.line,
  },
  blockWarning: { backgroundColor: colors.warningSoft, borderColor: colors.warningSoft },

  divider: { height: 1, backgroundColor: colors.line },
  dashed: { height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.rule },

  banner: { borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14 },
  banner_neutral: { backgroundColor: colors.neutralSoft },
  banner_warning: { backgroundColor: colors.warningSoft },
  banner_danger: { backgroundColor: colors.dangerSoft },
  bannerText: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  bannerText_neutral: { color: colors.sub },
  bannerText_warning: { color: colors.warningInk },
  bannerText_danger: { color: colors.danger },

  hint: { fontSize: 13, color: colors.sub, lineHeight: 19 },
});
