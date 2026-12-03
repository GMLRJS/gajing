import { mkdirSync } from 'node:fs';
import { openDb } from './src/db.js';
import { makeBot } from './src/bot.js';
import { makeApp } from './src/app.js';
const env = process.env;
const need = ['PUBLIC_URL', 'ANTHROPIC_API_KEY', 'ZERNIO_API_KEY', 'ZERNIO_ACCOUNT_ID', 'ZERNIO_WEBHOOK_SECRET'].filter(k => !env[k]);
if (!env.KAKAO_REST_API_KEY && !(env.NAVER_HUB_ID && env.NAVER_HUB_SECRET)) need.push('KAKAO_REST_API_KEY 또는 NAVER_HUB_ID/SECRET');
if (need.length) { console.error('.env에 값이 필요해요: ' + need.join(', ')); process.exit(1); }
mkdirSync('data', { recursive: true });
const db = openDb('data/trip.db');
const { server, work } = makeApp(db, makeBot(db, { publicUrl: env.PUBLIC_URL.replace(/\/$/, ''), dailyLimit: +env.DAILY_LIMIT || 20 }), env);
server.listen(+env.PORT || 8787, '127.0.0.1', () => { console.log('실행 중 :' + (env.PORT || 8787)); work(); });
