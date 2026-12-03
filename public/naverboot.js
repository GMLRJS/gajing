// 네이버 지도 인증 실패(키·주소 문제, 한도 초과)면 이번 접속은 기본 지도로 다시 연다
window.navermap_authFailure = () => {
  try { if (sessionStorage.getItem('gajing.noNaver')) return; sessionStorage.setItem('gajing.noNaver', '1'); } catch { return; }
  location.reload();
};
