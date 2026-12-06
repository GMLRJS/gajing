import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { makeBot } from '../src/bot.js';
import { makeApp } from '../src/app.js';
import { makePlace, resolve } from '../src/places.js';
import { allowedMedia, frames } from '../src/extract.js';
const A = makePlace({ name: '가나커피 전포점', road: '부산광역시 부산진구 전포대로 1', category: '카페', lat: 35, lng: 129 });
const B = makePlace({ name: '가나커피 성수점', road: '서울 성동구 성수이로 2', lot: '서울 성동구 성수동2가 1', category: '카페', lat: 37, lng: 127 });
const share = [{ type: 'video', originalType: 'ig_reel', url: 'https://x.fbcdn.net/v' }];
const setup = (o = {}) => { const db = openDb(':memory:'); return { db, bot: makeBot(db, { publicUrl: 'https://p', extract: async () => [{ name: '가나커피', region: '부산' }], resolve: async () => ({ hit: A }), search: async () => [A, B], snap: async () => 'a'.repeat(24), dropThumbs: async () => {}, ...o }) }; };
const mine = (db, u) => db.get('SELECT m.token FROM members m JOIN trips t ON t.id=m.trip AND t.personal=1 WHERE m.user=?', u).token;
const view = (db, u) => db.view(mine(db, u));

