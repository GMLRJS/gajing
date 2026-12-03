import http from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { search } from './places.js';
const root = path.join(import.meta.dirname, '..');
export const REGIONS = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
const THUMBS = path.join(root, 'data', 'thumbs');
async function body(req) {
  const parts = []; let n = 0;
  for await (const c of req) { if ((n += c.length) > 4096) throw new Error('too large'); parts.push(c); }
  try { return JSON.parse(Buffer.concat(parts)) || {}; } catch { return {}; }
}
const FILES = { '/logo.svg': ['public/logo.svg', 'image/svg+xml'], '/app.js': ['public/app.js', 'text/javascript'], '/map.js': ['public/map.js', 'text/javascript'], '/home.js': ['public/home.js', 'text/javascript'], '/naverboot.js': ['public/naverboot.js', 'text/javascript'], '/style.css': ['public/style.css', 'text/css'], '/leaflet.js': ['node_modules/leaflet/dist/leaflet.js', 'text/javascript'], '/leaflet.css': ['node_modules/leaflet/dist/leaflet.css', 'text/css'] };

export function verify(raw, sig, secret) {
  if (!secret || !sig) return false;
  const a = createHmac('sha256', secret).update(raw).digest(), b = Buffer.from(sig, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
export function toMessage(e) {
  return { userId: e.message.sender.id, name: e.message.sender.name || e.message.sender.username, handle: e.message.sender.username || null, avatar: e.conversation?.participantPicture || null, text: e.message.text || '',
    payload: e.metadata?.quickReplyPayload || e.metadata?.postbackPayload, ref: e.metadata?.referral?.ref || null, attachments: e.message.attachments || [], gated: !!e.gated, owner: !!e.owner };
}
// 테스터는 항상. 공개(OPEN_TO_ALL=1) 뒤에는 팔로워만 쓰고, 팔로우 안 한 사람은 안내만 받는다 ('gate')
// 그 외(테스트 중의 다른 사람) DM은 저장도 답장도 하지 않는다
// 운영자 본인 계정(OWNER)만 하루 한도 없음
export const isOwner = (e, env) => !!env.OWNER && (e.message.sender.username || '').toLowerCase() === env.OWNER.toLowerCase();
export const isTester = (e, env) => (env.TESTERS || '').toLowerCase().split(/[\s,]+/).filter(Boolean).includes((e.message.sender.username || '').toLowerCase());
export function allowed(e, env) {
  if ((env.TESTERS || '').toLowerCase().split(/[\s,]+/).filter(Boolean).includes((e.message.sender.username || '').toLowerCase())) return 'ok';
  if (env.OPEN_TO_ALL !== '1') return false;
  return e.message.sender.instagramProfile?.isFollower === true ? 'ok' : 'gate';
}
export const accept = (e, accountId) => !!accountId && e.event === 'message.received' && !e.test && e.message?.platform === 'instagram' && e.message.direction === 'incoming'
  && !!e.message.sender?.id && !e.metadata?.standby && (e.account?.accountId || e.account?.id) === accountId;

async function sendZernio(e, reply, env) {
  const go = (body, key) => fetch(`https://zernio.com/api/v1/inbox/conversations/${encodeURIComponent(e.conversation.id)}/messages`, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + env.ZERNIO_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ accountId: env.ZERNIO_ACCOUNT_ID, ...body }) });
  let r;
  if (reply.buttons) {
    // 여러 버튼 (팔로우하기 / 들어가기 등). 거절되면 글만
    r = await go({ message: reply.text, buttons: reply.buttons }, 'trippin-' + e.id);
    if (r.ok) return;
    console.error('버튼 거절 ' + r.status + ' → 글로 보냄');
    const urls = reply.buttons.filter(b => b.url).map(b => `${b.title}: ${b.url}`).join('\n');
    r = await go({ message: reply.text + (urls ? '\n\n' + urls : '') }, 'trippin-t-' + e.id);
  } else if (reply.link) {
    // 지도 링크는 버튼으로. 버튼이 거절되면 예전처럼 주소를 글로
    r = await go({ message: reply.text, buttons: [{ type: 'url', title: reply.linkTitle || '지도 열기', url: reply.link }] }, 'trippin-' + e.id);
    if (r.ok) return;
    console.error('지도 버튼 거절 ' + r.status + ' → 주소 글로 보냄');
    r = await go({ message: `${reply.text}\n\n🗺️ ${reply.link}` }, 'trippin-t-' + e.id);
  } else r = await go({ message: reply.text, ...(reply.quick && { quickReplies: reply.quick }) }, 'trippin-' + e.id);
  if (!r.ok) throw new Error('DM 전송 실패 ' + r.status);
}
export function makeApp(db, handle, env, send = sendZernio, find = q => search(q, env)) {
  // 숙소 검색: 방 지역을 붙여서 먼저, 없으면 그대로
  const stayFind = async (v, q) => {
    const wq = v.trip.region.some(x => q.includes(x)) ? q : `${v.trip.region[0]} ${q}`;
    const r = await find(wq).catch(() => []);
    return r.length || wq === q ? r : find(q).catch(() => []);
  };
  // 카카오맵 JavaScript 키가 있으면 카카오맵, 없으면 오픈스트리트맵
  // 지도 화면: 네이버 지도 키가 있으면 네이버, 없으면 카카오, 둘 다 없으면 기본 지도
  const naver = /^[A-Za-z0-9]{6,40}$/.test(env.NAVER_MAP_KEY_ID || '') ? env.NAVER_MAP_KEY_ID : '';
  const kakao = /^[0-9a-f]{32}$/.test(env.KAKAO_JS_KEY || '') ? env.KAKAO_JS_KEY : '';
  const page = html => html.replace('<!--MAPCSS-->', naver || kakao ? '' : '<link rel="stylesheet" href="/leaflet.css">')
    .replace('<!--MAPJS-->', naver ? `<script src="/naverboot.js"></script><script src="https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${naver}"></script>`
      : kakao ? `<script src="https://dapi.kakao.com/v2/maps/sdk.js?appkey=${kakao}&autoload=false"></script>` : '<script src="/leaflet.js"></script>');
  let busy = null;
  const work = () => (busy ??= drain().finally(() => { busy = null; }));
  async function drain() {
    for (let ev; (ev = db.get('SELECT * FROM events WHERE done=0 ORDER BY tries, at, rowid LIMIT 1'));) {
      const e = JSON.parse(ev.payload);
      try {
        // 답장을 먼저 저장해, 전송만 실패했을 때 AI 분석을 다시 하지 않는다
        if (!ev.reply) { ev.reply = JSON.stringify(await handle(toMessage(e))); db.run('UPDATE events SET reply=? WHERE id=?', ev.reply, ev.id); }
        const out = JSON.parse(ev.reply);
        if (out) await send(e, out, env);
        db.run('UPDATE events SET done=1,payload=NULL,reply=NULL WHERE id=?', ev.id);
      } catch (err) {
        console.error('처리 실패', ev.id, err.message);
        const last = ev.tries >= 2;
        db.run('UPDATE events SET tries=tries+1 WHERE id=?', ev.id);
        if (last) {
          db.run('UPDATE events SET done=2,payload=NULL,reply=NULL WHERE id=?', ev.id);
          if (!ev.reply) await send({ ...e, id: e.id + '-fail' }, { text: '지금 좀 고장남. 미안. 조금 이따 다시 보내주기.' }, env).catch(() => {});
        } else await new Promise(r => setTimeout(r, env.RETRY_MS ?? 2000));
      }
    }
  }
  const server = http.createServer(async (req, res) => {
    const reply = (s, type, body) => { res.writeHead(s, { 'Content-Type': type + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' https://dapi.kakao.com https://*.daumcdn.net https://*.kakaocdn.net https://oapi.map.naver.com https://*.pstatic.net https://*.naver.com; connect-src 'self' https://*.kakao.com https://*.daumcdn.net https://*.kakaocdn.net https://*.naver.com https://*.pstatic.net https://*.naver.net; img-src 'self' data: blob: https://*.pstatic.net https://*.naver.com https://*.naver.net https://tile.openstreetmap.org https://*.daumcdn.net https://*.kakao.com https://*.kakaocdn.net; style-src 'self' 'unsafe-inline'; frame-src https://www.instagram.com; frame-ancestors 'none'" }); res.end(body); };
    try {
      const url = new URL(req.url, 'http://x'), p = url.pathname;
      let m;
      if (req.method === 'POST' && p === '/webhooks/zernio') {
        const parts = []; let n = 0;
        for await (const c of req) { if ((n += c.length) > 1e6) return reply(413, 'text/plain', 'too large'); parts.push(c); }
        const raw = Buffer.concat(parts);
        if (!verify(raw, req.headers['x-zernio-signature'], env.ZERNIO_WEBHOOK_SECRET)) return reply(400, 'text/plain', 'bad signature');
        let e = JSON.parse(raw);
        // 초대 링크(ig.me/m/ai.nangbi?ref=join_코드)로 원래 있던 대화를 열면 글 없이 referral.received만 옴 → 빈 메시지처럼 처리
        if (e.event === 'referral.received' && e.sender?.id)
          e = { ...e, event: 'message.received', message: { platform: e.account?.platform, direction: 'incoming', sender: e.sender, text: '', attachments: [] }, metadata: { referral: e.referral } };
        let ok = accept(e, env.ZERNIO_ACCOUNT_ID) && allowed(e, env);
        // 팔로우 여부가 안 온 경우(초대 링크로 연 대화 등): 이미 가징을 쓰던 사람이면 통과
        if (ok === 'gate' && e.message.sender.instagramProfile?.isFollower == null && db.get('SELECT 1 FROM users WHERE id=?', e.message.sender.id)) ok = 'ok';
        // [팔로우했음, 들어가기]를 누르면 그 말을 믿고 1시간 통과 (팔로우 직후 인스타 반영이 늦어서)
        if (ok === 'gate' && /^(join_[A-Z0-9]{8}|follow_ok)$/i.test(e.metadata?.postbackPayload || '')) {
          db.user(e.message.sender.id, e.message.sender.name || e.message.sender.username, e.message.sender.username || null);
          db.run('UPDATE users SET claimed=unixepoch() WHERE id=?', e.message.sender.id); ok = 'ok';
        } else if (ok === 'gate' && db.get('SELECT 1 FROM users WHERE id=? AND claimed > unixepoch() - 3600', e.message.sender.id)) ok = 'ok';
        if (ok === 'gate') console.log('팔로우 확인 안 됨 → 안내만', JSON.stringify(e.message.sender.instagramProfile?.isFollower ?? null));
        if (ok) { db.run('INSERT OR IGNORE INTO events(id,payload) VALUES(?,?)', e.id, ok === 'gate' ? JSON.stringify({ ...e, gated: true }) : isOwner(e, env) ? JSON.stringify({ ...e, owner: true }) : JSON.stringify(e)); setImmediate(work); }
        return reply(200, 'text/plain', 'ok');
      }
      // 프로필에 다는 공용 주소: 각자 자기 지도로 (home.js가 이 폰에 기억된 내 링크로 보냄)
      if (req.method === 'GET' && p === '/') return reply(200, 'text/html', '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>가징</title><meta property="og:title" content="가징"><meta property="og:description" content="맛집 릴스, 가징한테 DM만 하면 지도로 모아줌"><meta property="og:image" content="/guide/gajing.png"><link rel="icon" href="/logo.svg"></head><body style="background:#fffdf7;font-family:sans-serif;color:#33243f;text-align:center;padding-top:30vh">가징 여는 중…<script src="/home.js"></script><noscript><a href="/guide">가징 사용법</a></noscript></body></html>');
      // 사용법 안내 페이지 (친구한테 보내는 용)
      if (req.method === 'GET' && (p === '/guide' || p === '/guide/')) return reply(200, 'text/html', await readFile(path.join(root, 'guide/web/index.html')));
      if (req.method === 'GET' && (m = p.match(/^\/guide\/(mine|room|popup|settings|invite)\.jpg$|^\/guide\/(gajing)\.png$/)))
        return reply(200, m[1] ? 'image/jpeg' : 'image/png', await readFile(path.join(root, 'guide/web', m[1] ? m[1] + '.jpg' : 'gajing.png')));
      if (req.method === 'GET' && FILES[p]) return reply(200, FILES[p][1], await readFile(path.join(root, FILES[p][0])));
      if (req.method === 'GET' && /^\/(t\/[\w-]{24}|j\/[A-Z0-9]{8})$/.test(p)) return reply(200, 'text/html', page((await readFile(path.join(root, 'public/index.html'))).toString()));
      if (req.method === 'GET' && (m = p.match(/^\/img\/([a-f0-9]{24})\.jpg$/))) {
        const f = await readFile(path.join(THUMBS, m[1] + '.jpg')).catch(() => null);
        return f ? reply(200, 'image/jpeg', f) : reply(404, 'text/plain', '없음');
      }
      if (req.method === 'GET' && (m = p.match(/^\/api\/invite\/([A-Z0-9]{8})$/))) { const v = db.invite(m[1]); return reply(v ? 200 : 404, 'application/json', JSON.stringify(v ? { name: v.name, memo: v.memo || null, n: v.n, host: v.host } : {})); }
      if (req.method === 'POST' && (m = p.match(/^\/api\/([\w-]{24})\/trips$/))) {
        const b = await body(req), rs = [...new Set(b.regions || [])].filter(r => REGIONS.includes(r));
        if (!rs.length || rs.length > 3) return reply(400, 'application/json', '{}');
        const t = db.newTrip(m[1], rs, b.memo); return t ? reply(200, 'application/json', JSON.stringify({ token: t })) : reply(404, 'application/json', '{}');
      }
      if (req.method === 'POST' && (m = p.match(/^\/api\/([\w-]{24})\/join$/))) {
        const c = String((await body(req)).code || '').toUpperCase(), t = /^[A-Z0-9]{8}$/.test(c) && db.joinCode(m[1], c);
        return t === 'full' ? reply(409, 'application/json', '{}') : t ? reply(200, 'application/json', JSON.stringify({ token: t })) : reply(404, 'application/json', '{}');
      }
      if ((m = p.match(/^\/api\/([\w-]{24})$/)) && req.method === 'GET') { const v = db.view(m[1]); return v ? reply(200, 'application/json', JSON.stringify(v)) : reply(404, 'application/json', '{}'); }
      // 방 나가기 / 폭파 → 내가 저장한 장소 링크로
      if ((m = p.match(/^\/api\/([\w-]{24})\/(leave|destroy)$/)) && req.method === 'POST') {
        const t = m[2] === 'leave' ? db.leave(m[1]) : db.destroy(m[1]);
        return t ? reply(200, 'application/json', JSON.stringify({ token: t })) : reply(404, 'application/json', '{}');
      }
      if ((m = p.match(/^\/api\/([\w-]{24})\/memo$/)) && req.method === 'POST')
        return reply(db.setMemo(m[1], ((await body(req)) || {}).memo) ? 200 : 404, 'application/json', '{}');
      // 여행 날짜
      if ((m = p.match(/^\/api\/([\w-]{24})\/dates$/)) && req.method === 'POST') {
        const b = ((await body(req)) || {});
        return reply(db.setDates(m[1], b.start ?? null, b.end ?? null) ? 200 : 400, 'application/json', '{}');
      }
      // 숙소 찾기: 방 지역을 앞에 붙여 카카오 검색
      if ((m = p.match(/^\/api\/([\w-]{24})\/stays\/search$/)) && req.method === 'GET') {
        const v = db.view(m[1]); if (!v || v.trip.personal) return reply(404, 'application/json', '{}');
        const q = (url.searchParams.get('q') || '').trim().slice(0, 40); if (!q) return reply(200, 'application/json', '[]');
        const r = await stayFind(v, q);
        return reply(200, 'application/json', JSON.stringify(r.slice(0, 8).map(x => ({ key: x.key, name: x.name, address: x.address }))));
      }
      if ((m = p.match(/^\/api\/([\w-]{24})\/stays$/)) && req.method === 'POST') {
        const b = ((await body(req)) || {}), q = String(b.q || '').trim().slice(0, 40), v = db.view(m[1]);
        if (!v || v.trip.personal || !q) return reply(404, 'application/json', '{}');
        const hit = (await stayFind(v, q)).find(x => x.key === b.key);
        return reply(hit && db.addStay(m[1], { ...hit, category: '숙소' }) ? 200 : 404, 'application/json', '{}');
      }
      if ((m = p.match(/^\/api\/([\w-]{24})\/stays\/(\d+)$/)) && req.method === 'DELETE')
        return reply(db.removeStay(m[1], +m[2]) ? 200 : 404, 'application/json', '{}');
      if ((m = p.match(/^\/api\/([\w-]{24})\/places\/(\d+)\/pick$/)) && ['POST', 'DELETE'].includes(req.method))
        return reply(db.pick(m[1], +m[2], req.method === 'POST') ? 200 : 404, 'application/json', '{}');
      if ((m = p.match(/^\/api\/([\w-]{24})\/places\/(\d+)\/hide$/)) && ['POST', 'DELETE'].includes(req.method))
        return reply(db.hide(m[1], +m[2], req.method === 'POST') ? 200 : 404, 'application/json', '{}');
      if ((m = p.match(/^\/api\/([\w-]{24})\/places\/(\d+)$/)) && req.method === 'DELETE') {
        const r = db.removeSave(m[1], +m[2]);
        if (r?.thumb && db.unusedThumbs([r.thumb]).length) await unlink(path.join(THUMBS, r.thumb + '.jpg')).catch(() => {});
        return reply(r ? 200 : 404, 'application/json', '{}');
      }
      reply(404, 'text/plain', '페이지를 찾을 수 없어요');
    } catch (err) { console.error(err.message); if (!res.headersSent) reply(500, 'text/plain', '잠시 뒤 다시 시도해주세요'); }
  });
  return { server, work };
}
