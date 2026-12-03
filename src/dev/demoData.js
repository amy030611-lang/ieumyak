// src/dev/demoData.js
//
// [개발자 전용] 시연용 데모 가족을 만듭니다.
//  - 개발용 앱(__DEV__)에서만 버튼이 보입니다. Preview APK(배포용)에서는 자동으로 숨겨집니다.
//  - 항상 "새 가족 코드"를 만들어 그 안에만 데이터를 넣습니다.
//    → 기존 가족의 기록을 지우거나 덮어쓰지 않고, 두 번 눌러도 서로 다른 가족이 생길 뿐 중복되지 않습니다.
//  - 모든 약·이름은 가상입니다.
//
// 만들어지는 내용
//   구성원: 김순자(어르신), 김민지(보호자), 김민수(보호자)
//   약 4개 (아침·저녁·자기 전), 지난 6일치 기록(모두/일부/없음/정정 섞음), 오늘은 비워 둠
//   인수인계 2건(확인된 것 1, 확인 전 1, 약 관련 살펴본 것 포함), 복약 알림 설정
//   약마다 용도·살펴볼 증상(가상)

import { collection, doc, writeBatch } from 'firebase/firestore';
import { db } from '../data/firebase';
import { createFamily, todayKey } from '../data/store';
import { medicationSnapshot } from '../data/medication';

const DAY = 24 * 60 * 60 * 1000;

const MEMBERS = [
  { key: 'elder', name: '김순자', role: 'elder' },
  { key: 'g1', name: '김민지', role: 'guardian' },
  { key: 'g2', name: '김민수', role: 'guardian' },
  { key: 'g3', name: '김수아', role: 'guardian' },
];

const MEDS = [
  {
    key: 'm1',
    name: '솔바람정',
    strength: '5mg',
    dose: '1정',
    slots: ['morning'],
    mealTiming: '식후',
    instructions: '아침 식사 후 물과 함께 드세요.',
    purpose: '고혈압',
    watchSymptoms: ['발목 부종', '심한 어지러움'],
    guardianNote: '일어설 때 천천히 일어나시도록 말씀드리기',
  },
  {
    key: 'm2',
    name: '도담정',
    strength: '500mg',
    dose: '1정',
    slots: ['morning', 'evening'],
    mealTiming: '식후',
    instructions: '식사 후 바로 드세요.',
    purpose: '당뇨',
    watchSymptoms: ['속 불편함'],
    guardianNote: '',
  },
  {
    key: 'm3',
    name: '새벽빛정',
    strength: '300mg',
    dose: '1정',
    slots: ['evening'],
    mealTiming: '식후',
    instructions: '저녁 식사 후 드세요.',
    purpose: '고지혈증',
    watchSymptoms: ['이유 없는 근육통'],
    guardianNote: '',
  },
  {
    key: 'm4',
    name: '고요캡슐',
    strength: '10mg',
    dose: '1캡슐',
    slots: ['bedtime'],
    mealTiming: '상관없음',
    instructions: '주무시기 전에 드세요.',
    purpose: '수면',
    watchSymptoms: [],
    guardianNote: '',
  },
];

const SLOT_HOUR = { morning: 8, lunch: 12, evening: 18, bedtime: 21 };

// 날짜별 기록 패턴 (몇 일 전 → 시간대 → 약별 상태)
//   S 자기보고, R 자기보고+보호자 확인, W 보호자 직접 확인, C 정정(→미기록), - 기록 없음
const PATTERN = {
  6: { morning: { m1: 'S', m2: 'S' }, evening: { m2: 'S', m3: 'S' }, bedtime: { m4: 'S' } },
  5: { morning: { m1: 'R', m2: 'R' }, evening: { m2: 'S', m3: '-' }, bedtime: { m4: 'S' } },
  4: { morning: { m1: 'S', m2: 'S' }, evening: { m2: 'W', m3: 'W' }, bedtime: { m4: '-' } },
  3: { morning: { m1: '-', m2: '-' }, evening: { m2: 'S', m3: 'S' }, bedtime: { m4: 'S' } },
  2: { morning: { m1: 'S', m2: 'C' }, evening: { m2: 'S', m3: 'S' }, bedtime: { m4: 'S' } },
  1: { morning: { m1: 'R', m2: 'R' }, evening: { m2: 'S', m3: 'S' }, bedtime: { m4: '-' } },
};

function dayStart(daysAgo) {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
}

function buildLog({ med, medId, slot, daysAgo, code, elder, guardian }) {
  const takenAt = dayStart(daysAgo) + SLOT_HOUR[slot] * 60 * 60 * 1000 + 10 * 60 * 1000;
  const self = { at: takenAt, by: elder.name, byId: elder.id, action: 'self-reported' };
  const history = [];
  let status = 'self-reported';
  let recordedBy = elder;

  if (code === 'S') history.push(self);
  if (code === 'R') {
    history.push(self, { at: takenAt + 40 * 60 * 1000, by: guardian.name, byId: guardian.id, action: 'reviewed' });
    // [기록 읽음]은 상태를 바꾸지 않고 이력에만 남음 (자기보고 그대로)
  }
  if (code === 'W') {
    history.push({ at: takenAt, by: guardian.name, byId: guardian.id, action: 'witnessed' });
    status = 'guardian-witnessed';
    recordedBy = guardian;
  }
  if (code === 'C') {
    history.push(self, { at: takenAt + 2 * 60 * 1000, by: elder.name, byId: elder.id, action: 'cancelled' });
    status = 'cancelled';
  }

  return {
    medicationId: medId,
    medicationName: med.name,
    medicationSnapshot: medicationSnapshot(med),
    slot,
    date: todayKey(new Date(dayStart(daysAgo))),
    status,
    takenAt,
    recordedBy: recordedBy.name,
    recordedById: recordedBy.id,
    history,
    updatedAt: history[history.length - 1].at,
  };
}

