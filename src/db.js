import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';

// 사람 색: 가징 프로필 그림과 채도를 맞춘 차분한 색 (확정 가지색·별 머스터드와는 겹치지 않게) (예전 쨍한 색은 아래에서 바꿔줌)
export const COLORS = ['#D97B5F', '#6A93C9', '#7DB466', '#5BAEA6', '#CF7FA0', '#A68566', '#9AA05A', '#7D8AA6'];
const OLD_COLORS = ['#E5484D', '#2F6FED', '#12936A', '#8B4FD9', '#D9730D', '#0B8FA8', '#C4388A', '#6B5B2E'];
const token = () => randomBytes(18).toString('base64url');
const code = () => Array.from(randomBytes(8), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

export function openDb(file) {
  const d = new DatabaseSync(file);
  d.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;
  CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY, payload TEXT, reply TEXT, done INT DEFAULT 0, tries INT DEFAULT 0, at INT DEFAULT (unixepoch()));
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT, active INT, pending TEXT, welcomed INT DEFAULT 0, day TEXT, used INT DEFAULT 0);
  CREATE TABLE IF NOT EXISTS trips(id INTEGER PRIMARY KEY, name TEXT, code TEXT UNIQUE, personal INT DEFAULT 0);
  CREATE TABLE IF NOT EXISTS members(trip INT REFERENCES trips(id) ON DELETE CASCADE, user TEXT REFERENCES users(id) ON DELETE CASCADE, color TEXT, token TEXT UNIQUE, PRIMARY KEY(trip,user));
  CREATE TABLE IF NOT EXISTS places(id INTEGER PRIMARY KEY, key TEXT UNIQUE, name TEXT, address TEXT, sido TEXT, area TEXT, category TEXT, lat REAL, lng REAL, url TEXT);
  CREATE TABLE IF NOT EXISTS saves(trip INT, user TEXT, place INT REFERENCES places(id), at INT DEFAULT (unixepoch()), PRIMARY KEY(trip,user,place),
    FOREIGN KEY(trip,user) REFERENCES members(trip,user) ON DELETE CASCADE);`);
  const get = (s, ...a) => d.prepare(s).get(...a), all = (s, ...a) => d.prepare(s).all(...a), run = (s, ...a) => d.prepare(s).run(...a);
  if (!all('PRAGMA table_info(saves)').some(c => c.name === 'thumb')) d.exec('ALTER TABLE saves ADD COLUMN thumb TEXT');
  // 원본 게시물 링크 (출처 표시용, 릴스만 옴)
  if (!all('PRAGMA table_info(saves)').some(c => c.name === 'src')) d.exec('ALTER TABLE saves ADD COLUMN src TEXT');
  run("UPDATE trips SET name='내가가징' WHERE personal=1 AND name IN ('내 맛집','내가 저장한 장소')");
  // 공유방 지역 (예: "부산,경남"). 참여한 사람의 내 맛집 중 이 지역이 자동으로 모인다
  if (!all('PRAGMA table_info(trips)').some(c => c.name === 'region')) d.exec('ALTER TABLE trips ADD COLUMN region TEXT');
  // 인스타 아이디 (초대 문구에 '@아이디의 대전 장소 공유방'으로 씀)
  if (!all('PRAGMA table_info(users)').some(c => c.name === 'handle')) d.exec('ALTER TABLE users ADD COLUMN handle TEXT');
  // 인스타 프로필 사진 (저장한 파일 id, 하루 한 번만 새로 받음)
  if (!all('PRAGMA table_info(users)').some(c => c.name === 'avatar')) d.exec('ALTER TABLE users ADD COLUMN avatar TEXT; ALTER TABLE users ADD COLUMN avatar_day TEXT');
  // 공유방에서만 뺀 곳 (내 맛집과 다른 방에는 그대로)
  d.exec(`CREATE TABLE IF NOT EXISTS hides(trip INT, user TEXT, place INT, PRIMARY KEY(trip,user,place), FOREIGN KEY(trip,user) REFERENCES members(trip,user) ON DELETE CASCADE)`);
  // 어디가징에서 '여기 가자'로 확정한 곳 (방마다 하나, 누가 확정했는지)
  d.exec(`CREATE TABLE IF NOT EXISTS picks(trip INT REFERENCES trips(id) ON DELETE CASCADE, place INT, user TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(trip,place))`);
  // 여행 날짜 (어디가징마다, 없어도 됨)
  if (!all('PRAGMA table_info(trips)').some(c => c.name === 'start_d')) d.exec('ALTER TABLE trips ADD COLUMN start_d TEXT; ALTER TABLE trips ADD COLUMN end_d TEXT');
  // 숙소 (어디가징마다, 누가 넣었는지)
  d.exec(`CREATE TABLE IF NOT EXISTS stays(trip INT REFERENCES trips(id) ON DELETE CASCADE, place INT REFERENCES places(id), user TEXT, at INT DEFAULT (unixepoch()), PRIMARY KEY(trip,place))`);
  // 못 찾은 공유 (찾는 방식 고칠 때 보는 용도). 누가 보냈는지는 남기지 않는다. 90일 지나면 지움
  d.exec(`CREATE TABLE IF NOT EXISTS misses(id INTEGER PRIMARY KEY, at INT DEFAULT (unixepoch()), reason TEXT, name TEXT, caption TEXT, url TEXT)`);
  run('DELETE FROM misses WHERE at < unixepoch() - 90*86400');
  // 방 메모 (예: '지니랑 12월'). 같은 지역 방이 여러 개일 때 구분용
  if (!all('PRAGMA table_info(trips)').some(c => c.name === 'memo')) d.exec('ALTER TABLE trips ADD COLUMN memo TEXT');
  const cleanMemo = x => String(x ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 20) || null;
  run("UPDATE members SET color='#7DB466' WHERE color='#9467C4'"); // 보라는 확정 색으로
  OLD_COLORS.forEach((c, i) => run('UPDATE members SET color=? WHERE color=?', COLORS[i], c));
  // [팔로우했음, 들어가기]를 누른 시각 (인스타 팔로우 반영이 늦을 때 1시간 믿어줌)
  if (!all('PRAGMA table_info(users)').some(c => c.name === 'claimed')) d.exec('ALTER TABLE users ADD COLUMN claimed INT');
  const member = tok => get('SELECT m.*, t.personal FROM members m JOIN trips t ON t.id=m.trip WHERE m.token=?', tok);

  function placeId(p) {
    run('INSERT INTO places(key,name,address,sido,area,category,lat,lng,url) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(key) DO NOTHING',
      p.key, p.name, p.address, p.sido, p.area, p.category, p.lat, p.lng, p.url);
    return get('SELECT id FROM places WHERE key=?', p.key).id;
  }
  const hostOf = trip => get('SELECT user FROM members WHERE trip=? ORDER BY rowid LIMIT 1', trip)?.user;
  function join(trip, user) {
    const old = get('SELECT * FROM members WHERE trip=? AND user=?', trip, user);
    if (!old) {
      const used = all('SELECT color FROM members WHERE trip=?', trip).map(x => x.color);
      const color = COLORS.find(c => !used.includes(c));
      if (!color) return null;
      run('INSERT INTO members VALUES(?,?,?,?)', trip, user, color, token());
    }
    run('UPDATE users SET active=? WHERE id=?', trip, user);
    return get('SELECT * FROM members WHERE trip=? AND user=?', trip, user);
  }
  function createTrip(user, name, personal = 0, region = null) {
    const { lastInsertRowid: id } = run('INSERT INTO trips(name,code,personal,region) VALUES(?,?,?,?)', name, code(), personal, region);
    join(Number(id), user);
    return get('SELECT * FROM trips WHERE id=?', id);
  }
  const personalTrip = u => get('SELECT t.* FROM trips t JOIN members m ON m.trip=t.id WHERE t.personal=1 AND m.user=?', u);
  return {
    get, all, run, join, createTrip, personalTrip,
    user(id, name, handle = null) {
      run('INSERT INTO users(id,name,handle) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, handle=coalesce(excluded.handle, users.handle)', id, name || '여행자', handle);
      if (!personalTrip(id)) createTrip(id, '내가가징', 1);
      return get('SELECT * FROM users WHERE id=?', id);
    },
    // 처음 온 사람이면 true (안내는 한 번만)
    firstTime: u => run('UPDATE users SET welcomed=1 WHERE id=? AND welcomed=0', u).changes > 0,
    // 하루 한도 (한국 날짜 기준). 남아 있으면 1회 차감
    spend(u, limit) {
      const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
      run('UPDATE users SET day=?, used=0 WHERE id=? AND day IS NOT ?', day, u, day);
      return run('UPDATE users SET used=used+1 WHERE id=? AND used<?', u, limit).changes > 0;
    },
    setPending: (u, p) => run('UPDATE users SET pending=? WHERE id=?', p ? JSON.stringify(p) : null, u),
    save(trip, user, p, thumb = null, src = null) {
      const id = placeId(p);
      const { changes } = run('INSERT OR IGNORE INTO saves(trip,user,place,thumb,src) VALUES(?,?,?,?,?)', trip, user, id, thumb, src);
      if (!changes && thumb) run('UPDATE saves SET thumb=? WHERE trip=? AND user=? AND place=? AND thumb IS NULL', thumb, trip, user, id);
      if (!changes && src) run('UPDATE saves SET src=? WHERE trip=? AND user=? AND place=? AND src IS NULL', src, trip, user, id);
      // 같은 지역 공유방 친구 중 이 장소를 이미 저장한 사람 (DM 답장에 '@친구도 저장함')
      const others = all(`SELECT DISTINCT coalesce(u.handle, u.name) h FROM members me JOIN trips r ON r.id=me.trip AND r.personal=0 JOIN members f ON f.trip=r.id AND f.user<>me.user
        JOIN users u ON u.id=f.user JOIN trips pt ON pt.personal=1 JOIN saves s ON s.trip=pt.id AND s.user=f.user AND s.place=?
        WHERE me.user=? AND instr(','||r.region||',', ','||?||',')>0`, id, user, p.sido).map(x => x.h);
      return { isNew: !!changes, others };
    },
    view(tok) {
      const me = get('SELECT * FROM members WHERE token=?', tok);
      if (!me) return null;
      const trip = get('SELECT * FROM trips WHERE id=?', me.trip);
      // 친구에게 인스타 내부 ID가 나가지 않도록 순번으로 바꾼다
      const ms = all('SELECT m.user,m.color,u.name,u.handle,u.avatar FROM members m JOIN users u ON u.id=m.user WHERE m.trip=? ORDER BY m.rowid', me.trip);
      const idx = Object.fromEntries(ms.map((m, i) => [m.user, i]));
      const map = new Map();
      const rows = trip.personal ? all('SELECT p.*, s.user, s.thumb, s.src, s.at FROM saves s JOIN places p ON p.id=s.place WHERE s.trip=? ORDER BY s.at', me.trip)
        : all(`SELECT p.*, s.user, s.thumb, s.src, s.at FROM members m JOIN trips pt ON pt.personal=1 JOIN saves s ON s.trip=pt.id AND s.user=m.user JOIN places p ON p.id=s.place
            WHERE m.trip=? AND instr(','||?||',', ','||p.sido||',')>0 AND NOT EXISTS (SELECT 1 FROM hides h WHERE h.trip=m.trip AND h.user=m.user AND h.place=p.id) ORDER BY s.at`, me.trip, trip.region || '');
      for (const r of rows) {
        const { user, key, thumb, src, at, ...p } = r;
        if (!map.has(p.id)) map.set(p.id, { ...p, by: [], thumbs: [], srcs: [] });
        const x = map.get(p.id); x.at = Math.max(x.at || 0, at || 0); // 가장 최근 저장 시각 (최근 순 정렬용)
        x.by.push(idx[user]);
        if (thumb && !x.thumbs.includes(thumb)) x.thumbs.push(thumb);
        if (src && !x.srcs.includes(src)) x.srcs.push(src);
      }
      if (!trip.personal) for (const k of all('SELECT place, user FROM picks WHERE trip=?', me.trip)) {
        const x = map.get(k.place); if (x) x.picked = idx[k.user] ?? -1;
      }
      // 내 공유방 목록 (방 바꾸기용). 내 링크만 담기므로 남에게 나가지 않는다
      // 메모 없는 방은 같이 있는 친구 아이디로 구분
      const trips = all(`SELECT t.name, t.personal, t.memo, m.token, (SELECT group_concat('@'||coalesce(u.handle,u.name), ' ') FROM (SELECT u.handle, u.name FROM members o JOIN users u ON u.id=o.user WHERE o.trip=t.id AND o.user<>m.user ORDER BY o.rowid LIMIT 2) u) friends
        FROM members m JOIN trips t ON t.id=m.trip WHERE m.user=? ORDER BY t.personal DESC, t.id DESC`, me.user)
        .map(t => ({ name: t.name, personal: !!t.personal, memo: t.memo || null, friends: t.friends || null, token: t.token, current: t.token === tok }));
      const hidden = trip.personal ? [] : all('SELECT p.id, p.name FROM hides h JOIN places p ON p.id=h.place WHERE h.trip=? AND h.user=? ORDER BY p.name', me.trip, me.user);
      const stays = trip.personal ? [] : all('SELECT p.id, p.name, p.address, p.lat, p.lng, p.url, s.user FROM stays s JOIN places p ON p.id=s.place WHERE s.trip=? ORDER BY s.at', me.trip)
        .map(({ user, ...x }) => ({ ...x, by: idx[user] ?? -1 }));
      return { hidden, stays, host: !trip.personal && hostOf(me.trip) === me.user, trip: { name: trip.name, memo: trip.memo || null, personal: !!trip.personal, code: trip.personal ? null : trip.code, region: trip.region ? trip.region.split(',') : [], start: trip.start_d || null, end: trip.end_d || null }, me: idx[me.user],
        members: ms.map(m => ({ name: m.handle ? '@' + m.handle : m.name, color: m.color, avatar: m.avatar || null })), places: [...map.values()], trips, myHandle: ms[idx[me.user]].handle || ms[idx[me.user]].name };
    },
    // 공유방에서만 빼기 / 되돌리기
    hide(tok, place, on) {
      const m = member(tok); if (!m || m.personal) return false;
      if (!on) return run('DELETE FROM hides WHERE trip=? AND user=? AND place=?', m.trip, m.user, place).changes > 0;
      if (!get('SELECT 1 FROM saves WHERE trip=? AND user=? AND place=?', personalTrip(m.user).id, m.user, place)) return false;
      return run('INSERT OR IGNORE INTO hides VALUES(?,?,?)', m.trip, m.user, place).changes > 0;
    },
    // 방 나가기: 나만 빠짐. 마지막 사람이면 방도 없어짐. 내가 저장한 장소는 그대로
    leave(tok) {
      const m = member(tok); if (!m || m.personal) return null;
      run('DELETE FROM members WHERE trip=? AND user=?', m.trip, m.user);
      if (!get('SELECT 1 FROM members WHERE trip=?', m.trip)) run('DELETE FROM trips WHERE id=?', m.trip);
      return personalTrip(m.user) && get('SELECT token FROM members WHERE trip=? AND user=?', personalTrip(m.user).id, m.user).token;
    },
    // 방 폭파: 만든 사람만. 모두에게서 방이 사라짐 (각자 저장한 장소는 그대로)
    destroy(tok) {
      const m = member(tok); if (!m || m.personal || hostOf(m.trip) !== m.user) return null;
      run('DELETE FROM trips WHERE id=?', m.trip);
      return get('SELECT token FROM members WHERE trip=? AND user=?', personalTrip(m.user).id, m.user).token;
    },
    // 방 메모 바꾸기 (참여한 누구나)
    setMemo(tok, memo) {
      const m = member(tok); if (!m || m.personal) return false;
      run('UPDATE trips SET memo=? WHERE id=?', cleanMemo(memo), m.trip); return true;
    },
    // 여행 날짜 넣기 / 지우기 (둘 다 null이면 지움)
    setDates(tok, start, end) {
      const m = member(tok); if (!m || m.personal) return false;
      const ok = x => /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x));
      if (start === null && end === null) return run('UPDATE trips SET start_d=NULL, end_d=NULL WHERE id=?', m.trip), true;
      if (!ok(start) || !ok(end) || end < start || (Date.parse(end) - Date.parse(start)) / 864e5 > 30) return false;
      run('UPDATE trips SET start_d=?, end_d=? WHERE id=?', start, end, m.trip); return true;
    },
    addStay(tok, p) {
      const m = member(tok); if (!m || m.personal) return false;
      if (get('SELECT count(*) n FROM stays WHERE trip=?', m.trip).n >= 10) return false;
      run('INSERT OR IGNORE INTO stays(trip,place,user) VALUES(?,?,?)', m.trip, placeId(p), m.user); return true;
    },
    removeStay(tok, place) {
      const m = member(tok); if (!m || m.personal) return false;
      return run('DELETE FROM stays WHERE trip=? AND place=?', m.trip, place).changes > 0;
    },
    // 어디가징에서 확정 / 확정 취소 (참여한 누구나)
    pick(tok, place, on) {
      const m = member(tok); if (!m || m.personal) return false;
      if (!on) return run('DELETE FROM picks WHERE trip=? AND place=?', m.trip, place).changes > 0;
      if (!get('SELECT 1 FROM places WHERE id=?', place)) return false;
      run('INSERT OR IGNORE INTO picks(trip,place,user) VALUES(?,?,?)', m.trip, place, m.user); return true;
    },
    removeSave(tok, place) {
      // 공유방에서 빼도 내 맛집에서 지운다 (공유방은 내 맛집을 보여주는 창)
      const m = member(tok); if (!m) return false;
      const trip = m.personal ? m.trip : personalTrip(m.user).id;
      const s = get('SELECT thumb FROM saves WHERE trip=? AND user=? AND place=?', trip, m.user, place);
      return !!s && run('DELETE FROM saves WHERE trip=? AND user=? AND place=?', trip, m.user, place).changes > 0 && { thumb: s.thumb };
    },
    // 웹에서 공유방 만들기 / 초대 코드로 참여. 모두 내 링크(tok)로만
    newTrip(tok, regions, memo = null) {
      const m = member(tok); if (!m) return null;
      const t = createTrip(m.user, regions.join('·'), 0, regions.join(','));
      run('UPDATE trips SET memo=? WHERE id=?', cleanMemo(memo), t.id);
      return get('SELECT token FROM members WHERE trip=? AND user=?', t.id, m.user).token;
    },
    // 초대 화면용: 방 이름, 인원, 만든 사람(첫 멤버) 아이디
    invite: c => get(`SELECT t.name, t.memo, t.region, count(m.user) n, (SELECT coalesce(u.handle, u.name) FROM members m2 JOIN users u ON u.id=m2.user WHERE m2.trip=t.id ORDER BY m2.rowid LIMIT 1) host
      FROM trips t JOIN members m ON m.trip=t.id WHERE t.code=? AND t.personal=0 GROUP BY t.id`, c),
    joinCode(tok, c) {
      const m = member(tok); if (!m) return null;
      const t = get('SELECT * FROM trips WHERE code=? AND personal=0', c); if (!t) return null;
      const j = join(t.id, m.user);
      return j ? j.token : 'full';
    },
    // 지운 뒤 아무도 안 쓰는 사진 (파일 정리용)
    unusedThumbs: list => list.filter(x => x && !get('SELECT 1 FROM saves WHERE thumb=?', x)),
    thumbsOf: u => all('SELECT DISTINCT thumb FROM saves WHERE user=? AND thumb IS NOT NULL', u).map(x => x.thumb),
    deleteUser(u) {
      run('DELETE FROM members WHERE user=?', u);
      run('DELETE FROM users WHERE id=?', u);
      run('DELETE FROM trips WHERE id NOT IN (SELECT trip FROM members)');
      run('DELETE FROM places WHERE id NOT IN (SELECT place FROM saves) AND id NOT IN (SELECT place FROM stays)');
    },
  };
}
