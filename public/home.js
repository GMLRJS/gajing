// 프로필 링크(gajing.ddlog.kr): 이 폰에서 내 지도를 연 적 있으면 내 지도로, 아니면 사용법으로
const me = (() => { try { return localStorage.getItem('gajing.me'); } catch { return null; } })();
location.replace(me && /^[\w-]{24}$/.test(me) ? '/t/' + me : '/guide');