/** @returns {Promise<string>} 새로 만든 데모 가족 코드 */
export async function createDemoFamily() {
  const familyCode = await createFamily('데모 데이터');
  const base = (name) => collection(db, 'families', familyCode, name);
  const batch = writeBatch(db);
  const createdAt = dayStart(10);

  // 구성원
  const members = {};
  MEMBERS.forEach((member, index) => {
    const ref = doc(base('members'));
    members[member.key] = { id: ref.id, name: member.name };
    batch.set(ref, { name: member.name, role: member.role, createdAt: createdAt + index });
  });

  // 약
  const medIds = {};
  MEDS.forEach((med, index) => {
    const ref = doc(base('medications'));
    medIds[med.key] = ref.id;
    const { key, ...data } = med;
    batch.set(ref, {
      ...data,
      aliases: [],
      active: true,
      registeredBy: '김민지',
      createdAt: createdAt + index,
      updatedAt: createdAt + index,
      updatedBy: '김민지',
    });
  });

  // 지난 6일 기록 (오늘은 시연에서 직접 누르도록 비워 둠)
  for (const [daysAgo, slots] of Object.entries(PATTERN)) {
    for (const [slot, meds] of Object.entries(slots)) {
      for (const [medKey, code] of Object.entries(meds)) {
        if (code === '-') continue;
        const med = MEDS.find((item) => item.key === medKey);
        const medId = medIds[medKey];
        const log = buildLog({
          med: { ...med, id: medId },
          medId,
          slot,
          daysAgo: Number(daysAgo),
          code,
          elder: members.elder,
          guardian: members.g1,
        });
        batch.set(doc(base('medicationLogs'), `${log.date}_${medId}_${slot}`), log);
      }
    }
  }

  // 인수인계: 어제 두 사람 모두 확인한 것 1건, 오늘 한 사람만 확인한 것 1건(1/2명)
  const yesterday = dayStart(1) + 20 * 60 * 60 * 1000;
  batch.set(doc(base('handoffs')), {
    fromMemberId: members.g2.id,
    fromName: '김민수',
    toMemberId: null,
    toName: null,
    meal: '조금 드심',
    condition: '보통',
    careNote: '저녁에 기침을 조금 하셨어요.',
    message: '자기 전 약은 기록이 없어요. 내일 아침에 한번 여쭤봐 주세요.',
    medicationSummary: { total: 5, missing: 1, self: 3, witnessed: 1, missingItems: ['고요캡슐 · 자기 전'] },
    medObservations: [
      {
        medicationId: medIds.m1,
        name: '솔바람정',
        symptoms: ['발목 부종', '심한 어지러움'],
        result: 'check',
        note: '저녁에 일어나실 때 조금 어지럽다고 하심',
      },
      { medicationId: medIds.m2, name: '도담정', symptoms: ['속 불편함'], result: 'ok', note: '' },
    ],
    createdAt: yesterday,
    recipients: [
      { memberId: members.g1.id, name: '김민지' },
      { memberId: members.g3.id, name: '김수아' },
    ],
    acks: {
      [members.g1.id]: { name: '김민지', at: yesterday + 11 * 60 * 60 * 1000 },
      [members.g3.id]: { name: '김수아', at: yesterday + 12 * 60 * 60 * 1000 },
    },
  });
  batch.set(doc(base('handoffs')), {
    fromMemberId: members.g1.id,
    fromName: '김민지',
    toMemberId: null,
    toName: null,
    meal: '잘 드심',
    condition: '좋음',
    careNote: '',
    message: '금요일 오전 10시 내과 예약이에요. 약봉투 챙겨 주세요.',
    medicationSummary: { total: 5, missing: 5, self: 0, witnessed: 0, missingItems: [] },
    createdAt: dayStart(0) + 7 * 60 * 60 * 1000,
    recipients: [
      { memberId: members.g2.id, name: '김민수' },
      { memberId: members.g3.id, name: '김수아' },
    ],
    acks: { [members.g3.id]: { name: '김수아', at: dayStart(0) + 8 * 60 * 60 * 1000 } },
  });

  // 복약 알림 설정 (보호자가 정한 것으로 가정한 가상 시각)
  batch.set(doc(base('settings'), 'reminders'), {
    enabled: true,
    times: { morning: '08:00', lunch: null, evening: '18:30', bedtime: '21:30' },
    updatedAt: createdAt,
    updatedBy: '김민지',
  });

  await batch.commit();
  return familyCode;
}
