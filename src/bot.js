import { extract as realExtract, snap as realSnap } from './extract.js';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
export const THUMBS = path.join(import.meta.dirname, '..', 'data', 'thumbs');
import { resolve as realResolve, search as realSearch, norm, similar } from './places.js';

const ICON = { 카페: '☕️', 맛집: '🍽️', 술집: '🍺', '가볼 곳': '📍' };
const HELP = `가징임. 자동 응답 봇임 🤖
맛집·카페 릴스나 게시물 공유하면 지역별로 모아둠.

· 지도 : 모은 곳 보기
· 찾기 전포 ○○커피 : 이름으로 저장
· 참여 코드 : 친구 어디가징 들어가기
· 전체삭제 : 내 정보 다 지우기

친구랑 쓰는 어디가징은 지도 페이지에서 만듦.

공유한 게시물은 가게 찾으려고 AI로 분석함. 대화나 개인 사진은 보내지 말기.`;

// 해외는 아직 준비 중 (카카오 검색·지도가 국내만 됨). 지역에 해외 지명이나 일본어·태국어 글자가 있으면 해외로 봄
const ABROAD = /일본|도쿄|동경|오사카|교토|후쿠오카|삿포로|홋카이도|오키나와|나고야|요코하마|고베|가나자와|대만|타이베이|타이중|가오슝|홍콩|마카오|중국|상하이|베이징|칭다오|태국|방콕|치앙마이|푸켓|파타야|베트남|다낭|호치민|하노이|치바현|나트랑|푸꾸옥|호이안|달랏|싱가포르|말레이시아|쿠알라룸푸르|코타키나발루|인도네시아|발리|필리핀|세부|보라카이|마닐라|괌|사이판|하와이|미국|뉴욕|엘에이|로스앤젤레스|샌프란시스코|라스베이거스|캐나다|밴쿠버|토론토|영국|런던|프랑스|파리|이탈리아|로마|밀라노|피렌체|베네치아|스페인|바르셀로나|마드리드|독일|베를린|뮌헨|스위스|체코|프라하|오스트리아|비엔나|호주|시드니|멜버른|뉴질랜드|몽골|울란바토르|라오스|비엔티안|캄보디아|씨엠립|[\u3040-\u30ff\u0e00-\u0e7f]/;
export const isAbroad = f => ABROAD.test(`${f.region || ""} ${f.name || ""}`);
export function makeBot(db, { extract = realExtract, resolve = realResolve, search = realSearch, snap = (url, w = 240) => realSnap(url, THUMBS, w),
  dropThumbs = ids => Promise.all(ids.map(x => unlink(path.join(THUMBS, x + '.jpg')).catch(() => {}))), publicUrl = '', dailyLimit = 20 } = {}) {
  const link = (u, t) => `${publicUrl}/t/${db.get('SELECT token FROM members WHERE trip=? AND user=?', t, u).token}`;
  const saved = (u, trip, p, thumb, src) => {
    const { isNew, others } = db.save(trip, u, p, thumb, src);
    const tail = others.length ? `\n   ⭐ ${others.map(h => '@' + h).join(', ')}도 저장함. 같이 가면 될 듯.` : '';
    return `${isNew ? '✅ 저장함.' : '이미 있음.'} ${ICON[p.category]} ${p.name} (${p.sido} ${p.area})${tail}`;
  };
  // 캡션에 지역이 없을 때 쓰는 그 사람의 주 활동 지역 (제일 많이 저장한 시·도)
  const homeOf = u => db.get('SELECT p.sido s FROM saves v JOIN places p ON p.id=v.place WHERE v.user=? GROUP BY p.sido ORDER BY count(*) DESC LIMIT 1', u)?.s;
  const inHome = (c, home) => (c.sido || '') === home || (c.address || '').startsWith(home);
  const likely = (u, f, c) => {
    const a = norm(f.name), b = norm(c.name);
    if (!(a.length >= 3 && (b.startsWith(a) || a.startsWith(b) || similar(a, b) >= 0.6))) return false;
    const regs = (f.region || '').split(/[\s,·/]+/).map(norm).filter(x => x.length >= 2);
    const hay = norm(c.address + c.lot);
    return regs.length ? regs.some(x => hay.includes(x) || (x.length > 2 && hay.includes(x.replace(/[시군구동읍면]$/, '')))) : !!homeOf(u) && inHome(c, homeOf(u));
  };
  const narrow = (u, f, cs) => {
    const home = homeOf(u), mine = new Set(db.all('SELECT p.key FROM saves v JOIN places p ON p.id=v.place WHERE v.user=?', u).map(x => x.key));
    for (const keep of [c => f.kind && c.category === f.kind, c => home && inHome(c, home), c => mine.has(c.key)]) {
      const left = cs.filter(keep);
      if (left.length === 1) return { hit: left[0] };
      if (left.length > 1) cs = left;
    }
    return { candidates: cs };
  };
  // 후보 질문은 한 번에 하나씩, 나머지는 pending.queue에 대기
  // 못 찾은 공유를 남김 (보낸 사람은 안 남김). 기록이 실패해도 답장에는 영향 없게
  const miss = (reason, name, caption, url) => { try { db.run('INSERT INTO misses(reason,name,caption,url) VALUES(?,?,?,?)', reason, name || null, caption ? String(caption).slice(0, 1000) : null, url || null); } catch {} };
  function ask(u, queue, lines, trip) {
    while (queue.length) {
      const q = queue[0];
      db.setPending(u, { queue, trip });
      if (!q.candidates.length) { queue.shift(); continue; } // 지도에 없으면 묻지 않고 넘어감 (DM에 글 치게 하지 않기)
      // 후보가 하나뿐이면 확실하지 않은 것(비슷한 이름·지역 추측)이라 묻지 않고 넘어감. 묻는 건 같은 이름이 여러 곳일 때만 (사용자 결정)
      if (q.candidates.length === 1) { miss('후보 1개라 안 물음', `${q.name} → ${q.candidates[0].name}`, null, q.src); queue.shift(); continue; }
      lines.push(`\n${q.name}: 여러 개 나옴. 어디임\n` + q.candidates.map((c, i) => `${i + 1}. ${c.name} · ${c.address}`).join('\n'));
      return [...q.candidates.map((c, i) => ({ title: `${i + 1}`, payload: `pick:${i}` })), { title: '넘어가기', payload: 'skip' }];
    }
    db.setPending(u, null);
    return undefined;
  }
  // 지도 링크: 고를 버튼이 없으면 '지도 열기' 버튼으로 (주소 글자 따로 안 씀)
  // 고를 버튼(이거?·건너뛰기)이 있으면 인스타가 버튼을 같이 못 붙여서 주소를 글로
  const out = (u, trip, lines, quick) => {
    const url = link(u, trip);
    let body = lines.join('\n');
    if (!quick) {
      while (body.length > 600) body = body.slice(0, -2).trimEnd() + '…'; // 버튼 붙은 글은 640자까지
      return { text: body, link: url };
    }
    const tail = `\n\n🗺️ ${url}`;
    // 인스타 한도 1000바이트. 링크는 잘리지 않게 본문만 줄인다
    while (Buffer.byteLength(body + tail) > 980) body = body.slice(0, -2).trimEnd() + '…';
    return { text: body + tail, quick };
  };

  const gatedSeen = new Map(); // 팔로우 안내 보낸 시각 (저장하지 않으려고 DB 대신 메모리)
  // 프로필 사진은 하루 한 번만 받아 둔다 (인스타 사진 주소는 만료됨). 실패해도 답장엔 영향 없음
  async function avatarOf(u, url) {
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), me = db.get('SELECT avatar, avatar_day FROM users WHERE id=?', u);
    if (!url || me.avatar_day === day) return;
    db.run('UPDATE users SET avatar_day=? WHERE id=?', day, u);
    const id = await snap(url, 128);
    if (id) { db.run('UPDATE users SET avatar=? WHERE id=?', id, u); if (me.avatar) await dropThumbs([me.avatar]); }
  }
  return async function handle({ userId, name, handle = null, avatar = null, text = '', payload, ref = null, attachments = [], gated = false, owner = false }) {
    // 초대 링크로 들어옴 (링크에 실린 ref, 또는 DM 속 [들어가기] 버튼)
    const join = (/^join_([A-Z0-9]{8})$/i.exec(ref || '') || /^join_([A-Z0-9]{8})$/i.exec(payload || ''))?.[1];
    // 팔로우 안 한 사람: 아무것도 저장하지 않고 안내만
    if (gated) {
      // 팔로우 안내는 10분에 한 번까지 (아무 답도 없으면 헷갈려서). 초대 링크로 온 건 항상
      const now = Date.now();
      if (!join && now - (gatedSeen.get(userId) || 0) < 10 * 60e3) return null;
      if (gatedSeen.size > 5000) gatedSeen.clear();
      gatedSeen.set(userId, now);
      const follow = { type: 'url', title: '가징 팔로우하기', url: 'https://instagram.com/ai.nangbi' };
      const intro = '가징임.\n맛집·카페 릴스나 게시물 DM으로 공유하면 지도에 모아줌.\n친구랑 같이 보는 지도도 만들 수 있음.\n\n';
      if (join) {
        const x = db.get('SELECT name FROM trips WHERE code=? AND personal=0', join.toUpperCase());
        return { text: `${x ? x.name + ' 어디가징에 초대받음.\n' : ''}가징은 팔로우한 사람만 씀.\n팔로우하고 아래 [들어가기] 누르면 끝.`,
          buttons: [follow, { type: 'postback', title: '팔로우했음, 들어가기', payload: 'join_' + join.toUpperCase() }] };
      }
      return { text: intro + '가징은 팔로우한 사람만 씀.\n팔로우하고 아래 버튼 누른 다음 다시 보내주기.', buttons: [follow, { type: 'postback', title: '팔로우했음', payload: 'follow_ok' }] };
    }
    const u = db.user(userId, name, handle).id;
    avatarOf(u, avatar).catch(() => {});
    let t = (payload || text).trim();
    if (t === 'follow_ok') return { text: '확인함. 이제 맛집 릴스나 게시물 공유하면 지도에 저장함.' };
    if (join && !attachments.length) t = '참여 ' + join.toUpperCase();
    // 처음 대화 안내 버튼(아이스브레이커)
    else if (t === 'ib_help') t = '도움말';
    else if (t === 'ib_map') t = '지도';
    else if (t === 'ib_join') return { text: '친구한테 받은 초대 링크를 눌러서 가징 DM을 열면 바로 들어감.\n링크가 없으면 친구한테 "참여 코드"를 받아서 여기 보내주기.' };
    const trip = db.personalTrip(u); // DM으로 보낸 건 전부 내가 저장한 장소. 공유방 담기는 웹에서
    const pending = JSON.parse(db.get('SELECT pending FROM users WHERE id=?', u).pending || 'null');
    // 인스타에서 '공유'한 게시물만. 직접 올린 사진·영상, 스토리, 음성은 열어보지도 않는다
    const SHARED = ['ig_reel', 'reel', 'ig_post', 'post', 'share', 'unsupported_type'];
    const media = attachments.filter(a => a.url && SHARED.includes(a.originalType || a.type));
    const first = db.firstTime(u);
    const guide = () => first ? { text: HELP } : null; // null = 답장하지 않음
    const LIMIT = { text: `오늘 ${dailyLimit}번 다 씀. 가지도 쉬어야 함. 내일 다시 보내주기.` };

    // 쓰레드 등 인스타가 내용 없이 빈 카드로 넘겨주는 공유
    if (!media.length && attachments.some(a => (a.type || a.originalType) === 'template' && !a.url && !(a.payload?.generic?.elements || []).length))
      return { text: '이건 내용이 안 넘어와서 못 읽음. 쓰레드 글은 아직 안 됨.\n인스타 릴스나 게시물로 공유해주기.' };
    if (media.length) {
      if (!owner && !db.spend(u, dailyLimit)) return LIMIT;
      // 공유 하나가 share+ig_post 두 번으로 올 수 있어 중복 제거
      const uniq = [...new Map(media.map(a => [a.payload?.ig_post_media_id || a.payload?.reel_video_id || a.url, a])).values()].slice(0, 3);
      const found = [];
      for (const a of uniq) {
        const [ps, thumb] = await Promise.all([extract({ caption: [a.payload?.title || a.title, text].filter(Boolean).join('\n'), url: a.url }), snap(a.url)]);
        // 원본 링크: 인스타가 릴스만 주소를 준다 (게시물은 내부 번호뿐)
        const src = /^https:\/\/www\.instagram\.com\/(reel|p)\/[\w-]+\/?$/.test(a.url) ? a.url : null;
        ps.forEach(f => found.push({ ...f, thumb, src, caption: a.payload?.title || a.title, url: a.url }));
        if (!ps.length) miss('이름 못 뽑음', null, a.payload?.title || a.title, a.url);
        if (!ps.length && thumb) dropThumbs([thumb]);
      }
      if (!found.length) {
        // 캡션·사진 어디에도 가게 이름이 없으면 아무 답도 안 함 (사용자 결정)
        return null;
      }
      const lines = [`📂 ${trip.name}`], queue = [];
      if (first) lines.push('🤖 자동 응답 봇임. 게시물은 AI로 분석함. 사용법은 "도움말"');
      // 해외는 찾지 않고 안내만
      const abroad = found.filter(isAbroad); found.splice(0, found.length, ...found.filter(f => !isAbroad(f)));
      if (abroad.length && !found.length) { await dropThumbs(abroad.map(f => f.thumb).filter(Boolean)); return { text: '🌏 해외 장소는 아직 준비 중임. 지금은 국내만 저장됨.' }; }
      if (abroad.length) lines.push(`🌏 ${abroad.map(f => f.name).join(', ')}: 해외는 아직 준비 중임.`);
      for (const f of found) {
        let r = await resolve(f);
        // 지역 없는 글("우리 초원은~" 같은 가게 계정 글): 내가 제일 많이 저장한 지역에서도 찾아보고, 확정하지 않고 물어봄
        const home = !r.hit && !f.region && homeOf(u);
        if (home) { const h = await resolve({ ...f, region: home }); r = h.hit ? { hit: h.hit } : { candidates: (h.candidates.filter(c => inHome(c, home)).length ? h.candidates.filter(c => inHome(c, home)) : r.candidates) }; }
        // 최대한 안 묻기 (사용자 결정): 여러 곳이면 가게 종류 → 내 주 지역 → 이미 저장한 곳 순으로 좁혀서 하나 남으면 그걸로
        if (!r.hit && r.candidates.length > 1) r = narrow(u, f, r.candidates);
        // 후보가 하나뿐이어도 이름이 아주 비슷하고 지역이 맞으면 바로 저장 (스타벅스 서면점 → 스타벅스 부산서면점). 답은 다른 저장과 똑같이
        if (!r.hit && f.name && r.candidates.length === 1 && likely(u, f, r.candidates[0])) r = { hit: r.candidates[0] };
        // 묻는 건 상호만 있고 주소가 없을 때뿐. 주소로 찾았는데 그 건물에 여러 곳이면 묻지 않고 넘어감 (사용자 결정)
        if (!r.hit && !f.name && r.candidates.length > 1) { miss('주소에 가게 여러 곳', [f.address, ...r.candidates.map(c => c.name)].join(' / '), f.caption, f.url); r = { candidates: [], noted: true }; }
        r.hit ? lines.push(saved(u, trip.id, r.hit, f.thumb, f.src)) : queue.push({ name: f.name || f.address, candidates: r.candidates, thumb: f.thumb, src: f.src });
        if (!r.hit && !r.candidates.length && !r.noted) miss(f.name ? '검색에 없음' : '주소에 가게 없음', [f.name, f.region, f.address].filter(Boolean).join(' / '), f.caption, f.url);
      }
      // 여러 장짜리 게시물은 인스타가 첫 장만 넘겨준다
      if (found.length <= 2 && uniq.some(a => (a.originalType || a.type) === 'ig_post')) lines.push('\n📸 여러 장짜리는 보고 있던 장만 보임. 다른 가게는 그 장으로 넘겨서 다시 공유하기.');
      // 못 찾은 건 조용히 버림. 저장한 것도 물어볼 것도 없으면 아무 답도 안 함
      const lost = queue.filter(q => q.candidates.length < 2).map(q => q.thumb).filter(t => t && !queue.some(q => q.candidates.length > 1 && q.thumb === t));
      if (lost.length) await dropThumbs(db.unusedThumbs(lost));
      if (!queue.some(q => q.candidates.length > 1) && !lines.some(l => /저장함|이미 있음|해외/.test(l))) { ask(u, queue, lines, trip.id); return null; }
      return out(u, trip.id, lines, ask(u, queue, lines, trip.id));
    }
    if (!t || attachments.length) return guide();
    let m;
    if (/^(도움말|도움|help|안녕.*|시작)$/i.test(t)) return { text: HELP };
    if (/^(지도|정리|목록|링크)$/.test(t)) return out(u, trip.id, [`📂 ${trip.name}`]);
    if ((m = t.match(/^참여\s+([A-Z0-9]{8})$/i) || t.match(/\/j\/([A-Z0-9]{8})(?![A-Z0-9])/i))) {
      const x = db.get('SELECT * FROM trips WHERE code=? AND personal=0', m[1].toUpperCase());
      if (!x) return { text: '그런 어디가징 없음. 코드 다시 확인해보기.' };
      if (!db.join(x.id, u)) return { text: '8명 꽉 참. 못 들어감.' };
      db.setPending(u, null);
      return out(u, x.id, [`${x.name} 어디가징 들어옴.`, `내가 저장한 ${(x.region || '').split(',').join('·')} 장소가 여기 자동으로 모이고 친구들한테 보임. 다른 지역은 안 보임.`, ...(first ? ['', '📌 맛집 릴스나 게시물을 가징한테 공유하면 지도에 저장됨.'] : [])]);
    }
    if (t === '전체삭제') { db.setPending(u, { wipe: true }); return { text: '저장한 곳이랑 어디가징 참여 기록 다 지움. 되돌릴 수 없음. 진짜 지움', quick: [{ title: '응, 지워', payload: 'wipe' }, { title: '아니', payload: 'skip' }] }; }
    if (pending?.wipe) {
      if (t === 'wipe' || t === '응, 지워') { const th = [...db.thumbsOf(u), db.get('SELECT avatar FROM users WHERE id=?', u).avatar].filter(Boolean); db.deleteUser(u); await dropThumbs(db.unusedThumbs(th)); return { text: '다 지움. 그동안 고마웠음.' }; }
      db.setPending(u, null); return { text: '그대로 둠.' };
    }
    // 후보를 물어본 뒤 여행이 바뀌어도 처음 여행에 저장
    if (pending?.queue) {
      const target = db.get('SELECT t.* FROM trips t JOIN members m ON m.trip=t.id WHERE t.id=? AND m.user=?', pending.trip, u) || trip;
      const [q, ...rest] = pending.queue;
      if (q.candidates.length === 1 && /^(맞음|맞아|ㅇㅇ|응)$/.test(t)) t = 'pick:0';
      if ((m = t.match(/^(?:pick:([0-2])|([1-3]))$/))) {
        const c = q.candidates[m[1] !== undefined ? +m[1] : m[2] - 1];
        if (c) { const lines = [saved(u, target.id, c, q.thumb, q.src)]; return out(u, target.id, lines, ask(u, rest, lines, target.id)); }
      }
      if (/^(skip|건너뛰기|넘어가기)$/.test(t)) { miss('후보 넘어감', [q.name, ...q.candidates.map(c => c.name)].join(' / '), null, q.src); if (q.thumb && !rest.some(x => x.thumb === q.thumb)) await dropThumbs(db.unusedThumbs([q.thumb])); if (!rest.length) { db.setPending(u, null); return null; } const lines = []; return out(u, target.id, lines, ask(u, rest, lines, target.id)); } // 건너뛰면 조용히. 남은 질문만 이어서
      if (t.length > 40) return null;
      if (!owner && !db.spend(u, dailyLimit)) return LIMIT;
      // "대전"처럼 지역만 보내면 물어본 가게 이름에 붙여서 다시 찾음
      const regionOnly = q.name !== '이 게시물' && t.length <= 10 && !norm(t).includes(norm(q.name)) && !norm(q.name).includes(norm(t));
      const r = await resolve(regionOnly ? { name: q.name, region: t } : { name: t }), lines = [];
      if (r.hit) { lines.push(saved(u, target.id, r.hit, q.thumb, q.src)); return out(u, target.id, lines, ask(u, rest, lines, target.id)); }
      return out(u, target.id, lines, ask(u, [{ name: (regionOnly ? q.name : t).slice(0, 40), candidates: r.candidates.slice(0, 3), thumb: q.thumb, src: q.src }, ...rest], lines, target.id));
    }
    if (payload) return { text: '이미 끝난 질문임. 게시물 다시 공유해주기.' };
    // 칭찬·고맙다는 말에만 짧게 답한다. 그 외 일반 대화에는 답하지 않는다
    if (t.length <= 20 && /(잘한다|잘하네|잘하는|최고|고마|감사|짱|굿|좋다|좋네|좋아|대박|천재|ㄳ|ㄱㅅ|땡큐|thx|thank)/i.test(t)) return { text: '고마움.' };
    // 일반 대화에는 답하지 않는다
    if (!(m = t.match(/^찾기\s+(.{2,40})$/))) return guide();
    if (!owner && !db.spend(u, dailyLimit)) return LIMIT;
    const c = (await search(m[1])).slice(0, 3);
    if (!c.length) return { text: `${m[1]}: 못 찾음. 미안. 지역이랑 이름 같이 보내주기.\n\n사용법은 "도움말"` };
    if (c.length === 1) return out(u, trip.id, [saved(u, trip.id, c[0])]); // 직접 '찾기'로 하나 나오면 바로 저장
    const lines = [];
    return out(u, trip.id, lines, ask(u, [{ name: m[1], candidates: c }], lines, trip.id));
  };
}
