// 키 없이 화면만 확인: npm run demo (가상의 가게, 메모리에만 저장)
import { openDb } from './src/db.js';
import { makeApp } from './src/app.js';
import { makePlace } from './src/places.js';
const db = openDb(':memory:');
['나', '민지', '현우'].forEach((n, i) => db.user('u' + i, n));
const t = db.createTrip('u0', '부산 1박 2일'); db.join(t.id, 'u1'); db.join(t.id, 'u2');
const P = (name, gu, category, lat, lng) => makePlace({ name, road: `부산광역시 ${gu} 예시로 ${Math.round(lat * 1000) % 100}`, category, lat, lng });
[[P('예시 바다커피', '영도구', '카페', 35.078, 129.079), [0, 1]], [P('예시 국밥', '부산진구', '한식', 35.158, 129.06), [0, 1, 2]], [P('예시 로스터리', '부산진구', '카페', 35.155, 129.066), [0]],
 [P('예시 밀면', '해운대구', '냉면', 35.163, 129.159), [1]], [P('예시 횟집', '수영구', '해물', 35.154, 129.119), [2]], [P('예시 와인바', '수영구', '와인', 35.152, 129.113), [1, 2]], [P('예시 빵집', '해운대구', '베이커리', 35.168, 129.168), [0]], [P('예시 전망대', '영도구', '관광', 35.052, 129.085), [2]]]
  .forEach(([p, by]) => by.forEach(i => db.save(t.id, 'u' + i, p)));
const tok = db.get("SELECT token FROM members WHERE trip=? AND user='u0'", t.id).token;
makeApp(db, null, {}).server.listen(8790, '127.0.0.1', () => console.log('http://127.0.0.1:8790/t/' + tok));
