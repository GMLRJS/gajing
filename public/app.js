const [, mode, tok] = location.pathname.split('/'), $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
// 시·도 번화가 (장소 없는 방을 열 때 여기로 가까이)
const SIDO_C = { 서울: [37.5665, 126.978], 부산: [35.1577, 129.0592], 대구: [35.8691, 128.5961], 인천: [37.4563, 126.7052], 광주: [35.1490, 126.9172], 대전: [36.3504, 127.3845],
  울산: [35.5393, 129.3114], 세종: [36.4800, 127.2890], 경기: [37.2636, 127.0286], 강원: [37.7519, 128.8761], 충북: [36.6424, 127.4890], 충남: [36.8151, 127.1139],
  전북: [35.8215, 127.1480], 전남: [34.7604, 127.6622], 경북: [35.8562, 129.2247], 경남: [35.2280, 128.6811], 제주: [33.4996, 126.5312] };
const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const ME = 'gajing.me'; // 이 브라우저에서 연 내가 저장한 장소 링크. 초대 받을 때 누구인지 알기 위해
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
let D, who = 'all', cat = '전체', region = '';
let map, shown = [], here = null, sort = localStorage.getItem('gajing.sort') || 'region', wantNear = sort === 'near'; // here: 내 위치 (이 브라우저에만, 서버로 안 보냄)
// 화면에서 가까운 핀(56px 안)은 하나로 묶어 사진 + 개수로. 누르면 확대해서 풀린다
function pins() {
  if (!map) return; map.clear(); stayPins();
  const groups = [];
  for (const p of [...shown].sort((a, b) => (b.picked !== undefined) - (a.picked !== undefined) || b.by.length - a.by.length)) {
    const pt = map.px(p.lat, p.lng), g = groups.find(g => Math.hypot(g.pt.x - pt.x, g.pt.y - pt.y) < 56);
    g ? g.ps.push(p) : groups.push({ pt, ps: [p] });
  }
  for (const { ps } of groups) {
    const p = ps[0];
    if (ps.length === 1) {
      const s = p.by.length > 1 || p.picked !== undefined ? 56 : 48;
      map.add(p.lat, p.lng, pin(p), s, s + 8, p.by.length * 1000 + (p.picked !== undefined ? 9000 : 0), p.name, () => open(p));
      continue;
    }
    const lat = ps.reduce((a, x) => a + x.lat, 0) / ps.length, lng = ps.reduce((a, x) => a + x.lng, 0) / ps.length, e = pin(p);
    e.classList.add('group'); e.querySelector('.star')?.remove(); e.querySelector('.ok')?.remove(); e.append(el('b', 'count', ps.length));
    map.add(lat, lng, e, 56, 64, 5000, `${ps.length}곳 모음`, () => map.fit(ps.map(x => [x.lat, x.lng]), 3));
  }
}
// 지도 범위: 전국 지도는 웬만하면 안 보여줌
// 여러 시·도에 흩어져 있으면 장소가 제일 많은 시·도로. 장소가 없으면 방 지역 → 내 위치 → 서울
function area(ps) {
  const cnt = {}; ps.forEach(p => cnt[p.sido] = (cnt[p.sido] || 0) + 1);
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  const pick = ps.filter(p => p.sido === top), stays = (D.stays || []).filter(st => !top || st.address.startsWith(top));
  const pts = [...pick, ...stays].map(p => [p.lat, p.lng]);
  if (pts.length) return map.fit(pts, 4);
  const r = !D.trip.personal && D.trip.region.find(x => SIDO_C[x]);
  if (r) return map.center(...SIDO_C[r], 9);
  if (here) return map.center(here.lat, here.lng, 5);
  map.center(...SIDO_C.서울, 9);
}
function stayPins() {
  for (const st of D.stays || []) map.add(st.lat, st.lng, stayPin(), 44, 52, 20000, st.name + ' (숙소)', () => map.popup(st.lat, st.lng, stayPop(st), 52));
}
const stayPin = () => { const e = el('div', 'pin stay'), f = el('div', 'face'); f.append(el('span', 'emo', '🏠')); e.append(f); return e; };
function stayPop(st) {
  const e = el('div', 'pop'); e.append(el('strong', '', '🏠 ' + st.name), el('div', '', st.address));
  if (D.members[st.by]) e.append(el('div', '', D.members[st.by].name + ' 추가'));
  return e;
}
// 가장 가까운 숙소까지 거리
const km = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const near = p => D.stays?.length ? Math.min(...D.stays.map(s => km(p, s))) : null;
const dist = d => d < 1 ? Math.round(d * 1000 / 50) * 50 + 'm' : d.toFixed(1) + 'km';
const open = p => map.popup(p.lat, p.lng, popup(p), p.by.length > 1 || p.picked !== undefined ? 64 : 56);
const color = by => by.length === 1 ? D.members[by[0]].color : `conic-gradient(${by.map((m, i) => `${D.members[m].color} ${i * 360 / by.length}deg ${(i + 1) * 360 / by.length}deg`).join(',')})`;
const ICON = { 맛집: '🍽️', 카페: '☕️', 술집: '🍺', '가볼 곳': '📍' };
const img = (id, c) => { const i = el('img', c); i.src = `/img/${id}.jpg`; i.alt = ''; i.loading = 'lazy'; return i; };
// 지도 핀: 릴스 사진(없으면 종류 아이콘) + 저장한 사람 색 테두리. 겹치면 금색 ★ 배지
function pin(p) {
  const multi = p.by.length > 1, e = el('div', 'pin' + (multi ? ' multi' : '')), face = el('div', 'face');
  e.style.setProperty('--c', color(p.by)); e.style.setProperty('--t', multi ? '#e8c15a' : D.members[p.by[0]].color);
  p.thumbs[0] ? face.append(img(p.thumbs[0])) : face.append(el('span', 'emo', ICON[p.category] || '📍'));
  e.append(face);
  // 누가 저장했는지는 모서리 작은 점으로 (여럿이면 ★개수)
  if (!multi && D.members.length > 1) e.append(el('i', 'who'));
  if (multi) e.append(el('b', 'star', '★' + p.by.length));
  if (p.picked !== undefined) { e.classList.add('picked'); e.append(el('b', 'ok', '✓')); }
  return e;
}
// 목록 사진 모서리의 작은 표시 (색만으로 구분하지 않도록 이름 첫 글자/★)
function tag(p) {
  const multi = p.by.length > 1, t = el('i', 'tag' + (multi ? ' multi' : ''), multi ? '★' + p.by.length : [...D.members[p.by[0]].name.replace(/^@/, '')][0] || '·');
  if (!multi) { const m = D.members[p.by[0]]; t.style.background = m.color; if (m.avatar) { t.textContent = ''; t.classList.add('face'); t.append(img(m.avatar)); } }
  return t;
}
function chip(box, label, on, fn, bg, face) { const b = el('button'); b.type = 'button'; if (bg) { const d = el('i', 'dot' + (face ? ' face' : '')); d.style.background = bg; if (face) d.append(img(face)); b.append(d); } b.append(label); b.setAttribute('aria-pressed', on); b.onclick = fn; box.append(b); return b; }
const names = by => by.map(i => D.members[i].name);
// 원본 게시물 링크 (출처). 인스타는 릴스만 주소를 준다
// 지도앱 버튼: 네이버 지도에서 가게 이름 + 동네로 검색 (카카오에서 찾은 가게도 같은 곳이 나옴)
const naverQ = p => `${p.address.split(' ').slice(0, 3).join(' ')} ${p.name}`;
const naverMap = p => 'https://m.map.naver.com/search?query=' + encodeURIComponent(naverQ(p));
// 폰: 네이버 지도 앱이 있으면 앱으로, 없으면 1.5초 뒤 설치 안내 없는 모바일 웹 검색으로
function openNaver(ev, p) {
  if (!/iPhone|iPad|Android/i.test(navigator.userAgent)) return; // 컴퓨터는 링크 그대로
  ev.preventDefault();
  const web = naverMap(p), t = setTimeout(() => { if (!document.hidden) location.href = web; }, 1500);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(t); }, { once: true });
  location.href = 'nmap://search?query=' + encodeURIComponent(naverQ(p)) + '&appname=' + encodeURIComponent(location.hostname);
}
// 원본은 인스타 앱으로 넘기지 않고 가징 안에서 띄움 (인스타 공식 퍼가기 화면)
function srcLink(p) { const a = el('a', 'src', '인스타 원본'); a.href = p.srcs[0]; a.setAttribute('aria-label', p.name + ' 인스타 원본 보기'); a.onclick = e => { e.preventDefault(); showReel(p); }; return a; }
function showReel(p) {
  const m = p.srcs[0].match(/instagram\.com\/(reel|p)\/([\w-]+)/); if (!m) return;
  const f = document.createElement('iframe'); f.src = `https://www.instagram.com/${m[1]}/${m[2]}/embed/captioned/`; f.title = p.name + ' 인스타 원본'; f.loading = 'lazy'; f.allow = 'encrypted-media; fullscreen';
  $('reelName').textContent = p.name; $('reelBox').replaceChildren(f); $('reelApp').href = p.srcs[0]; $('reel').showModal();
}
$('reelX').onclick = () => $('reel').close();
$('reel').onclose = () => $('reelBox').replaceChildren(); // 닫으면 영상 멈춤
$('reel').onclick = e => { if (e.target === $('reel')) $('reel').close(); };
function popup(p) {
  const e = el('div', 'pop');
  if (p.thumbs[0]) e.append(img(p.thumbs[0]), el('small', 'credit', '사진: 공유한 인스타 게시물'));
  e.append(el('strong', '', p.name), el('div', '', `${p.category} · ${p.address}`), el('div', '', p.by.length > 1 ? `★ ${names(p.by).join(', ')}` : names(p.by)[0]));
  if (p.picked !== undefined) e.append(el('div', 'okline', '✓ 확정' + (D.members[p.picked] ? ` · ${D.members[p.picked].name}` : '')));
  const acts = el('div', 'popacts');
  // 순서: 인스타 원본 → 지도앱 → 지우기
  if (p.srcs?.[0]) { const a = srcLink(p); a.textContent = '인스타 원본'; acts.append(a); }
  { const a = el('a', '', '지도앱'); a.href = naverMap(p); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.onclick = ev => openNaver(ev, p); acts.append(a); }
  if (p.by.includes(D.me)) { const b = el('button', 'del', D.trip.personal ? '지우기' : '이 방에서 빼기'); b.type = 'button'; b.onclick = () => removePlace(p); acts.append(b); }
  if (acts.childElementCount) e.append(acts);
  return e;
}
function draw(fit) {
  const overlap = D.places.filter(p => p.by.length > 1).length;
  const picks = D.places.filter(p => p.picked !== undefined).length;
  if ((who === 'pick' && !picks) || (who === 'both' && !overlap) || (typeof who === 'number' && !D.members[who])) who = 'all';
  // 방: 사람마다 몇 곳 넣었는지 + 겹침·확정. 누르면 그것만 보기
  $('people').replaceChildren(); $('people').hidden = D.trip.personal;
  if (!D.trip.personal) {
    chip($('people'), `모두 ${D.places.length}`, who === 'all', () => { who = 'all'; draw(true); });
    D.members.forEach((m, i) => chip($('people'), `${m.name}${i === D.me ? '(나)' : ''} ${D.places.filter(p => p.by.includes(i)).length}`, who === i, () => { who = i; draw(true); }, m.color, m.avatar));
    if (D.members.length > 1 && overlap) chip($('people'), `★ 겹침 ${overlap}`, who === 'both', () => { who = 'both'; draw(true); }).classList.add('gold');
    if (picks) chip($('people'), `✓ 확정 ${picks}`, who === 'pick', () => { who = 'pick'; draw(true); }).classList.add('green');
  }
  $('cats').replaceChildren();
  ['전체', '맛집', '카페', '술집', '가볼 곳'].forEach(c => chip($('cats'), c, cat === c, () => { cat = c; draw(true); }));
  const regions = [...new Set(D.places.map(p => `${p.sido} ${p.area}`.trim()))].sort((a, b) => a.localeCompare(b, 'ko'));
  if (!regions.includes(region)) region = '';
  // 정렬: 고를 수 있는 것만 보여줌 (내 위치는 위치를 켰을 때, 숙소는 숙소가 있을 때)
  const opts = [['region', '지역별'], ['near', '내 위치에서 가까운 순'], ['stay', '숙소에서 가까운 순'], ['recent', '최근 저장 순'], ['many', '많이 저장한 순']]
    .filter(([k]) => (k !== 'stay' || D.stays?.length) && (k !== 'many' || D.members.length > 1));
  if (!opts.some(([k]) => k === sort) || (sort === 'near' && !here)) sort = 'region';
  $('sort').replaceChildren(...opts.map(([k, t]) => new Option(t, k))); $('sort').value = sort;
  $('region').replaceChildren(new Option('전체', ''), ...regions.map(r => new Option(r, r))); $('region').value = region;
  const ps = D.places.filter(p => (who === 'all' || (who === 'pick' ? p.picked !== undefined : who === 'both' ? p.by.length > 1 : p.by.includes(who))) && (cat === '전체' || p.category === cat) && (!region || `${p.sido} ${p.area}`.trim() === region));
  shown = ps; pins();
  if (fit && map) area(ps);
  $('list').replaceChildren();
  if (!ps.length) $('list').append(el('p', 'note', D.places.length ? '여기에 맞는 곳이 없어요. 다른 조건을 골라보세요.'
    : D.trip.personal ? '아직 저장한 곳이 없어요. 인스타에서 맛집 릴스를 가징 DM으로 공유해보세요.' : `아직 ${D.trip.region.join('·')} 장소가 없어요. 각자 가징 DM으로 릴스를 보내면 여기 모여요.`));
  if (!D.trip.personal) stayBox();
  // 확정한 곳은 맨 위에 따로
  const done = ps.filter(p => p.picked !== undefined);
  if (done.length && who !== 'pick') { $('list').append(el('h2', 'okhead', `✓ 확정 ${done.length}곳`)); done.forEach(p => $('list').append(row(p))); }
  // 지역별(기본)이 아니면 한 줄로 정렬
  const SORTS = { near: p => km(here, p), stay: p => near(p), recent: p => -p.at, many: p => -p.by.length };
  if (sort !== 'region') {
    const rest = ps.filter(p => who === 'pick' || p.picked === undefined).sort((a, b) => SORTS[sort](a) - SORTS[sort](b) || b.by.length - a.by.length);
    if (rest.length && done.length && who !== 'pick') $('list').append(el('h2', '', '나머지'));
    rest.forEach(p => $('list').append(row(p)));
  }
  if (sort === 'region') for (const r of regions) {
    const g = ps.filter(p => `${p.sido} ${p.area}`.trim() === r && (who === 'pick' || p.picked === undefined)).sort((a, b) => b.by.length - a.by.length);
    if (!g.length) continue;
    $('list').append(el('h2', '', r)); g.forEach(p => $('list').append(row(p)));
  }
  hiddenBox();
  $('list').append(el('p', 'foot', '사진은 각자 가징 DM으로 공유한 인스타 게시물에서 가져왔어요. 사진 주인인데 빼고 싶으면 가징 인스타 DM(@ai.nangbi)으로 알려주세요. 바로 지울게요.'));
}
function row(p) {
  const row = el('div', 'row'), go = el('button', 'go'), pic = el('div', 'pic');
  pic.append(p.thumbs[0] ? img(p.thumbs[0]) : el('span', 'emo', ICON[p.category] || '📍'), tag(p));
  go.append(el('strong', '', p.name), el('small', '', `${p.category} · ${p.address.split(' ').slice(1).join(' ')}`));
  const meta = [];
  if (here) meta.push(`📍 ${dist(km(here, p))}`);
  const d = near(p); if (d !== null) meta.push(`🏠 ${dist(d)}`);
  if (D.members.length > 1) meta.push(p.by.length > 1 ? `★ ${names(p.by).join(' ')}` : names(p.by)[0]);
  if (meta.length) go.append(el('small', 'meta' + (p.by.length > 1 ? ' both' : ''), meta.join(' · ')));
  go.onclick = () => { map.focus(p.lat, p.lng); pins(); open(p); scrollTo({ top: 0, behavior: 'smooth' }); };
  row.append(pic, go);
  if (!D.trip.personal) {
    const on = p.picked !== undefined, k = el('button', 'pick' + (on ? ' on' : ''), on ? '✓ 확정' : '확정');
    k.setAttribute('aria-pressed', on); k.setAttribute('aria-label', p.name + (on ? ' 확정 취소' : ' 확정'));
    k.onclick = async () => { if ((await fetch(`/api/${tok}/places/${p.id}/pick`, { method: on ? 'DELETE' : 'POST' })).ok) load(); };
    row.append(k);
  }
  return row;
}
// 빼기: 내가 저장한 장소에선 지우기, 방에선 이 방에서만 빼기
async function removePlace(p) {
  const ok = D.trip.personal ? confirm(`${p.name}을(를) 내가가징에서 지울까요? 들어간 어디가징에서도 빠져요.`) : confirm(`${p.name}을(를) 이 방에서만 뺄까요? 내가가징이랑 다른 방에는 남아요.`);
  if (ok && (await fetch(`/api/${tok}/places/${p.id}` + (D.trip.personal ? '' : '/hide'), { method: D.trip.personal ? 'DELETE' : 'POST' })).ok) load();
}
function stayBox() {
  const box = el('section', 'stays'), h = el('div', 'shead');
  const add = el('button', 'link', '+ 숙소'); add.type = 'button'; add.onclick = openStay;
  h.append(el('strong', '', '🏠 숙소'), add); box.append(h);
  D.stays.forEach(st => {
    const r = el('div', 'stay'), go = el('button', 'go');
    go.append(el('span', '', st.name), el('small', '', st.address.split(' ').slice(1, 4).join(' ')));
    go.onclick = () => { map.focus(st.lat, st.lng); map.popup(st.lat, st.lng, stayPop(st), 52); scrollTo({ top: 0, behavior: 'smooth' }); };
    const b = el('button', 'x', '×'); b.type = 'button'; b.setAttribute('aria-label', st.name + ' 숙소 빼기');
    b.onclick = async () => { if (confirm(`${st.name}을(를) 숙소에서 뺄까요?`) && (await fetch(`/api/${tok}/stays/${st.id}`, { method: 'DELETE' })).ok) load(); };
    r.append(go, b); box.append(r);
  });
  if (!D.stays.length) box.append(el('small', 'hint', '넣으면 장소마다 숙소에서 얼마나 먼지 나와요'));
  $('list').append(box);
}
let stayT;
function openStay() {
  $('sq').value = ''; $('sres').replaceChildren(); $('stay').showModal(); $('sq').focus();
}
$('sq').oninput = () => { clearTimeout(stayT); stayT = setTimeout(findStay, 350); };
$('stayf').onsubmit = e => { if (e.submitter?.value !== 'cancel') { e.preventDefault(); findStay(); } };
async function findStay() {
  const q = $('sq').value.trim(), box = $('sres'); if (!q) return box.replaceChildren();
  box.replaceChildren(el('p', 'note', '찾는 중…'));
  const r = await fetch(`/api/${tok}/stays/search?` + new URLSearchParams({ q })).then(x => x.ok ? x.json() : []).catch(() => []);
  if (q !== $('sq').value.trim()) return;
  box.replaceChildren(); if (!r.length) return box.append(el('p', 'note', '못 찾았어요. 이름이나 주소를 바꿔보세요.'));
  r.forEach(x => {
    const b = el('button', 'res'); b.type = 'button'; b.append(el('strong', '', x.name), el('small', '', x.address));
    b.onclick = async () => { b.disabled = true; if ((await post(`/api/${tok}/stays`, { q, key: x.key })).ok) { $('stay').close(); load(true); } else { b.disabled = false; box.prepend(el('p', 'note', '못 넣었어요. 다시 해보세요.')); } };
    box.append(b);
  });
}
// 방 나가기 (누구나) / 방 폭파 (만든 사람만). 각자 저장한 장소는 그대로
function roomEnd() {
  const box = el('div', 'roomend'), name = `${D.trip.name} 어디가징`;
  const go = async (what, msg) => {
    if (!confirm(msg)) return;
    const r = await fetch(`/api/${tok}/${what}`, { method: 'POST' });
    if (r.ok) location.href = '/t/' + (await r.json()).token; else alert('잠시 뒤 다시 해주세요.');
  };
  const out = el('button', 'ghost', '방 나가기'); out.type = 'button';
  out.onclick = () => go('leave', `${name}에서 나갈까요?\n내 장소는 이 방에서 빠지고, 내가가징에는 그대로 남아요.` + (D.members.length === 1 ? '\n혼자라서 방도 없어져요.' : ''));
  box.append(out);
  if (D.host && D.members.length > 1) {
    const boom = el('button', 'danger', '💥 방 폭파'); boom.type = 'button';
    boom.onclick = () => go('destroy', `${name}을(를) 폭파할까요?\n${D.members.length}명 모두에게서 방이 사라지고, 확정·숙소·날짜도 다 지워져요. 각자 저장한 장소는 남아요.\n되돌릴 수 없어요.`);
    box.append(boom);
  }
  $('roomEndBox').replaceChildren(box);
}
function hiddenBox() {
  if (!D.hidden?.length) return;
  const d = el('details', 'hidden'); d.append(el('summary', '', `이 방에서 뺀 내 장소 ${D.hidden.length}`));
  D.hidden.forEach(h => { const r = el('div', 'row'), b = el('button', 'ghost', '다시 넣기'); b.type = 'button';
    b.onclick = async () => { if ((await fetch(`/api/${tok}/places/${h.id}/hide`, { method: 'DELETE' })).ok) load(); };
    r.append(el('strong', '', h.name), b); d.append(r); });
  $('list').append(d);
}
$('region').onchange = e => { region = e.target.value; draw(true); };
$('sort').onchange = e => {
  sort = e.target.value; localStorage.setItem('gajing.sort', sort);
  if (sort === 'near' && !here) { sort = 'region'; draw(false); return document.querySelector('.locate')?.click(); } // 위치부터 켜고
  draw(false);
};
function header() {
  // 메모가 있으면 메모가 제목, 지역은 그 위에 작게
  const room = `${D.trip.name} 어디가징`;
  $('title').textContent = D.trip.personal ? '내가가징' : D.trip.memo || room; document.title = `${$('title').textContent} · 가징`;
  $('sub').textContent = D.trip.personal ? '' : dateText(); // 지역은 위 방 버튼에 이미 나옴
  if (D.trip.personal) $('title').append(el('span', 'cnt', `${D.places.length}곳`)); // 내가가징 옆에 몇 곳
  $('sub').hidden = !$('sub').textContent;
  $('title').querySelector('button')?.remove();
  if (!D.trip.personal) {
    const e = el('button', 'rename' + (D.trip.memo ? '' : ' empty'));
    // 얇은 연필 선 아이콘 (메모가 없으면 '메모' 글자도)
    e.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
    if (!D.trip.memo) e.append('메모·날짜'); e.type = 'button'; e.setAttribute('aria-label', '방 설정: 메모, 여행 날짜, 초대');
    e.onclick = openMemo;
    $('title').append(' ', e);
  }
  $('trips').replaceChildren();
  D.trips.forEach(t => chip($('trips'), t.personal ? '내가가징' : t.name + (t.memo ? ' · ' + t.memo : t.friends ? ' · ' + t.friends : ''), t.current, () => { if (!t.current) location.href = '/t/' + t.token; }));
  chip($('trips'), '+ 어디가징', false, openMake).classList.add('add');
  $('invite').hidden = true;
}
// 방 설정 창: 메모 · 여행 날짜 · 초대 · 방 나가기를 한 곳에
let dclr = false;
function openMemo() {
  $('memoWho').textContent = `${D.trip.name} 어디가징 · ${D.members.map(m => m.name).join(' ')}`;
  $('memoIn').value = D.trip.memo || ''; $('inviteMsg').textContent = ''; dclr = false;
  cs = D.trip.start; ce = D.trip.end; const b = new Date((cs || ymd(new Date())) + 'T00:00'); cm = new Date(b.getFullYear(), b.getMonth(), 1); cal();
  roomEnd(); $('memoD').returnValue = 'cancel'; $('memoD').showModal();
}
$('dclear').onclick = () => { cs = ce = null; dclr = true; cal(); };
$('inviteBtn').onclick = async () => {
  // 초대 링크는 가징 초대 페이지 → [가징 DM 열기] (카톡 안 브라우저는 인스타 앱으로 못 넘겨서 페이지를 거침)
  const url = `${location.origin}/j/${D.trip.code}`, text = `@${D.myHandle}의 ${D.trip.name} 어디가징${D.trip.memo ? ` (${D.trip.memo})` : ''}\n링크 열고 [복사하고 가징 DM 열기] → 붙여넣고 보내기`;
  if (navigator.share) { try { await navigator.share({ title: `@${D.myHandle}의 ${D.trip.name} 어디가징`, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  await navigator.clipboard?.writeText(`${text}\n${url}`).catch(() => {}); $('inviteMsg').textContent = '링크 복사됨. 카톡이나 DM에 붙여넣기';
};
$('memoD').onclose = async () => {
  if ($('memoD').returnValue !== 'save') return;
  const jobs = [];
  if (($('memoIn').value.trim() || null) !== (D.trip.memo || null)) jobs.push(post(`/api/${tok}/memo`, { memo: $('memoIn').value }));
  if (cs && !ce) ce = cs; // 하루만 눌렀으면 당일치기
  if (dclr && !cs) jobs.push(post(`/api/${tok}/dates`, { start: null, end: null }));
  else if (cs && (cs !== D.trip.start || ce !== D.trip.end)) jobs.push(post(`/api/${tok}/dates`, { start: cs, end: ce }));
  const rs = await Promise.all(jobs);
  if (rs.some(r => !r.ok)) alert('일부를 못 바꿨어요. 다시 해주세요.');
  load();
};
function openMake() {
  const sel = new Set();
  $('pick').replaceChildren();
  REGIONS.forEach(r => { const b = chip($('pick'), r, false, () => { sel.has(r) ? sel.delete(r) : sel.size < 3 && sel.add(r); b.setAttribute('aria-pressed', sel.has(r)); $('makeGo').disabled = !sel.size; }); });
  $('makeGo').disabled = true; $('memo').value = '';
  $('makeGo').onclick = async e => {
    e.preventDefault(); $('makeGo').disabled = true;
    const r = await post(`/api/${tok}/trips`, { regions: [...sel], memo: $('memo').value });
    if (r.ok) location.href = '/t/' + (await r.json()).token; else { alert('지금 만들 수 없어요. 잠시 뒤 다시 해주세요.'); $('makeGo').disabled = false; }
  };
  $('make').showModal();
}
const W = '일월화수목금토', md = s => { const d = new Date(s + 'T00:00'); return `${d.getMonth() + 1}/${d.getDate()}(${W[d.getDay()]})`; };
function dateText() {
  const { start, end } = D.trip; if (!start) return '';
  const n = Math.round((Date.parse(end) - Date.parse(start)) / 864e5), today = ymd(new Date()), left = Math.round((Date.parse(start) - Date.parse(today)) / 864e5);
  const tag = today > end ? '다녀옴' : today >= start ? `여행 ${Math.round((Date.parse(today) - Date.parse(start)) / 864e5) + 1}일차` : left === 0 ? '오늘 출발' : `D-${left}`;
  const sh = x => x.slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/');
  return `${sh(start)}${n ? '–' + sh(end) : ''} · ${n ? `${n}박${n + 1}일` : '당일'} · ${tag}`;
}
// 달력 하나: 가는 날 누르고 → 오는 날 누르기. 하루짜리면 같은 날 두 번
let cs = null, ce = null, cm = null;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function cal() {
  const box = $('cal'), y = cm.getFullYear(), mo = cm.getMonth(), today = ymd(new Date());
  const n = cs && ce ? Math.round((Date.parse(ce) - Date.parse(cs)) / 864e5) : 0;
  $('dnote').textContent = !cs ? '가는 날을 눌러주세요' : !ce ? `${md(cs)} 가는 날 · 이제 오는 날을 눌러주세요` : `${md(cs)}${n ? ' – ' + md(ce) : ''} · ${n ? `${n}박 ${n + 1}일` : '당일'}`;
  $('dclear').hidden = !cs;
  const head = el('div', 'calhead'), prev = el('button', 'ghost', '‹'), next = el('button', 'ghost', '›');
  prev.type = next.type = 'button'; prev.setAttribute('aria-label', '이전 달'); next.setAttribute('aria-label', '다음 달');
  prev.onclick = () => { cm = new Date(y, mo - 1, 1); cal(); }; next.onclick = () => { cm = new Date(y, mo + 1, 1); cal(); };
  head.append(prev, el('strong', '', `${y}년 ${mo + 1}월`), next);
  const grid = el('div', 'calgrid');
  [...W].forEach((w, i) => grid.append(el('span', 'wd' + (i === 0 ? ' sun' : i === 6 ? ' sat' : ''), w)));
  for (let i = 0; i < new Date(y, mo, 1).getDay(); i++) grid.append(el('span'));
  for (let d = 1; d <= new Date(y, mo + 1, 0).getDate(); d++) {
    const k = ymd(new Date(y, mo, d)), b = el('button', 'day', String(d)); b.type = 'button';
    const dow = new Date(y, mo, d).getDay(); if (dow === 0) b.classList.add('sun'); if (dow === 6) b.classList.add('sat');
    if (k === today) b.classList.add('today');
    if (k === cs || k === ce) b.classList.add('end');
    if (cs && ce && k > cs && k < ce) b.classList.add('mid');
    b.setAttribute('aria-pressed', k === cs || k === ce); b.setAttribute('aria-label', md(k));
    b.onclick = () => {
      if (!cs || ce) { cs = k; ce = null; }            // 처음 누르거나 다시 고르기
      else if (k < cs) { cs = k; }                    // 가는 날보다 앞을 누르면 가는 날을 바꿈
      else if ((Date.parse(k) - Date.parse(cs)) / 864e5 > 30) { $('dnote').textContent = '30일까지 돼요.'; return; }
      else ce = k;
      cal();
    };
    grid.append(b);
  }
  box.replaceChildren(head, grid);
}
async function load(fit) {
  const r = await fetch('/api/' + tok); if (!r.ok) { $('title').textContent = '지도를 열 수 없어요'; $('sub').textContent = '가징 DM에 "지도"를 보내서 링크를 다시 받아주세요.'; return; }
  D = await r.json();
  const mine = D.trips.find(t => t.personal); if (mine) localStorage.setItem(ME, mine.token);
  header(); draw(fit);
}
// 초대 링크 (/j/코드)
async function invite() {
  // 카톡 안 브라우저는 인스타 앱을 못 열고 인스타 웹 로그인으로 감 → 사파리·크롬으로 다시 연다
  if (/KAKAOTALK/i.test(navigator.userAgent) && !sessionStorage.getItem('gajing.ext')) {
    sessionStorage.setItem('gajing.ext', '1');
    location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href);
  }

  document.body.classList.add('solo'); $('map').hidden = true;
  ['people', 'cats', 'list'].forEach(x => $(x).replaceChildren()); document.querySelector('.filters').hidden = true;
  const r = await fetch('/api/invite/' + tok);
  if (!r.ok) { $('title').textContent = '없는 초대예요'; $('sub').textContent = '친구한테 링크를 다시 받아주세요.'; return; }
  const v = await r.json(), me = localStorage.getItem(ME);
  $('title').textContent = v.memo ? `@${v.host}의 ${v.name} 어디가징 · ${v.memo}` : `@${v.host}의 ${v.name} 어디가징`; document.title = `${$('title').textContent} · 가징`;
  $('sub').textContent = `${v.n}명 참여 중. 들어가면 내가 저장한 ${v.name} 장소가 이 방 친구들한테 보여요. 다른 지역은 안 보여요.`;
  const box = $('invite'); box.hidden = false; box.replaceChildren();
  // 처음 오는 친구: 버튼 하나로 문구 복사 + 가징 DM 열기 (문구가 미리 들어가면 보내기만)
  // 처음 오는 친구: 1 팔로우 → 2 가징 DM 열기(링크에 방 코드가 실려 있어서 열면 바로 들어감) → 3 답장 [지도 열기]
  const viaDm = () => {
    const msg = `참여 ${tok}`, steps = el('div', 'jsteps');
    const step = (n, title, desc, ...acts) => { const d = el('div', 'jstep'), body = el('div'); body.append(el('strong', '', title)); if (desc) body.append(el('p', '', desc)); acts.forEach(a => body.append(a)); d.append(el('b', 'n', n), body); steps.append(d); };
    const follow = el('a', 'ghost', '가징 팔로우하러 가기'); follow.href = 'https://instagram.com/ai.nangbi'; follow.target = '_blank'; follow.rel = 'noopener noreferrer';
    step('1', '가징 팔로우', '@ai.nangbi을 팔로우한 사람만 쓸 수 있어요. 이미 했으면 넘어가요.', follow);
    const dm = el('a', 'cta', '복사하고 가징 DM 열기'); dm.href = 'https://ig.me/m/ai.nangbi?ref=join_' + tok; dm.target = '_blank'; dm.rel = 'noopener noreferrer';
    // 복사가 끝난 뒤에 인스타로 넘어가야 붙여넣기가 됨
    dm.onclick = async ev => { ev.preventDefault(); await navigator.clipboard?.writeText(msg).catch(() => {}); location.href = dm.href; };
    const code = el('div', 'jcode', msg), kakao = /KAKAOTALK/i.test(navigator.userAgent);
    if (kakao) { // 자동으로 안 넘어간 경우: 사파리·크롬으로 여는 버튼
      dm.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); dm.textContent = '사파리·크롬으로 열기'; dm.onclick = null;
      step('2', '사파리·크롬으로 열기', '카톡 안에서는 인스타가 안 열려요. 바깥 브라우저에서 이 페이지가 다시 열리면 [복사하고 가징 DM 열기]를 눌러주세요.', dm);
    } else step('2', '가징 DM 열고 붙여넣어 보내기', '버튼을 누르면 아래 글이 복사되고 가징 DM이 열려요. 입력창을 길게 눌러 붙여넣고 보내면 끝. ("초대받은 방 들어가기" 버튼이 보이면 그걸 눌러도 돼요)', code, dm);
    step('3', '가징 답장의 [지도 열기] 누르기', '끝. 내가 저장한 ' + (v.name || '') + ' 장소가 이 방에 같이 보여요.');
    box.append(steps);
  };
  if (!me) return viaDm();
  const b = el('button', 'cta', '참여하기'); b.type = 'button'; box.append(b);
  b.onclick = async () => {
    b.disabled = true; const j = await post(`/api/${me}/join`, { code: tok });
    if (j.ok) return location.href = '/t/' + (await j.json()).token;
    b.remove(); if (j.status === 409) return box.append(el('p', 'note', '8명 꽉 차서 못 들어가요.'));
    localStorage.removeItem(ME); viaDm();
  };
}
if (mode === 'j') invite();
else makeMap($('map')).then(m => { map = m; map.onZoom(pins); locate(); load(true); });
// 지도 오른쪽 아래 '내 위치' 버튼
function locate() {
  const b = el('button', 'locate'); b.type = 'button'; b.setAttribute('aria-label', '내 위치로'); b.title = '내 위치로'; b.append(el('i'));
  ['click', 'mousedown', 'touchstart', 'dblclick'].forEach(t => b.addEventListener(t, e => e.stopPropagation()));
  b.onclick = () => {
    if (!navigator.geolocation) return alert('이 브라우저는 위치를 못 써요.');
    b.classList.add('busy');
    navigator.geolocation.getCurrentPosition(pos => {
      b.classList.remove('busy'); b.classList.add('on');
      here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      map.me(here.lat, here.lng); map.center(here.lat, here.lng, 5);
      if (wantNear || $('sort').value === 'region' && localStorage.getItem('gajing.sort') === 'near') sort = 'near'; wantNear = false;
      if (D) draw(false);
    }, () => { b.classList.remove('busy'); alert('위치를 못 가져왔어요. 휴대폰 설정에서 이 브라우저의 위치 허용을 켜주세요.'); },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  };
  $('map').append(b);
}
