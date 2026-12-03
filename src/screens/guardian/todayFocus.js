// src/screens/guardian/todayFocus.js
//
// 인수인계 상세의 [요청 처리하기] → 보호자 홈의 "오늘" 탭으로 돌아가 그 요청 카드를 펼쳐 보여 주기 위한 짧은 전달
//   openTodayRequests([요청 id]) 를 부르고 홈으로 돌아가면, 홈은 오늘 탭을 열고 오늘 탭은 그 카드로 이동합니다.

let pendingTab = null;
let pendingIds = null;

export function openTodayRequests(requestIds) {
  pendingTab = 'today';
  pendingIds = requestIds;
}

export function consumeTabRequest() {
  const tab = pendingTab;
  pendingTab = null;
  return tab;
}

export function consumeTodayFocus() {
  const ids = pendingIds;
  pendingIds = null;
  return ids;
}
