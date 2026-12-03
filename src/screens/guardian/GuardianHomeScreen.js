// src/screens/guardian/GuardianHomeScreen.js
//
// 보호자 화면의 "틀": 하단 탭 4개
//   오늘 | 약 관리 | 인수인계 | 기록
// 탭 안의 화면은 각각의 파일에 있습니다. 약 등록·인수인계 작성처럼 깊이 들어가는 화면은
// 탭 없이 전체 화면으로 열리고, 뒤로 가면 보던 탭으로 돌아옵니다.

import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../components/ui';
import { colors } from '../../theme';
import { subscribeHandoffs } from '../../data/store';
import { isPendingFor } from '../../data/handoff';
import GuardianTodayScreen from './GuardianTodayScreen';
import MedicationListScreen from './MedicationListScreen';
import HandoffListScreen from './HandoffListScreen';
import WeeklyRecordScreen from './WeeklyRecordScreen';
import { consumeTabRequest } from './todayFocus';

const TABS = [
  { key: 'today', label: '오늘', icon: 'time-outline' },
  { key: 'meds', label: '약 관리', icon: 'medkit-outline' },
  { key: 'handoff', label: '인수인계', icon: 'chatbox-ellipses-outline' },
  { key: 'log', label: '기록', icon: 'document-text-outline' },
];

// 다른 화면에 다녀와도 보던 탭을 기억
let lastTab = 'today';

export default function GuardianHomeScreen(props) {
  const { user } = props;
  const [tab, setTab] = useState(() => {
    lastTab = consumeTabRequest() ?? lastTab;
    return lastTab;
  });
  const [handoffs, setHandoffs] = useState([]);

  useEffect(() => subscribeHandoffs((items) => setHandoffs(items)), []);
  const pendingCount = handoffs.filter((handoff) => isPendingFor(handoff, user)).length;

  const goTab = (key) => {
    lastTab = key;
    setTab(key);
  };

  // 탭 화면에는 뒤로가기 버튼이 없도록 goBack 을 넘기지 않음
  const tabProps = { ...props, goBack: undefined, goTab };

  return (
    <View style={styles.shell}>
      <View style={styles.content}>
        {tab === 'today' ? <GuardianTodayScreen {...tabProps} /> : null}
        {tab === 'meds' ? <MedicationListScreen {...tabProps} /> : null}
        {tab === 'handoff' ? <HandoffListScreen {...tabProps} /> : null}
        {tab === 'log' ? <WeeklyRecordScreen {...tabProps} /> : null}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((item) => {
          const active = item.key === tab;
          const color = active ? colors.action : colors.sub;
          return (
            <Pressable
              key={item.key}
              onPress={() => goTab(item.key)}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <View>
                <Icon name={item.icon} size={23} color={color} />
                {item.key === 'handoff' && pendingCount > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{pendingCount}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.tabLabel, { color }, active && styles.tabLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    height: 66,
    paddingBottom: 6,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabLabel: { fontSize: 12, fontWeight: '500' },
  tabLabelActive: { fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
});
