// src/theme.js
//
// 앱 전체의 디자인 규칙(디자인 토큰)을 한곳에 모은 파일입니다.
//
// 색은 "역할"로 정합니다. 어르신 화면과 보호자 화면이 같은 뜻으로 씁니다.
//  - 아이보리(bg)   : 앱 전체 배경. 카드는 한 톤 밝은 surface
//  - 딥그린(action) : 이음약의 대표 색. 주요 버튼, 선택 상태, 활성 탭, 확인 기록("먹었어요"·확인됨)
//  - 세이지(sage)   : 배경 틴트, 진행 막대 바탕, 점 같은 장식. 글자색으로 쓰지 않음(대비 부족)
//  - 앰버(warning)  : 사람이 봐야 할 것만. 인수인계의 확인 요청·주의사항, 확인 대기, 동기화 대기
//                     글자에는 진한 warningInk 를 쓰고, warning 은 띠·아이콘·점에만
//  - 중립(sub)      : 기록 없음, 예정, 설명. "기록 없음"에 앰버·빨강을 쓰지 않음
//  - 빨강(danger)   : 중단·삭제·정정 같은 되돌리기 어려운 행동과 저장 실패에만
//
// 시간대(아침·점심·저녁·자기 전)는 색으로 나누지 않습니다. 모두 같은 중립 칸이고,
// 보호자가 고른 칸만 녹색 테두리, "지금"은 색이 아니라 "지금" 글자 표시로 보여 줍니다.
//
// 글꼴: 인사말·화면 큰 제목만 명조(고운바탕). 약 이름·복용량·버튼·설명은 굵은 고딕(휴대폰 기본 글꼴)

export const colors = {
  bg: '#F5F1E8', // 아이보리 배경
  surface: '#FFFDF8', // 카드·목록 바탕
  ink: '#292C28', // 차콜: 본문, 약 이름
  sub: '#5F6359', // 보조 글자 (배경 대비 5.5:1)
  line: '#E3DED3', // 얇은 구분선·테두리
  rule: '#CFC8BA', // 섹션 제목 옆 가로줄, 점선
  pressed: '#EFEBE1',

  action: '#246C55', // 딥그린 (배경 대비 5.6:1)
  actionSoft: '#E4EFE9',
  actionDark: '#1A5241',

  sage: '#899C84', // 장식 전용 (글자 금지)
  sageSoft: '#E4EAE0', // 선택·지금 칸 바탕
  sageTrack: '#D6DED2', // 진행 막대 바탕

  warning: '#B56E1C', // 앰버: 띠·아이콘·점에만
  warningSoft: '#FBF0DF',
  warningInk: '#8A4B0A', // 앰버 글자 (6.0:1)
  danger: '#B42318', // 되돌리기 어려운 행동·저장 실패
  dangerSoft: '#FDECEA',
  neutralSoft: '#ECE8DF',
};

// 시간대 표식: 모두 같은 중립색 (색으로 시간대를 구분하지 않음)
const NEUTRAL_SLOT = { dot: colors.sage, text: colors.ink };
export const slotColors = {
  morning: NEUTRAL_SLOT,
  lunch: NEUTRAL_SLOT,
  evening: NEUTRAL_SLOT,
  bedtime: NEUTRAL_SLOT,
  none: NEUTRAL_SLOT,
};

// 글자 크기 (어르신 화면은 한 단계 크게)
export const type = {
  elderTitle: 28,
  elderMed: 27,
  elderBody: 19,
  elderSmall: 16,
  title: 24,
  heading: 17,
  body: 16,
  small: 14,
  tiny: 12,
};

export const radius = { card: 16, block: 14, button: 14, small: 10 };

// 명조 글꼴: App.js 에서 파일을 불러온 뒤 이름이 채워집니다.
// 불러오기에 실패하면 undefined 로 남아 휴대폰 기본 글꼴이 쓰입니다.
export const fonts = { serif: undefined };
