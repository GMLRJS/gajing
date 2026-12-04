<p align="center">
  <img src="logo/프로필_가징.png" width="120" alt="가징">
</p>

<h1 align="center">가징</h1>

<p align="center">
  맛집 릴스를 인스타 DM으로 보내면 지도에 꽂아 주고, 친구들 지도와 합쳐 주는 서비스<br>
  <sub>앱 설치 없이, 로그인 없이</sub>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white">
  <img src="https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white">
  <img src="https://img.shields.io/badge/Claude-Haiku-D97757">
  <img src="https://img.shields.io/badge/Kakao%20Map-Leaflet-FFCD00">
  <img src="https://img.shields.io/badge/Cloudflare-Tunnel-F38020?logo=cloudflare&logoColor=white">
</p>

<p align="center">
  <img src="guide/web/mine.jpg" width="260" alt="내가가징">
  &nbsp;
  <img src="guide/web/room.jpg" width="260" alt="어디가징">
</p>
<p align="center"><sub>화면은 예시 데이터예요</sub></p>

---

> 만들면서 내린 기술 결정과 문제 해결 과정은 [가징 기술 결정 정리](https://indigo-comte-2bb.notion.site/42c8b946e398817d933dcfc3c4f8ce3a)에 따로 정리했어요.

## 만화로 보는 가징

<p align="center"><img src="docs/comic/comic.gif" width="360" alt="소개 만화 (1.5초마다 다음 장으로 넘어가요)"></p>

## 무엇을 하나요

1. 인스타에서 맛집 릴스나 게시물을 보다가 **@im.gajing**에게 공유해요.
2. 가징이 캡션과 사진에서 가게 이름을 찾아 지도에 저장하고 DM으로 답해요. (“저장함.”)
3. 저장한 곳은 **내가가징** 지도에 모여요.
4. 친구들과 **어디가징** 방을 만들면, 각자 저장한 그 지역 장소가 자동으로 한 지도에 모여요.
   - 사람마다 색이 다르고, 여러 명이 저장한 곳은 ★ 겹침으로 표시
   - 여행 날짜(D-day)와 숙소를 넣으면 장소마다 숙소까지 거리를 보여 줌
   - 갈 곳을 “확정”으로 골라 둘 수 있음

## 흐름

```
인스타 DM ──▶ Zernio 웹훅 ──▶ src/bot.js
                                 │
                                 ├─ src/extract.js   Claude가 캡션·사진에서 가게 이름 추출
                                 ├─ src/places.js    카카오/네이버 장소 검색으로 실제 가게 확인
                                 ├─ src/db.js        SQLite에 저장 (방·멤버·장소·확정)
                                 └─ DM 답장 + 지도 링크

브라우저 ──▶ src/app.js (HTTP) ──▶ public/  지도 화면 (카카오맵, 안 뜨면 OSM으로 자동 전환)
```

## 만들면서 신경 쓴 것

- **캡션 먼저, 사진은 나중**: 캡션에 가게 이름이 있으면 사진을 분석하지 않아 비용과 시간을 줄였어요. 모델은 Haiku로 바꾸고 받은 게시물 11개가 모두 맞는지 확인했어요.
- **계정 분리**: 지정한 인스타 계정의 DM만 처리해서 다른 계정에 잘못 답하지 않게 했어요.
- **지도 대비책**: 카카오맵이 5초 안에 안 뜨면 OpenStreetMap(Leaflet)으로 바꿔요.
- **비용 보호**: 테스터 목록, 팔로워만 이용, 사람마다 하루 한도를 둬요.
- **상시 운영**: 처음엔 맥에서 launchd와 Cloudflare 고정 터널로 운영했고, 지금은 홈서버로 옮겨 운영해요.

## 겪은 문제와 해결

### 1. 아무 DM이나 받으면 비용과 개인정보가 새요
- **문제**: 처음 코드에는 누가 보낸 DM이든 분석까지 가는 허점이 있었어요. 모르는 사람이 대량으로 보내면 API 비용이 나가고, 원치 않는 개인정보도 쌓여요.
- **해결**: 들어오는 문을 세 겹으로 막았어요.
  1. `ZERNIO_ACCOUNT_ID`에 지정한 계정으로 온 DM만 처리 (같은 Zernio에 연결된 다른 계정 DM에는 절대 답하지 않음)
  2. 시험 중에는 `TESTERS`에 적은 아이디만, 공개 후에는 **팔로워만** 이용 (미팔로워는 하루 한 번 안내만)
  3. 사람마다 **하루 한도**(`DAILY_LIMIT`)
- 지난 DM 캡션은 저장하지 않아요. 그래서 과거 데이터로 시험하는 대신 테스트 데이터로 검증해요.

### 2. 릴스는 영상을 받을 수 없었어요
- **문제**: 인스타 API(Zernio 경유)는 릴스를 공유하면 `instagram.com/reel/…` **링크만** 주고 영상이나 표지는 안 줘요. 게시물은 사진은 오지만 원본 링크와 작성자 아이디가 없어요.
- **해결**: 가게 찾기를 **캡션 먼저, 사진은 캡션에 이름이 없을 때만**으로 바꿨어요. 공개 페이지를 긁는 방법은 봇 사칭이라 막히고 약관상 문제가 있어 쓰지 않기로 했어요. 정식 해결은 Meta 개발자 계정으로 oEmbed를 쓰는 것이라 남은 일로 두었어요.

### 3. 여러 장짜리 게시물은 엉뚱한 사진이 왔어요
- **원인**: 캐러셀은 공유할 때 **보고 있던 장**의 사진만 와요.
- **해결**: 코드로는 고칠 수 없는 부분이라, 사용법 안내(`guide/`)에 “가게가 나온 장으로 넘겨서 공유하기”를 넣었어요.

### 4. 카카오맵이 안 뜨는 경우가 있었어요
- **원인**: 카카오맵 JS는 등록한 도메인에서만 동작해요. 터널 주소가 바뀌거나 키가 없으면 빈 화면이 돼요.
- **해결**: 5초 안에 카카오맵이 안 뜨면 **OpenStreetMap(Leaflet)으로 자동 전환**하게 했어요 (`public/map.js`). 고정 주소(`gajing.ddlog.kr`)로 옮겨서 도메인이 바뀌는 일도 없앴어요.

### 5. 터널 DNS 등록이 엉뚱한 터널로 갔어요
- **문제**: 같은 맥에서 다른 서비스 터널도 돌고 있었는데, `cloudflared tunnel route dns`를 실행하니 가징이 아니라 기존 터널에 주소가 붙었어요.
- **원인**: `cloudflared`가 기본 설정 파일(`~/.cloudflared/config.yml`, 다른 서비스 터널)을 먼저 읽었어요.
- **해결**: 빈 설정 파일을 `--config`로 넘겨서 실행하고, 가징은 전용 설정(`tunnel.yml`)으로 따로 띄워요.

### 6. 서버가 내 작업 세션이 끝나면 같이 꺼졌어요 (맥 운영 시절)
- **해결**: macOS `launchd`에 서버, 터널, 잠자기 방지(`caffeinate`)를 각각 등록해서 로그인만 돼 있으면 항상 켜져 있게 했어요. 이후 홈서버로 옮겼어요.

### 7. 인스타 계정이 웹에서 로그인이 안 됐어요
- **원인**: 서비스 계정을 개인 계정의 로그인 묶음으로 만들어서, 서비스 계정에는 자기 비밀번호가 없었어요. 폰 앱에서는 열리지만 Zernio의 웹 로그인 창에서는 실패했어요.
- **해결**: 개인 계정과 묶이지 않은 새 이메일로 서비스 계정을 다시 만들고 연결했어요. (묶음 비밀번호를 바꾸면 다른 운영 계정까지 바뀌어서 그 방법은 쓰지 않았어요.)

## 실행

```bash
npm install
npm run demo      # 키 없이 예시 데이터로 화면 보기
npm test          # 테스트

cp .env.example .env   # 키를 채운 뒤
npm start
```

필요한 키는 `.env.example`에 있어요. Anthropic, 카카오(또는 네이버), Zernio.

## 구조

```
trip-pin/
├── server.js         # 진입점
├── src/
│   ├── app.js        # HTTP 라우트, 웹훅
│   ├── bot.js        # DM 처리와 답장
│   ├── extract.js    # Claude로 가게 이름 추출
│   ├── places.js     # 카카오/네이버 장소 검색
│   └── db.js         # SQLite
├── public/           # 지도 웹 화면
├── guide/            # 사용법 페이지와 인스타 스토리 이미지
├── logo/             # 가지 캐릭터
└── test/
```

## 남은 일

- 릴스는 인스타가 원본 링크만 줘서 영상 장면을 못 봄 → Meta 개발자 계정으로 oEmbed 정식 처리
- 확정한 곳을 날짜별로 배치하고 동선 잇기
- 공개 전: 개인정보처리방침, 장소 API 결과 저장 조건과 지도 타일 이용 조건 확인
