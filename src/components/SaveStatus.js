// src/components/SaveStatus.js
//
// 저장·동기화 상태를 "구분해서" 보여 주는 부품입니다.
//
//   saving  : 저장하는 중…
//   saved   : 저장되었어요            ← 서버가 저장을 확인했을 때만
//   pending : 동기화 대기 중           ← 폰에는 반영됐지만 서버 확인 전 (완료로 표시하지 않음)
//   failed  : 저장하지 못했어요 · [다시 시도]
//
// 사용법
//   const save = useSaveStatus();
//   save.run(() => addHandoff(...), { canQueue: true })
//   <SaveStatus state={save.state} onRetry={save.retry} />
//
// canQueue
//   true  : 인터넷이 없을 때 폰에 먼저 반영되고 나중에 올라가는 저장 (약 등록, 인수인계 등)
//           → 3초 안에 서버 확인이 없으면 "동기화 대기 중"
//   false : 서버 확인이 꼭 필요한 저장 (먹었어요·보호자 확인: 중복 방지 트랜잭션)
//           → 인터넷이 없으면 대기하지 않고 실패로 표시

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Icon } from './ui';
import { colors } from '../theme';
import { explainSaveError } from '../data/store';
import { useScaledStyles } from './TextScale';

export function useSaveStatus() {
  const [state, setState] = useState({ status: 'idle', message: '' });
  const lastTask = useRef(null);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const run = async (task, { canQueue = false } = {}) => {
    lastTask.current = { task, canQueue };
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setState({ status: 'saving', message: '' });

    let settled = false;
    if (canQueue) {
      later(() => {
        if (!settled) setState({ status: 'pending', message: '' });
      }, 3000);
    }
    try {
      const result = await task();
      settled = true;
      setState({ status: 'saved', message: '' });
      later(() => setState((current) => (current.status === 'saved' ? { status: 'idle', message: '' } : current)), 2500);
      return { ok: true, result };
    } catch (error) {
      settled = true;
      setState({ status: 'failed', message: explainSaveError(error) });
      return { ok: false, error };
    }
  };

  const retry = () => (lastTask.current ? run(lastTask.current.task, { canQueue: lastTask.current.canQueue }) : null);

  return { state, run, retry, busy: state.status === 'saving' };
}

export default function SaveStatus({ state, onRetry, large = false }) {
  const styles = useScaledStyles(baseStyles);
  if (!state || state.status === 'idle') return null;

  if (state.status === 'saving') {
    return <Text style={[styles.plain, large && styles.large]}>저장하는 중…</Text>;
  }

  if (state.status === 'saved') {
    return (
      <View style={styles.row}>
        <Icon name="checkmark" size={large ? 22 : 18} color={colors.action} />
        <Text style={[styles.saved, large && styles.large]}>저장되었어요</Text>
      </View>
    );
  }

  if (state.status === 'pending') {
    return (
      <View style={[styles.box, styles.pendingBox]}>
        <View style={styles.dashedDot} />
        <Text style={[styles.pending, large && styles.large]}>동기화 대기 중 · 연결되면 자동으로 올라가요</Text>
      </View>
    );
  }

  return (
    <View style={[styles.box, styles.failedBox]}>
      <Text style={[styles.failed, large && styles.large]}>{state.message || '저장하지 못했어요. 다시 시도해 주세요.'}</Text>
      {onRetry ? <Button title="다시 시도" variant="danger" size="sm" onPress={onRetry} /> : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center' },
  plain: { fontSize: 14, color: colors.sub, textAlign: 'center' },
  saved: { fontSize: 15, fontWeight: '700', color: colors.action },
  large: { fontSize: 18 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  pendingBox: { backgroundColor: colors.warningSoft },
  failedBox: { backgroundColor: colors.dangerSoft },
  dashedDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.warning },
  pending: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.warningInk },
  failed: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.danger, lineHeight: 20 },
});
