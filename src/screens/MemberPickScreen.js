// src/screens/MemberPickScreen.js
//
// 첫 화면 ②: 구성원 목록에서 "나"를 고릅니다.
//  - 이미 등록된 사람 → 버튼만 누르면 끝 (이름 다시 입력 X)
//  - 처음 쓰는 사람 → "새 구성원 추가"로 이름과 역할을 한 번만 입력
//  - 같은 이름·역할이 이미 있으면 추가하지 않고 목록에서 고르도록 안내 (오타로 사람이 늘어나는 것 방지)
//  - 구성원 관리: 이름 고치기, 목록에서 빼기
//      목록에서 빼도 지우지 않고 숨기기만 하므로, 지난 기록·인수인계에 남은 이름은 그대로입니다.
// "사용자 바꾸기"를 누르면 이 화면으로 돌아옵니다.

import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { BigButton, Block, Button, Divider, Screen } from '../components/ui';
import { colors } from '../theme';
import ChipGroup from '../components/ChipGroup';
import { addMember, hideMember, renameMember, subscribeMembers } from '../data/store';
import { findDuplicateMember } from '../data/handoff';

const ROLE_OPTIONS = [
  { value: 'guardian', label: '보호자' },
  { value: 'elder', label: '어르신' },
];

function roleLabel(role) {
  return role === 'guardian' ? '보호자' : '어르신';
}

// 구성원 관리: 한 줄 (이름 고치기 / 목록에서 빼기)
function ManageRow({ member, members }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(member.name);
  const [busy, setBusy] = useState(false);

  const saveName = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('이름을 입력해 주세요');
      return;
    }
    if (trimmed === member.name) {
      setEditing(false);
      return;
    }
    const others = members.filter((item) => item.id !== member.id);
    if (findDuplicateMember(others, trimmed, member.role)) {
      Alert.alert('같은 이름이 있어요', `${roleLabel(member.role)} 중에 "${trimmed}"이(가) 이미 있어요.`);
      return;
    }
    setBusy(true);
    try {
      await renameMember(member.id, trimmed);
      setEditing(false);
      Alert.alert('이름을 고쳤어요', '이 이름으로 쓰던 폰에서는 사용자를 다시 골라 주세요.');
    } catch (error) {
      Alert.alert('저장하지 못했어요', String(error?.message ?? error));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    Alert.alert(
      `${member.name}님을 목록에서 뺄까요?`,
      '이 화면의 목록에서만 사라져요. 지난 복약 기록과 인수인계에 남은 이름은 그대로예요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '목록에서 빼기',
          style: 'destructive',
          onPress: () =>
            hideMember(member.id).catch((error) => Alert.alert('저장하지 못했어요', String(error?.message ?? error))),
        },
      ]
    );
  };

  if (editing) {
    return (
      <View style={styles.manageRow}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={name}
          onChangeText={setName}
          autoFocus
          accessibilityLabel={`${member.name} 새 이름`}
        />
        <Button title="저장" size="sm" onPress={saveName} disabled={busy} />
        <Button
          title="취소"
          variant="text"
          size="sm"
          onPress={() => {
            setName(member.name);
            setEditing(false);
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.manageRow}>
      <View style={styles.flex}>
        <Text style={styles.manageName}>{member.name}</Text>
        <Text style={styles.manageRole}>{roleLabel(member.role)}</Text>
      </View>
      <Button title="이름 고치기" variant="secondary" size="sm" onPress={() => setEditing(true)} />
      <Button title="빼기" variant="danger" size="sm" onPress={remove} />
    </View>
  );
}

export default function MemberPickScreen({ familyCode, onPick, onLeaveFamily }) {
  const [members, setMembers] = useState(null); // null = 불러오는 중
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => subscribeMembers(setMembers), []);

  // 구성원이 한 명도 없으면 추가 화면을 바로 열어 둠
  const showAddForm = adding || (members !== null && members.length === 0);

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('이름을 입력해 주세요');
      return;
    }
    if (!role) {
      Alert.alert('역할을 골라 주세요', '보호자 또는 어르신 중 하나를 눌러 주세요.');
      return;
    }
    const duplicate = findDuplicateMember(members ?? [], trimmed, role);
    if (duplicate) {
      Alert.alert(
        '이미 있는 구성원입니다',
        `"${duplicate.name} · ${roleLabel(duplicate.role)}"이(가) 목록에 있어요. 목록에서 선택해 주세요.`
      );
      return;
    }
    setSaving(true);
    try {
      const member = await addMember({ name: trimmed, role });
      onPick(member);
    } catch (error) {
      Alert.alert('저장 오류', String(error?.message ?? error));
    } finally {
      setSaving(false);
    }
  };

  const confirmLeave = () => {
    Alert.alert('다른 가족 코드로 바꿀까요?', '이 폰에서만 가족 코드 연결이 해제됩니다. 가족의 기록은 지워지지 않습니다.', [
      { text: '취소', style: 'cancel' },
      { text: '바꾸기', style: 'destructive', onPress: onLeaveFamily },
    ]);
  };

  const guardians = (members ?? []).filter((member) => member.role === 'guardian');
  const elders = (members ?? []).filter((member) => member.role === 'elder');

  return (
    <Screen title={managing ? '구성원 관리' : '누구세요?'} subtitle={`가족 코드 ${familyCode}`}>
      {members === null ? (
        <ActivityIndicator size="large" color={colors.action} />
      ) : managing ? (
        <>
          <Block>
            {[...elders, ...guardians].map((member, index) => (
              <View key={member.id}>
                {index > 0 ? <Divider inset={16} /> : null}
                <ManageRow member={member} members={members} />
              </View>
            ))}
          </Block>
          <BigButton title="관리 끝내기" variant="secondary" onPress={() => setManaging(false)} />
        </>
      ) : (
        <>
          {elders.length > 0 && <Text style={styles.group}>어르신</Text>}
          {elders.map((member) => (
            <BigButton key={member.id} title={member.name} variant="secondary" onPress={() => onPick(member)} />
          ))}

          {guardians.length > 0 && <Text style={styles.group}>보호자</Text>}
          {guardians.map((member) => (
            <BigButton key={member.id} title={member.name} variant="secondary" onPress={() => onPick(member)} />
          ))}

          {showAddForm ? (
            <View style={styles.addBox}>
              <Text style={styles.addTitle}>새 구성원 추가 (처음 한 번만)</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="이름 (예: 김민지, 김순자)"
                placeholderTextColor="#A39A8B"
              />
              <ChipGroup options={ROLE_OPTIONS} value={role} onChange={setRole} />
              <BigButton
                title={saving ? '추가 중…' : '추가하고 시작하기'}
                variant="success"
                onPress={handleAdd}
                disabled={saving}
              />
              {members.length > 0 && <BigButton title="취소" variant="secondary" onPress={() => setAdding(false)} />}
            </View>
          ) : (
            <BigButton title="새 구성원 추가" onPress={() => setAdding(true)} />
          )}

          {members.length > 0 ? (
            <Button title="구성원 관리 · 이름 고치기" variant="text" size="md" onPress={() => setManaging(true)} />
          ) : null}
        </>
      )}

      <Button title="다른 가족 코드로 바꾸기" variant="text" size="md" onPress={confirmLeave} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { fontSize: 16, fontWeight: '700', color: colors.sub, marginTop: 6 },
  addBox: {
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginTop: 6,
  },
  addTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  manageRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  manageName: { fontSize: 17, fontWeight: '700', color: colors.ink },
  manageRole: { fontSize: 13, color: colors.sub },
});
