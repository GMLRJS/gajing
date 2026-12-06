const clean = s => (s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
export const norm = s => (s || '').normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
const SIDO = { 서울특별시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천', 광주광역시: '광주', 대전광역시: '대전', 울산광역시: '울산', 세종특별자치시: '세종', 경기도: '경기', 강원도: '강원', 강원특별자치도: '강원', 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 제주도: '제주', 제주특별자치도: '제주' };
export function categorize(c) {
  if (/술집|호프|이자카야|와인|칵테일|주점|포장마차|맥주|바\(BAR\)/i.test(c)) return '술집';
  if (/카페|커피|디저트|베이커리|제과|찻집|아이스크림/.test(c)) return '카페';
  if (/음식|한식|일식|중식|양식|분식|식당|육류|고기|해물|생선|국수|냉면|치킨|피자|뷔페|요리|아시아|퓨전|패스트푸드|FD6/.test(c)) return '맛집';
  return '가볼 곳';
}
export function makePlace({ name, road, lot, category, lat, lng, url }) {
  const address = road || lot || '';
  const [s0 = '', a = ''] = address.split(/\s+/);
  const sido = SIDO[s0] || s0 || '기타';
  const addr = [sido, ...address.split(/\s+/).slice(1)].join(' ');
  return { key: norm(name) + '|' + norm(addr), name, address: addr, lot: lot || '', sido, area: sido === '세종' ? '세종시' : a, category: categorize(category || ''), lat, lng, url: url || '' };
}
async function json(url, headers) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('장소 검색 실패 ' + r.status);
  return r.json();
}
export async function search(q, env = process.env) {
  if (env.KAKAO_REST_API_KEY) {
    const j = await json('https://dapi.kakao.com/v2/local/search/keyword.json?' + new URLSearchParams({ query: q, size: '10' }), { Authorization: 'KakaoAK ' + env.KAKAO_REST_API_KEY });
    return j.documents.map(d => makePlace({ name: d.place_name, road: d.road_address_name, lot: d.address_name, category: d.category_name + ' ' + d.category_group_code, lat: +d.y, lng: +d.x, url: d.place_url.replace(/^http:/, 'https:') }));
  }
  if (env.NAVER_HUB_ID) return searchNaver(q, env);
  throw new Error('장소 검색 키가 없어요');
}
// 캡션에 적힌 주소 → 위치 (카카오 주소 검색)
export async function geocode(address, env = process.env) {
  if (!env.KAKAO_REST_API_KEY || !address) return null;
  const j = await json('https://dapi.kakao.com/v2/local/search/address.json?' + new URLSearchParams({ query: address, size: '1' }), { Authorization: 'KakaoAK ' + env.KAKAO_REST_API_KEY });
  const d = j.documents?.[0]; if (!d) return null;
  return { lat: +d.y, lng: +d.x, road: d.road_address?.address_name || '', lot: d.address?.address_name || d.address_name || '' };
}
// 그 위치 근처(300m)에서 이름으로 찾기
export async function searchNear(q, at, env = process.env) {
  if (!env.KAKAO_REST_API_KEY) return [];
  const j = await json('https://dapi.kakao.com/v2/local/search/keyword.json?' + new URLSearchParams({ query: q, x: at.lng, y: at.lat, radius: '300', sort: 'distance', size: '5' }), { Authorization: 'KakaoAK ' + env.KAKAO_REST_API_KEY });
  return j.documents.map(d => makePlace({ name: d.place_name, road: d.road_address_name, lot: d.address_name, category: d.category_name + ' ' + d.category_group_code, lat: +d.y, lng: +d.x, url: d.place_url.replace(/^http:/, 'https:') }));
}
// 그 주소 건물에 있는 가게 (상호 없이 주소만 적힌 글). 음식점·카페 중 주소가 똑같은 곳만
const CATS = { 맛집: ['FD6'], 술집: ['FD6'], 카페: ['CE7'], '가볼 곳': ['FD6', 'CE7', 'AT4'] };
export async function placesAt(at, kind, env = process.env) {
  if (!env.KAKAO_REST_API_KEY) return [];
  const all = [];
  for (const code of CATS[kind] || ['FD6', 'CE7']) {
    const j = await json('https://dapi.kakao.com/v2/local/search/category.json?' + new URLSearchParams({ category_group_code: code, x: at.lng, y: at.lat, radius: '50', sort: 'distance', size: '15' }), { Authorization: 'KakaoAK ' + env.KAKAO_REST_API_KEY });
    all.push(...j.documents.map(d => makePlace({ name: d.place_name, road: d.road_address_name, lot: d.address_name, category: d.category_name + ' ' + d.category_group_code, lat: +d.y, lng: +d.x, url: d.place_url.replace(/^http:/, 'https:') })));
  }
  return all;
}
// 네이버 지역 검색 (NAVER API HUB). 카카오에 없는 새 가게·작은 가게를 찾을 때
export async function searchNaver(q, env = process.env) {
  const id = (env.NAVER_HUB_ID || '').trim(), key = (env.NAVER_HUB_SECRET || '').trim();
  if (!id || !key) return [];
  const j = await json('https://naverapihub.apigw.ntruss.com/search/v1/local?' + new URLSearchParams({ query: q, display: '5' }), { 'X-NCP-APIGW-API-KEY-ID': id, 'X-NCP-APIGW-API-KEY': key });
  return (j.items || []).map(d => { const name = clean(d.title); return makePlace({ name, road: d.roadAddress, lot: d.address, category: d.category, lat: +d.mapy / 1e7, lng: +d.mapx / 1e7, url: 'https://map.naver.com/p/search/' + encodeURIComponent(name + ' ' + (d.roadAddress || d.address)) }); });
}
const inRegion = (p, region) => {
  const t = (region || '').split(/[\s,·/]+/).map(x => norm(SIDO[x] || x)).filter(Boolean);
  const hay = norm(p.address + p.lot + p.name);
  return t.length ? t.filter(x => hay.includes(x) || (x.length > 2 && hay.includes(x.replace(/[시군구동읍면]$/, '')))).length / t.length : 0;
};
// 글자 두 개씩 묶어 얼마나 겹치는지 (캡션 '황제닭발숯불꼼장어' ↔ 지도 '황제닭발꼼장어' 같은 경우). 이것만으로는 확정하지 않고 물어본다
const pairs = x => Array.from({ length: Math.max(0, [...x].length - 1) }, (_, i) => [...x].slice(i, i + 2).join(''));
export function similar(a, b) {
  const A = pairs(a), B = pairs(b); if (!A.length || !B.length) return 0;
  const left = [...B]; let hit = 0;
  for (const x of A) { const i = left.indexOf(x); if (i >= 0) { hit++; left.splice(i, 1); } }
  return 2 * hit / (A.length + B.length);
}
/** 확실할 때만 hit. 애매하면 candidates로 사용자에게 물어본다. */
// 건물 번지까지 같은지 (시·도 표기는 달라도 됨: '부산광역시 …' ↔ '부산 …')
const tail = a => norm((a || '').trim().split(/\s+/).slice(1).join(''));
const sameAddr = (p, at) => (at.road && tail(p.address) === tail(at.road)) || (at.lot && tail(p.lot) === tail(at.lot));
export async function resolve({ name, region, address = '', kind = '' }, find = search, geo = geocode, near = searchNear, at0 = placesAt) {
  // 상호 없이 주소만 있으면: 그 주소에 있는 가게가 하나면 그것, 여러 곳이면 물어봄, 없으면 못 찾음
  if (!(name || '').trim()) {
    const at = address && await geo(address).catch(() => null);
    if (!at) return { candidates: [] };
    const here = (await at0(at, kind).catch(() => [])).filter(p => sameAddr(p, at));
    const uniq = [...new Map(here.map(p => [p.key, p])).values()];
    return uniq.length === 1 ? { hit: uniq[0] } : { candidates: uniq.slice(0, 3) };
  }
  // 캡션에 주소가 있으면 그 주소가 제일 확실함: 근처에 같은 이름 가게가 있으면 그것, 없으면(지도에 없는 가게) 그 주소 위치에 저장
  const at = address && await geo(address).catch(() => null);
  if (at) {
    const n = norm(name), base = n.replace(/(본|[가-힣]{1,4})점$/, '');
    const close = (await near(name, at).catch(() => [])).concat(base !== n ? await near(name.replace(/\s*\S*점$/, ''), at).catch(() => []) : [])
      .find(p => { const m = norm(p.name); if (m !== n && /점$/.test(m) && /점$/.test(n)) return false; /* 다른 지점이면 아님 */ return m === n || m.startsWith(base) || base.startsWith(m) || similar(m, n) >= 0.6; });
    if (close) return { hit: close };
    const p = makePlace({ name, road: at.road, lot: at.lot, category: '', lat: at.lat, lng: at.lng, url: `https://map.kakao.com/link/map/${encodeURIComponent(name)},${at.lat},${at.lng}` });
    return { hit: { ...p, category: ['맛집', '카페', '술집', '가볼 곳'].includes(kind) ? kind : '맛집' } };
  }
  const first = await pick(name, region, find);
  if (first.hit || find !== search) return first; // 테스트처럼 찾는 함수를 따로 줬으면 그것만
  const second = await pick(name, region, q => searchNaver(q).catch(() => []));
  if (second.hit) return second;
  return { candidates: [...first.candidates, ...second.candidates.filter(c => !first.candidates.some(f => f.key === c.key || (norm(f.name) === norm(c.name) && Math.abs(f.lat - c.lat) + Math.abs(f.lng - c.lng) < 0.002)))].slice(0, 3) };
}
async function pick(name, region, find) {
  let list = await find([region, name].filter(Boolean).join(' '));
  if (!list.length && region) list = await find(name);
  // 캡션 오타(슻불 등)로 못 찾으면 이름 앞부분으로 한 번 더. 이렇게 찾은 건 비슷한 이름이라 확정하지 않고 물어본다
  let loose = false;
  // "초원 숯불 바베큐치킨 호프"처럼 캡션 이름에 군말이 붙으면 끝 단어를 하나씩 떼서 다시
  const words = name.trim().split(/\s+/);
  while (!list.length && words.length > 1) { words.pop(); if (norm(words.join('')).length < 4) break; list = await find([region, words.join(' ')].filter(Boolean).join(' ')); loose = list.length > 0; }
  const half = [...name].slice(0, Math.max(2, Math.floor([...name].length / 2))).join('');
  if (!list.length && [...name].length >= 6) { list = await find([region, half].filter(Boolean).join(' ')); loose = true; }
  const n = norm(name);
  const scored = list.map(p => {
    const m = norm(p.name);
    const s = m === n ? 3 : n.length >= 2 && (m.startsWith(n) || n.startsWith(m)) ? 2 : n.length >= 3 && m.includes(n) ? 1 : similar(m, n) >= 0.6 ? 0.5 : 0;
    return { p, s, r: inRegion(p, region) };
  }).filter(x => x.s).sort((a, b) => b.s - a.s || b.r - a.r);
  const top = scored[0];
  if (!top) return { candidates: [] };
  const rivals = scored.filter(x => x.s === top.s && x.r === top.r);
  if (!loose && rivals.length === 1 && top.s >= 2 && (region ? top.r >= 0.5 : scored.length === 1 && top.s === 3)) return { hit: top.p };
  return { candidates: scored.slice(0, 3).map(x => x.p) };
}
