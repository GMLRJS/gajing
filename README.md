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
- **상시 운영**: launchd로 서버와 Cloudflare 고정 터널을 띄워 두고 사용자 맥에서 운영했어요.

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