test('주소 정리와 카테고리', () => { assert.deepEqual([A.sido, A.area, A.category], ['부산', '부산진구', '카페']); });
test('지역이 맞으면 확정, 모르면 물어봄', async () => {
  assert.equal((await resolve({ name: '가나커피', region: '성수동' }, async () => [A, B])).hit.name, B.name);
  assert.equal((await resolve({ name: '가나커피', region: '부산' }, async () => [A, B])).hit.name, A.name);
  assert.equal((await resolve({ name: '가나커피', region: '' }, async () => [A, B])).candidates.length, 2);
  assert.equal((await resolve({ name: '가나커피', region: '제주' }, async () => [A, B])).hit, undefined);
  assert.equal((await resolve({ name: '다라마', region: '' }, async () => [A])).candidates.length, 0);
});
test('지역 공유방: 각자 저장한 그 지역만 모이고, 겹치면 둘 다, 색은 다름', async () => {
  const { db, bot } = setup();
  await bot({ userId: 'a', name: '민지', attachments: share });
  await bot({ userId: 'b', name: '현우', attachments: share });
  db.save(db.personalTrip('b').id, 'b', B); // 현우의 서울 장소는 부산방에 안 보여야 함
  const room = db.newTrip(mine(db, 'a'), ['부산']);
  const code = db.get('SELECT code FROM trips WHERE personal=0').code;
  assert.equal(db.joinCode(mine(db, 'b'), code).length, 24);
  const v = db.view(room);
  assert.equal(v.trip.name, '부산'); assert.deepEqual(v.trip.region, ['부산']);
  assert.notEqual(v.members[0].color, v.members[1].color);
  assert.equal(v.places.length, 1); assert.deepEqual(v.places[0].by, [0, 1]);
  assert.deepEqual(v.places[0].thumbs, ['a'.repeat(24)]);
  assert.ok(!JSON.stringify(v).includes('"user"'));
  // 친구가 본 화면에는 내 링크가 없음
  const vb = db.view(db.get("SELECT m.token FROM members m JOIN trips t ON t.id=m.trip WHERE t.personal=0 AND m.user='b'").token);
  assert.ok(!JSON.stringify(vb).includes(room)); assert.equal(vb.trips.length, 2);
  // 방에서 빼면 내 맛집에서도 빠짐
  assert.ok(db.removeSave(room, v.places[0].id)); assert.deepEqual(db.view(room).places[0].by, [1]);
  assert.equal(view(db, 'a').places.length, 0);
});
test('후보 선택, 못 찾음, 삭제', async () => {
  const { db, bot } = setup({ resolve: async () => ({ candidates: [A, B] }) });
  assert.equal((await bot({ userId: 'a', attachments: share })).quick.length, 3);
  await bot({ userId: 'a', payload: 'pick:1' }); assert.equal(view(db, 'a').places[0].name, B.name);
  assert.equal(await setup({ extract: async () => [] }).bot({ userId: 'x', attachments: [{ ...share[0], payload: { title: '분위기 좋은 곳' } }] }), null); // 이름 못 찾으면 아무 답 안 함
  await bot({ userId: 'a', text: '전체삭제' }); await bot({ userId: 'a', payload: 'wipe' });
  for (const t of ['users', 'saves', 'trips', 'places']) assert.equal(db.get(`SELECT count(*) n FROM ${t}`).n, 0);
});
test('여러 곳이면 모두 저장, 답장 1000바이트 이하', async () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ name: '아주 긴 이름의 가게입니다 그래요 ' + i, region: '부산' }));
  const { db, bot } = setup({ extract: async () => many, resolve: async f => ({ hit: makePlace({ name: f.name, road: '부산광역시 중구 길 ' + f.name.at(-1), category: '한식', lat: 35, lng: 129 }) }) });
  const r = await bot({ userId: 'a', attachments: share });
  assert.equal(view(db, 'a').places.length, 10); assert.ok(r.text.length <= 640); assert.match(r.link, /^https:\/\/p\/t\/[\w-]{24}$/); assert.ok(!r.text.includes('https://')); // 지도는 버튼으로
});
test('웹훅: 서명, 다른 계정 무시, 중복 방지, 전송 실패 시 재분석 안 함', async () => {
  const { db, bot } = setup(); let calls = 0, sends = 0;
  const env = { ZERNIO_WEBHOOK_SECRET: 's', ZERNIO_ACCOUNT_ID: 'acc', RETRY_MS: 0, TESTERS: 'minji, hyunwoo' };
  const app = makeApp(db, m => { calls++; return bot(m); }, env, async () => { if (++sends === 1) throw new Error('일부러 실패'); });
  await new Promise(r => app.server.listen(0, r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const ev = { id: 'e1', event: 'message.received', message: { platform: 'instagram', direction: 'incoming', text: '', attachments: share, sender: { id: 'a', name: '민지', username: 'Minji' } }, conversation: { id: 'c' }, account: { id: 'acc' } };
  const post = (o, secret = 's') => { const body = JSON.stringify(o); return fetch(base + '/webhooks/zernio', { method: 'POST', body, headers: { 'X-Zernio-Signature': createHmac('sha256', secret).update(body).digest('hex') } }); };
  assert.equal((await post(ev, 'bad')).status, 400);
  await post({ ...ev, id: 'e2', account: { id: 'dd_log' } });
  await post({ ...ev, id: 'e3', message: { ...ev.message, sender: { id: 'z', username: 'stranger' } } });
  assert.equal(db.get('SELECT count(*) n FROM events').n, 0);
  await post(ev); await post(ev); await new Promise(r => setTimeout(r, 100));
  assert.deepEqual([calls, sends], [1, 2]);
  assert.equal(db.get("SELECT payload FROM events WHERE id='e1'").payload, null);
  const tok = db.get("SELECT token FROM members WHERE user='a'").token;
  assert.equal((await fetch(`${base}/api/${tok}`)).status, 200);
  assert.equal((await fetch(`${base}/api/${'x'.repeat(24)}`)).status, 404);
  app.server.close();
});
test('미디어 주소 제한', () => {
  assert.ok(allowedMedia('https://lookaside.fbsbx.com/a')); for (const u of ['http://a.fbcdn.net', 'https://fbcdn.net.evil.com', 'https://127.0.0.1', 'file:///etc/passwd']) assert.ok(!allowedMedia(u));
});
test('영상과 사진에서 장면 추출', async () => {
  for (const [n, a] of [['v.mp4', ['-t', '5', '-pix_fmt', 'yuv420p']], ['i.jpg', ['-frames:v', '1']]]) {
    const f = `${process.env.TMPDIR || '/tmp'}/trippin-test-${n}`;
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x568:rate=10', ...a, f]);
    const r = await frames(readFileSync(f)); rmSync(f); assert.equal(r.length, n === 'v.mp4' ? 10 : 1);
  }
});
test('개인 사진·대화는 분석하지 않고 안내는 한 번, 하루 한도', async () => {
  let n = 0;
  const { bot } = setup({ dailyLimit: 2, extract: async () => { n++; return []; } });
  const say = o => bot({ userId: 'a', ...o });
  assert.match((await say({ text: 'ㅎㅇ' })).text, /자동 응답/);
  assert.equal(await say({ text: '오늘 뭐해' }), null);
  for (const a of [{ type: 'image' }, { type: 'video' }, { type: 'audio' }, { type: 'share', originalType: 'story_mention' }, { type: 'share', originalType: 'ig_story' }]) assert.equal(await say({ attachments: [{ ...a, url: 'https://x.fbcdn.net/p' }] }), null);
  assert.equal(n, 0);
  await say({ attachments: share }); await say({ attachments: share });
  assert.match((await say({ attachments: share })).text, /다 씀/); assert.equal(n, 2);
});
test('웹: 방 만들기, 초대 확인, 참여, 잘못된 입력', async () => {
  const { db } = setup(); db.user('a', '민지'); db.user('b', '현우');
  const { server } = makeApp(db, async () => null, {});
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`, post = (u, b) => fetch(base + u, { method: 'POST', body: JSON.stringify(b) });
  try {
    assert.equal((await post(`/api/${mine(db, 'a')}/trips`, { regions: ['화성'] })).status, 400);
    assert.equal((await post(`/api/${mine(db, 'a')}/trips`, { regions: ['서울', '부산', '대구', '제주'] })).status, 400);
    assert.equal((await post(`/api/${'x'.repeat(24)}/trips`, { regions: ['부산'] })).status, 404);
    const { token } = await (await post(`/api/${mine(db, 'a')}/trips`, { regions: ['부산', '경남'] })).json();
    const code = db.view(token).trip.code;
    assert.deepEqual(await (await fetch(`${base}/api/invite/${code}`)).json(), { name: '부산·경남', memo: null, n: 1, host: '민지' });
    assert.equal((await fetch(`${base}/j/${code}`)).status, 200);
    assert.equal((await post(`/api/${mine(db, 'b')}/join`, { code: 'ZZZZZZZZ' })).status, 404);
    const j = await (await post(`/api/${mine(db, 'b')}/join`, { code: code.toLowerCase() })).json();
    assert.equal(db.view(j.token).members.length, 2);
    assert.equal((await fetch(`${base}/img/..%2F..%2Ftrip.db`)).status, 404);
    assert.equal((await post(`/api/${mine(db, 'a')}/trips`, { regions: ['부산'], pad: 'x'.repeat(5000) })).status, 500);
  } finally { server.close(); }
});
test('공개 뒤에는 팔로워만, 안 한 사람은 저장 없이 하루 한 번 안내', async () => {
  const { allowed } = await import('../src/app.js');
  const ev = (username, isFollower) => ({ message: { sender: { username, instagramProfile: { isFollower } } } });
  assert.equal(allowed(ev('nuie0n', false), { TESTERS: 'nuie0n' }), 'ok');
  assert.equal(allowed(ev('x', true), { TESTERS: 'nuie0n' }), false);
  assert.equal(allowed(ev('x', true), { OPEN_TO_ALL: '1' }), 'ok');
  assert.equal(allowed(ev('x', false), { OPEN_TO_ALL: '1' }), 'gate');
  assert.equal(allowed(ev('x', null), { OPEN_TO_ALL: '1' }), 'gate');
  const { db, bot } = setup();
  assert.match((await bot({ userId: 'g', attachments: share, gated: true })).text, /팔로우한 사람만/);
  assert.equal(await bot({ userId: 'g', attachments: share, gated: true }), null);
  assert.equal(db.get('SELECT count(*) n FROM users').n, 0);
});
test('공유방에서만 빼기: 그 방에서만 안 보이고 내 맛집·다른 방엔 남음, 되돌리기', async () => {
  const { db, bot } = setup();
  await bot({ userId: 'a', name: '민지', attachments: share });
  const r1 = db.newTrip(mine(db, 'a'), ['부산']), r2 = db.newTrip(mine(db, 'a'), ['부산']);
  const id = db.view(r1).places[0].id;
  assert.ok(db.hide(r1, id, true));
  assert.equal(db.view(r1).places.length, 0); assert.equal(db.view(r1).hidden.length, 1);
  assert.equal(db.view(r2).places.length, 1); assert.equal(view(db, 'a').places.length, 1);
  assert.ok(!db.hide(mine(db, 'a'), id, true)); // 내 맛집에선 숨기기 없음
  assert.ok(db.hide(r1, id, false)); assert.equal(db.view(r1).places.length, 1);
});
test('이름이 조금 달라 후보가 하나뿐이면 묻지 않고 목록에만 남김', async () => {
  const H = makePlace({ name: '황제닭발꼼장어', road: '대전광역시 서구 탄방로7번길 33', category: '음식점 > 한식', lat: 36.3, lng: 127.4 });
  const K = makePlace({ name: '황제보쌈', road: '대전광역시 유성구 계룡로 1', category: '음식점 > 한식', lat: 36.3, lng: 127.3 });
  const r = await resolve({ name: '황제닭발숯불꼼장어', region: '대전' }, async () => [H, K]);
  assert.equal(r.hit, undefined); assert.deepEqual(r.candidates.map(x => x.name), ['황제닭발꼼장어']);
  const { db, bot } = setup({ resolve: async () => ({ candidates: [H] }) });
  const a = await bot({ userId: 'a', attachments: share });
  assert.equal(a, null); assert.equal(view(db, 'a').places.length, 0);
  assert.equal(db.get('SELECT reason FROM misses').reason, '후보 1개라 안 물음');
  assert.equal(db.get('SELECT pending FROM users WHERE id=?', 'a').pending, null);
});
test('운영자 본인은 하루 한도 없음', async () => {
  const { bot } = setup({ dailyLimit: 1 });
  await bot({ userId: 't', attachments: share, owner: true }); await bot({ userId: 't', attachments: share, owner: true });
  assert.doesNotMatch((await bot({ userId: 't', attachments: share, owner: true })).text, /다 씀/);
  await bot({ userId: 'n', attachments: share });
  assert.match((await bot({ userId: 'n', attachments: share })).text, /다 씀/);
});
test('운영자 판별', async () => {
  const { isOwner } = await import('../src/app.js');
  const ev = username => ({ message: { sender: { username } } });
  assert.ok(isOwner(ev('NUIE0N'), { OWNER: 'nuie0n' })); assert.ok(!isOwner(ev('chlwlsdud1'), { OWNER: 'nuie0n' })); assert.ok(!isOwner(ev('x'), {}));
});
test('칭찬엔 고마움, 다른 잡담은 무시', async () => {
  const { bot } = setup();
  await bot({ userId: 'a', text: 'ㅎㅇ' });
  assert.equal((await bot({ userId: 'a', text: '너잘한다' })).text, '고마움.');
  assert.equal((await bot({ userId: 'a', text: '고마워 가징' })).text, '고마움.');
  assert.equal(await bot({ userId: 'a', text: '올' }), null);
});
test('건너뛰기: 남은 질문 없으면 답장 안 함, 있으면 다음 질문만', async () => {
  const { bot } = setup({ extract: async () => [{ name: '가', region: '' }, { name: '나', region: '' }], resolve: async () => ({ candidates: [A, B] }) });
  await bot({ userId: 'a', attachments: share });
  const r = await bot({ userId: 'a', payload: 'skip' });
  assert.doesNotMatch(r.text, /건너뜀/); assert.match(r.text, /나: 여러 개 나옴/);
  assert.equal(await bot({ userId: 'a', payload: 'skip' }), null);
});
test('초대 문구용 인스타 아이디 저장 (이름 바뀌어도 유지)', async () => {
  const { db, bot } = setup();
  await bot({ userId: 'a', name: '희건', handle: 'nuie0n', text: '도움말' });
  await bot({ userId: 'a', name: '희건2', text: '도움말' });
  const room = db.newTrip(mine(db, 'a'), ['대전']);
  assert.equal(db.view(room).myHandle, 'nuie0n');
  assert.equal(db.invite(db.view(room).trip.code).host, 'nuie0n');
});
test('아이디로 표시, 같은 지역 방 친구가 저장한 곳이면 DM에 알려줌', async () => {
  const { db, bot } = setup();
  await bot({ userId: 'a', name: '민지', handle: 'minji', text: '도움말' }); await bot({ userId: 'b', name: '현우', handle: 'hw', text: '도움말' });
  const room = db.newTrip(mine(db, 'a'), ['부산']); db.joinCode(mine(db, 'b'), db.view(room).trip.code);
  await bot({ userId: 'a', handle: 'minji', attachments: share });
  assert.match((await bot({ userId: 'b', handle: 'hw', attachments: share })).text, /@minji도 저장함/);
  assert.deepEqual(db.view(room).members.map(m => m.name), ['@minji', '@hw']);
});
test('프로필 사진: 받아서 저장, 하루 한 번만, 없으면 그대로', async () => {
  let n = 0;
  const { db, bot } = setup({ snap: async (u, w) => { if (w === 128) n++; return 'f'.repeat(24); } });
  await bot({ userId: 'a', handle: 'zz', avatar: 'https://x.cdninstagram.com/p.jpg', text: '도움말' });
  await new Promise(r => setTimeout(r, 10));
  await bot({ userId: 'a', handle: 'zz', avatar: 'https://x.cdninstagram.com/p.jpg', text: '도움말' });
  await new Promise(r => setTimeout(r, 10));
  assert.equal(n, 1);
  assert.equal(view(db, 'a').members[0].avatar, 'f'.repeat(24));
  await bot({ userId: 'b', text: '도움말' }); assert.equal(view(db, 'b').members[0].avatar, null);
});
test('어디가징 확정: 그 방에서만, 누가 했는지, 취소', async () => {
  const { db, bot } = setup();
  await bot({ userId: 'a', name: '민지', handle: 'minji', attachments: share });
  const r1 = db.newTrip(mine(db, 'a'), ['부산']), r2 = db.newTrip(mine(db, 'a'), ['부산']);
  const id = db.view(r1).places[0].id;
  assert.ok(db.pick(r1, id, true));
  assert.equal(db.view(r1).places[0].picked, 0);
  assert.equal(db.view(r2).places[0].picked, undefined);
  assert.equal(view(db, 'a').places[0].picked, undefined);
  assert.ok(!db.pick(mine(db, 'a'), id, true)); // 내가 저장한 장소엔 확정 없음
  assert.ok(db.pick(r1, id, false)); assert.equal(db.view(r1).places[0].picked, undefined);
});
test('여행 날짜·숙소: 방에서만, 검색해서 고른 것만, 빼기', async () => {
  const { db } = setup(); db.user('a', '민지');
  const room = db.newTrip(mine(db, 'a'), ['부산']);
  assert.ok(db.setDates(room, '2026-12-20', '2026-12-22'));
  assert.deepEqual([db.view(room).trip.start, db.view(room).trip.end], ['2026-12-20', '2026-12-22']);
  assert.ok(!db.setDates(room, '2026-12-22', '2026-12-20'));
  assert.ok(!db.setDates(room, '2026-12-01', '2027-02-01'));
  assert.ok(!db.setDates(mine(db, 'a'), '2026-12-20', '2026-12-22'));
  assert.ok(db.setDates(room, null, null)); assert.equal(db.view(room).trip.start, null);
  const H = makePlace({ name: '해운대 호텔', road: '부산광역시 해운대구 해운대로 1', category: '숙박 > 호텔', lat: 35.16, lng: 129.16 });
  const asked = [];
  const { server } = makeApp(db, async () => null, {}, undefined, async q => { asked.push(q); return [H]; });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`, post = (u, b) => fetch(base + u, { method: 'POST', body: JSON.stringify(b) });
  try {
    const r = await (await fetch(`${base}/api/${room}/stays/search?q=호텔`)).json();
    assert.equal(asked[0], '부산 호텔'); assert.equal(r[0].name, '해운대 호텔');
    assert.equal((await post(`/api/${room}/stays`, { q: '호텔', key: 'nope' })).status, 404);
    assert.equal((await post(`/api/${room}/stays`, { q: '호텔', key: r[0].key })).status, 200);
    const st = db.view(room).stays; assert.equal(st.length, 1); assert.equal(st[0].by, 0);
    assert.equal((await post(`/api/${mine(db, 'a')}/stays`, { q: '호텔', key: r[0].key })).status, 404);
    assert.equal((await post(`/api/${room}/dates`, { start: '2026-12-20', end: '2026-12-21' })).status, 200);
    assert.equal((await fetch(`${base}/api/${room}/stays/${st[0].id}`, { method: 'DELETE' })).status, 200);
    assert.equal(db.view(room).stays.length, 0);
  } finally { server.close(); }
});
test('출처: 릴스는 원본 링크 저장, 이상한 주소는 안 받음', async () => {
  const { db, bot } = setup();
  await bot({ userId: 'a', attachments: [{ type: 'video', originalType: 'ig_reel', url: 'https://www.instagram.com/reel/Dfw822igZef/' }] });
  assert.deepEqual(view(db, 'a').places[0].srcs, ['https://www.instagram.com/reel/Dfw822igZef/']);
  const { db: d2, bot: b2 } = setup();
  await b2({ userId: 'a', attachments: [{ type: 'video', originalType: 'ig_reel', url: 'https://evil.example/reel/x/' }] });
  assert.deepEqual(view(d2, 'a').places[0].srcs, []);
});
test('방 나가기·폭파: 내 장소는 남고, 폭파는 만든 사람만', async () => {
  const { db, bot } = setup();
  await bot({ userId: 'a', name: '민지', attachments: share }); await bot({ userId: 'b', name: '현우', attachments: share });
  const room = db.newTrip(mine(db, 'a'), ['부산']), code = db.view(room).trip.code, rb = db.joinCode(mine(db, 'b'), code);
  db.pick(room, db.view(room).places[0].id, true);
  db.addStay(room, makePlace({ name: '호텔', road: '부산광역시 중구 1', category: '숙박', lat: 35.1, lng: 129 }));
  assert.equal(db.view(room).host, true); assert.equal(db.view(rb).host, false);
  assert.equal(db.destroy(rb), null);
  assert.equal(db.leave(rb), mine(db, 'b')); assert.equal(db.view(room).members.length, 1);
  assert.equal(view(db, 'b').places.length, 1);
  const rb2 = db.joinCode(mine(db, 'b'), code);
  assert.equal(db.destroy(room), mine(db, 'a'));
  assert.equal(db.view(room), null); assert.equal(db.view(rb2), null);
  assert.equal(view(db, 'a').places.length, 1); assert.equal(db.get('SELECT count(*) n FROM stays').n, 0);
  const solo = db.newTrip(mine(db, 'a'), ['서울']); db.leave(solo);
  assert.equal(db.get("SELECT count(*) n FROM trips WHERE personal=0").n, 0);
  db.addStay(db.newTrip(mine(db, 'a'), ['부산']), makePlace({ name: '호텔2', road: '부산광역시 중구 2', category: '숙박', lat: 35.1, lng: 129 }));
  db.deleteUser('b'); // 숙소로 쓰는 장소가 있어도 전체삭제가 안 막힘
});
test('방 메모: 만들 때·나중에, 20자, 메모 없으면 친구 아이디로 구분', async () => {
  const { db } = setup(); db.user('a', '민지', 'minji'); db.user('b', '현우', 'hyunu'); db.user('c', '지니', 'zzni');
  const r1 = db.newTrip(mine(db, 'a'), ['대전'], '  지니랑 12월 여행  '), r2 = db.newTrip(mine(db, 'a'), ['대전']);
  assert.equal(db.view(r1).trip.memo, '지니랑 12월 여행');
  db.joinCode(mine(db, 'b'), db.view(r2).trip.code); db.joinCode(mine(db, 'c'), db.view(r2).trip.code);
  const t2 = db.view(mine(db, 'a')).trips.find(t => t.token === r2);
  assert.equal(t2.memo, null); assert.equal(t2.friends, '@hyunu @zzni');
  assert.ok(db.setMemo(r2, 'x'.repeat(30))); assert.equal(db.view(r2).trip.memo, 'x'.repeat(20));
  assert.ok(db.setMemo(r2, '   ')); assert.equal(db.view(r2).trip.memo, null);
  assert.ok(!db.setMemo(mine(db, 'a'), '내꺼'));
  assert.equal(db.invite(db.view(r1).trip.code).memo, '지니랑 12월 여행');
});
test('초대 링크를 DM에 그대로 붙여넣어도 참여', async () => {
  const { db, bot } = setup(); db.user('a', '민지');
  const room = db.newTrip(mine(db, 'a'), ['부산']), code = db.view(room).trip.code;
  const r = await bot({ userId: 'b', name: '현우', text: `가징 · @minji의 부산 어디가징\nhttps://p/j/${code}` });
  assert.match(r.text, /부산 어디가징 들어옴/); assert.equal(db.view(room).members.length, 2);
});
test('해외 장소는 찾지 않고 준비 중 안내', async () => {
  let looked = 0;
  const { db, bot } = setup({ extract: async () => [{ name: '이치란 라멘', region: '도쿄 시부야' }], resolve: async () => { looked++; return { hit: A }; } });
  assert.match((await bot({ userId: 'a', attachments: share })).text, /해외 장소는 아직 준비 중/);
  assert.equal(looked, 0); assert.equal(view(db, 'a').places.length, 0);
  const t = setup({ extract: async () => [{ name: '가나커피', region: '부산' }, { name: '스시 사쿠라', region: 'オーサカ' }] });
  const r = await t.bot({ userId: 'b', attachments: share });
  assert.match(r.text, /스시 사쿠라: 해외는 아직 준비 중/); assert.equal(view(t.db, 'b').places.length, 1);
});
test('초대 링크(ref)로 DM 열면 바로 참여, 팔로우 안 했으면 팔로우 버튼', async () => {
  const { db, bot } = setup(); db.user('a', '민지');
  const room = db.newTrip(mine(db, 'a'), ['부산']), code = db.view(room).trip.code;
  const g = await bot({ userId: 'b', gated: true, ref: 'join_' + code });
  assert.match(g.text, /부산 어디가징에 초대받음/); assert.equal(g.buttons[0].url, 'https://instagram.com/ai.nangbi');
  assert.deepEqual(g.buttons[1], { type: 'postback', title: '팔로우했음, 들어가기', payload: 'join_' + code });
  assert.ok(await bot({ userId: 'b', gated: true, payload: 'join_' + code })); // 아직 안 했으면 다시 안내 (하루 한 번 제한 없이)
  const b2 = await bot({ userId: 'b', name: '현우', payload: 'join_' + code }); // 팔로우하고 [들어가기]
  assert.match(b2.text, /들어옴/); assert.match(b2.text, /공유하면 지도에 저장됨/); db.leave(db.get("SELECT token FROM members WHERE user='b' AND trip=(SELECT id FROM trips WHERE code=?)", code).token);
  const r = await bot({ userId: 'b', name: '현우', ref: 'join_' + code, payload: 'ib_join' });
  assert.match(r.text, /부산 어디가징 들어옴/); assert.equal(db.view(room).members.length, 2);
  assert.match((await bot({ userId: 'c', payload: 'ib_join' })).text, /초대 링크/);
});
test('웹훅: referral.received(글 없이 링크로 대화 열기)도 처리', async () => {
  const { db, bot } = setup(); db.user('a', '민지'); db.user('b', '현우');
  const room = db.newTrip(mine(db, 'a'), ['부산']), code = db.view(room).trip.code;
  const env = { ZERNIO_ACCOUNT_ID: 'acc', ZERNIO_WEBHOOK_SECRET: 's', OPEN_TO_ALL: '1', RETRY_MS: 1 }; const sent = [];
  const { server, work } = makeApp(db, bot, env, async (e, reply) => { sent.push(reply); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const body = JSON.stringify({ id: 'r1', event: 'referral.received', referral: { ref: 'join_' + code, source: 'SHORTLINK', type: 'OPEN_THREAD' }, sender: { id: 'b', username: 'hyun' }, conversation: { id: 'cv' }, account: { accountId: 'acc', platform: 'instagram' } });
  const sig = createHmac('sha256', 's').update(body).digest('hex');
  try {
    assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/webhooks/zernio`, { method: 'POST', body, headers: { 'x-zernio-signature': sig } })).status, 200);
    for (let i = 0; i < 50 && !sent.length; i++) await new Promise(r => setTimeout(r, 20));
    assert.match(sent[0].text, /부산 어디가징 들어옴/); assert.equal(db.view(room).members.length, 2);
  } finally { server.close(); }
});
test('팔로우 직후 반영이 늦어도 [팔로우했음, 들어가기]면 들어가고 1시간 통과', async () => {
  const { db, bot } = setup(); db.user('a', '민지');
  const room = db.newTrip(mine(db, 'a'), ['부산']), code = db.view(room).trip.code;
  const env = { ZERNIO_ACCOUNT_ID: 'acc', ZERNIO_WEBHOOK_SECRET: 's', OPEN_TO_ALL: '1', RETRY_MS: 1 }; const sent = [];
  const { server } = makeApp(db, bot, env, async (e, reply) => { sent.push(reply); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const hook = async (id, extra) => { const body = JSON.stringify({ id, event: 'message.received', message: { platform: 'instagram', direction: 'incoming', sender: { id: 'f', username: 'friend', instagramProfile: { isFollower: false } }, text: '', attachments: [] }, conversation: { id: 'cv' }, account: { accountId: 'acc' }, ...extra });
    await fetch(`http://127.0.0.1:${server.address().port}/webhooks/zernio`, { method: 'POST', body, headers: { 'x-zernio-signature': createHmac('sha256', 's').update(body).digest('hex') } });
    const n = sent.length; for (let i = 0; i < 50 && sent.length === n; i++) await new Promise(r => setTimeout(r, 20)); return sent.at(-1); };
  try {
    assert.match((await hook('m1', { metadata: { postbackPayload: 'join_' + code } })).text, /부산 어디가징 들어옴/);
    assert.equal(db.view(room).members.length, 2);
    assert.match((await hook('m2', { message: { platform: 'instagram', direction: 'incoming', sender: { id: 'f', username: 'friend', instagramProfile: { isFollower: false } }, text: '도움말', attachments: [] } })).text, /가징/);
    db.run("UPDATE users SET claimed=unixepoch()-7200 WHERE id='f'");
    const before = sent.length; await hook('m3', { message: { platform: 'instagram', direction: 'incoming', sender: { id: 'f', username: 'friend', instagramProfile: { isFollower: false } }, text: '안녕', attachments: [] } });
    assert.ok(sent.length === before || /팔로우한 사람만/.test(sent.at(-1).text));
  } finally { server.close(); }
});
test('캡션 주소: 근처 같은 가게면 그것, 지도에 없으면 주소 위치에 저장, 다른 지점은 안 잡음', async () => {
  const at = { lat: 36.36, lng: 127.45, road: '대전 대덕구 비래동로 7', lot: '대전 대덕구 비래동 126-6' };
  const other = makePlace({ name: '김밥천국 용전점', road: '대전광역시 동구 계족로 455', category: '음식점', lat: 36.361, lng: 127.451 });
  const r1 = await resolve({ name: '김밥천국 비래점', region: '대전', address: '대전 대덕구 비래동 126-6', kind: '맛집' }, async () => [], async () => at, async () => [other]);
  assert.equal(r1.hit.name, '김밥천국 비래점'); assert.equal(r1.hit.lat, 36.36); assert.equal(r1.hit.category, '맛집'); assert.match(r1.hit.url, /^https:\/\/map\.kakao\.com\/link\/map\//);
  const same = makePlace({ name: '비래분식', road: '대전광역시 대덕구 비래동로 9', category: '음식점 > 분식', lat: 36.3601, lng: 127.4501, url: 'https://place.map.kakao.com/1' });
  const r2 = await resolve({ name: '비래분식', region: '대전', address: '비래동 1', kind: '맛집' }, async () => [], async () => at, async () => [same]);
  assert.equal(r2.hit.url, 'https://place.map.kakao.com/1');
});
test('쓰레드처럼 내용 없는 카드는 못 읽는다고 안내', async () => {
  const { bot } = setup();
  assert.match((await bot({ userId: 'a', attachments: [{ type: 'template', payload: { generic: { elements: [] } } }] })).text, /쓰레드 글은 아직 안 됨/);
});
test('캡션 없고 사진에도 정보 없으면 조용히 넘어감', async () => {
  const { bot } = setup({ extract: async () => [] });
  const r = await bot({ userId: 'a', attachments: [{ type: 'share', url: 'https://lookaside.fbsbx.com/x', payload: { url: 'https://lookaside.fbsbx.com/x' } }] });
  assert.equal(r, null); // 캡션도 사진 정보도 없으면 조용히
});
test('지역 없는 글: 내 지역에서 딱 맞으면 바로 저장, 후보가 하나뿐이면 안 묻고, 동네만 보내면 그 이름으로 다시 찾음', async () => {
  let n = 0, asked = null;
  const { db, bot } = setup({ extract: async () => [{ name: '가나커피', region: '' }],
    resolve: async f => { asked = f; return n++ === 0 ? { hit: A } : f.region === '부산' ? { hit: A } : { candidates: [A, B] }; } });
  await bot({ userId: 'a', attachments: share }); // 부산에 하나 저장
  const r = await bot({ userId: 'a', attachments: [{ ...share[0], url: 'https://x.fbcdn.net/w' }] });
  assert.match(r.text, /이미 있음/); assert.ok(!r.quick); // 내 지역(부산)에서 딱 맞는 곳이 나오면 묻지 않음
  db.run('UPDATE users SET pending=? WHERE id=?', JSON.stringify({ queue: [{ name: '가나커피', candidates: [B] }], trip: db.personalTrip('a').id }), 'a');
  await bot({ userId: 'a', text: '부산' });
  assert.deepEqual(asked, { name: '가나커피', region: '부산' });
});
test('지도에 없는 가게는 묻지 않음: 다 못 찾으면 무응답, 일부만 찾으면 찾은 것만', async () => {
  assert.equal(await setup({ resolve: async () => ({ candidates: [] }) }).bot({ userId: 'a', attachments: share }), null);
  const two = [{ name: '가나커피', region: '부산' }, { name: '없는집', region: '부산' }];
  const r = await setup({ extract: async () => two, resolve: async f => f.name === '없는집' ? { candidates: [] } : { hit: A } }).bot({ userId: 'a', attachments: share });
  assert.match(r.text, /저장함/); assert.doesNotMatch(r.text, /없는집|지도에 없음/); assert.ok(!r.quick);
});
test('못 찾은 공유는 보낸 사람 없이 목록에 남음', async () => {
  const a = setup({ extract: async () => [] });
  await a.bot({ userId: 'x', attachments: [{ ...share[0], payload: { title: '분위기 좋은 곳' } }] });
  const b = setup({ resolve: async () => ({ candidates: [] }) });
  await b.bot({ userId: 'y', attachments: [{ ...share[0], payload: { title: '가나커피 부산' } }] });
  const [m1] = a.db.all('SELECT * FROM misses'), [m2] = b.db.all('SELECT * FROM misses');
  assert.deepEqual([m1.reason, m1.caption, m1.url], ['이름 못 뽑음', '분위기 좋은 곳', share[0].url]);
  assert.deepEqual([m2.reason, m2.name, m2.caption], ['검색에 없음', '가나커피 / 부산', '가나커피 부산']);
  assert.ok(!JSON.stringify([m1, m2]).match(/"x"|"y"/));
});
test('같은 이름이 여러 곳이면 그때만 물어봄', async () => {
  const { bot } = setup({ resolve: async () => ({ candidates: [A, B] }) });
  const r = await bot({ userId: 'a', attachments: share });
  assert.match(r.text, /여러 개 나옴/); assert.deepEqual(r.quick.map(q => q.title), ['1', '2', '넘어가기']);
});
test('상호 없이 주소만: 그 주소에 가게 하나면 저장, 여러 곳이면 물어봄, 옆 건물은 제외', async () => {
  const at = { lat: 35, lng: 129, road: '부산광역시 부산진구 전포대로 1', lot: '' };
  const C = makePlace({ name: '다라마식당', road: '부산 부산진구 전포대로 1', category: '음식점', lat: 35, lng: 129 });
  const D = makePlace({ name: '옆집', road: '부산 부산진구 전포대로 3', category: '음식점', lat: 35, lng: 129 });
  const geo = async () => at;
  assert.equal((await resolve({ name: '', address: '부산 전포대로 1' }, null, geo, null, async () => [C, D])).hit.name, '다라마식당');
  assert.deepEqual((await resolve({ name: '', address: '부산 전포대로 1' }, null, geo, null, async () => [A, C, D])).candidates.map(x => x.name), [A.name, C.name]);
  assert.deepEqual((await resolve({ name: '', address: '부산 전포대로 1' }, null, geo, null, async () => [D])).candidates, []);
});
test('상호와 주소 둘 다 있는데 지도에 없는 가게: 그 주소 위치에 캡션 이름으로 저장', async () => {
  const geo = async () => ({ lat: 36.3, lng: 127.4, road: '대전 대덕구 비래동로 1', lot: '대전 대덕구 비래동 126-6' });
  const r = await resolve({ name: '새로연집', address: '대전 대덕구 비래동 126-6', kind: '술집' }, null, geo, async () => []);
  assert.deepEqual([r.hit.name, r.hit.sido, r.hit.category], ['새로연집', '대전', '술집']);
});
test('여러 곳이어도 종류·내 지역으로 하나로 좁혀지면 묻지 않고 저장', async () => {
  const C = makePlace({ name: '가나포차', road: '부산광역시 부산진구 서면로 1', category: '술집', lat: 35, lng: 129 });
  const k = setup({ extract: async () => [{ name: '가나', region: '', kind: '술집' }], resolve: async () => ({ candidates: [A, C] }) });
  assert.match((await k.bot({ userId: 'a', attachments: share })).text, /가나포차/);
  const h = setup({ extract: async () => [{ name: '가나커피', region: '', kind: '카페' }], resolve: async f => f.region ? { candidates: [A, B] } : { candidates: [A, B] } });
  await h.bot({ userId: 'b', text: '도움말' }); h.db.save(h.db.personalTrip('b').id, 'b', A);
  const r = await h.bot({ userId: 'b', attachments: [{ ...share[0], url: 'https://x.fbcdn.net/z' }] });
  assert.ok(!r?.quick); // 부산에 저장한 적 있으니 부산 지점으로
});
test('주소만 있는데 그 건물에 여러 곳이면 묻지 않고 넘어감', async () => {
  const C = makePlace({ name: '다라마식당', road: '부산 부산진구 전포대로 1', category: '음식점', lat: 35, lng: 129 });
  const { db, bot } = setup({ extract: async () => [{ name: '', region: '', address: '부산 전포대로 1', kind: '맛집' }], resolve: async () => ({ candidates: [C, { ...C, name: '마바사식당', key: 'x' }] }) });
  assert.equal(await bot({ userId: 'a', attachments: share }), null);
  assert.deepEqual(db.all('SELECT reason FROM misses').map(x => x.reason), ['주소에 가게 여러 곳']);
});
test('후보 하나라도 이름 아주 비슷+지역 맞으면 똑같이 저장함, 지역 다르면 안 함', async () => {
  const S = makePlace({ name: '스타벅스 부산서면점', road: '부산광역시 부산진구 중앙대로 1', category: '카페', lat: 35, lng: 129 });
  const ok = setup({ extract: async () => [{ name: '스타벅스 서면점', region: '부산', kind: '카페' }], resolve: async () => ({ candidates: [S] }) });
  assert.match((await ok.bot({ userId: 'a', attachments: share })).text, /✅ 저장함\. .*스타벅스 부산서면점/);
  const no = setup({ extract: async () => [{ name: '스타벅스 서면점', region: '대구', kind: '카페' }], resolve: async () => ({ candidates: [S] }) });
  assert.equal(await no.bot({ userId: 'a', attachments: share }), null);
});
