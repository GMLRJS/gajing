// 지도 한 겹: 카카오맵 키가 있으면 카카오맵, 없으면 오픈스트리트맵(Leaflet)
// app.js는 이 함수들만 쓴다: clear, px, add, fit, focus, popup, onZoom
// 장소 카드: 핀 위 말풍선 대신 지도 위쪽에 붙는 카드. 사진·×가 잘리지 않음
function mapCard(div) {
  let box = null;
  const close = () => { box?.remove(); box = null; };
  const show = e => {
    close(); box = document.createElement('div'); box.className = 'mapcard';
    const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', '닫기'); x.onclick = close;
    ['click', 'mousedown', 'touchstart', 'dblclick', 'wheel'].forEach(t => box.addEventListener(t, ev => ev.stopPropagation()));
    box.append(e, x); div.append(box); return box;
  };
  return { show, close };
}
window.makeMap = async function (div) {
  const card = mapCard(div);
  // 네이버 지도 (인증 실패한 접속이면 건너뜀 → naverboot.js가 새로고침)
  let noNaver = false; try { noNaver = !!sessionStorage.getItem('gajing.noNaver'); } catch {}
  if (window.naver?.maps && !noNaver) {
    const n = naver.maps, at = (lat, lng) => new n.LatLng(lat, lng), zoom = lv => 20 - lv;
    const m = new n.Map(div, { center: at(37.55, 126.98), zoom: zoom(8), zoomControl: true, zoomControlOptions: { position: n.Position.RIGHT_CENTER, style: n.ZoomControlStyle.SMALL }, scaleControl: false, logoControlOptions: { position: n.Position.BOTTOM_LEFT }, mapDataControl: false });
    let items = [], meDot = null;
    const proj = () => m.getProjection();
    n.Event.addListener(m, 'click', card.close);
    const shift = (lat, lng, dy) => { const pr = proj(), pt = pr.fromCoordToOffset(at(lat, lng)); pt.y -= dy; return pr.fromOffsetToCoord(pt); };
    return {
      clear() { items.forEach(o => o.setMap(null)); items = []; },
      px(lat, lng) { const p = proj().fromCoordToOffset(at(lat, lng)); return { x: p.x, y: p.y }; },
      add(lat, lng, e, w, h, z, title, onClick) {
        const box = document.createElement('div'); box.style.cssText = `width:${w}px;height:${h}px;cursor:pointer`;
        box.title = title; box.setAttribute('role', 'button'); box.setAttribute('aria-label', title); box.tabIndex = 0; box.append(e);
        box.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick(); } };
        const o = new n.Marker({ position: at(lat, lng), map: m, zIndex: z, title, icon: { content: box, anchor: new n.Point(w / 2, h) } });
        n.Event.addListener(o, 'click', onClick); items.push(o);
      },
      fit(pts, minLevel = 4) {
        if (!pts.length) return;
        const b = new n.LatLngBounds(at(...pts[0]), at(...pts[0])); pts.forEach(([a, c]) => b.extend(at(a, c)));
        m.fitBounds(b, { top: 50, right: 40, bottom: 40, left: 40 }); if (m.getZoom() > zoom(minLevel)) m.setZoom(zoom(minLevel), false);
      },
      focus(lat, lng) { m.setZoom(zoom(3), false); m.setCenter(at(lat, lng)); m.setCenter(shift(lat, lng, div.clientHeight * 0.18)); },
      popup(lat, lng, e, above) {
        const box = card.show(e);
        requestAnimationFrame(() => { const pt = proj().fromCoordToOffset(at(lat, lng)), need = box.offsetTop + box.offsetHeight + above + 16 - pt.y;
          if (need > 0) { const c = m.getCenter(); m.panTo(shift(c.lat(), c.lng(), need)); } });
      },
      onZoom(fn) { n.Event.addListener(m, 'zoom_changed', () => setTimeout(fn, 0)); },
      center(lat, lng, lv) { m.setZoom(zoom(lv), false); m.setCenter(at(lat, lng)); },
      me(lat, lng) {
        if (!meDot) { const d = document.createElement('div'); d.className = 'medot'; meDot = new n.Marker({ position: at(lat, lng), map: m, zIndex: 30000, clickable: false, icon: { content: d, anchor: new n.Point(9, 9) } }); }
        else meDot.setPosition(at(lat, lng));
      },
    };
  }
  // 카카오맵이 5초 안에 안 뜨면 오픈스트리트맵으로
  const ready =window.kakao?.maps && await Promise.race([new Promise(r => kakao.maps.load(() => r(true))), new Promise(r => setTimeout(() => r(false), 5000))]);
  if (ready) {
    const k = kakao.maps, m = new k.Map(div, { center: new k.LatLng(37.55, 126.98), level: 8 });
    m.addControl(new k.ZoomControl(), k.ControlPosition.RIGHT);
    let items = [], meDot = null;
    const at = (lat, lng) => new k.LatLng(lat, lng);
    k.event.addListener(m, 'click', card.close);
    addEventListener('resize', () => m.relayout());
    return {
      clear() { items.forEach(o => o.setMap(null)); items = []; },
      px(lat, lng) { const p = m.getProjection().containerPointFromCoords(at(lat, lng)); return { x: p.x, y: p.y }; },
      // 핀 아래 꼬리 끝이 그 자리에 오도록
      add(lat, lng, e, w, h, z, title, onClick) {
        const box = document.createElement('div'); box.style.cssText = `width:${w}px;height:${h}px;cursor:pointer`;
        box.title = title; box.setAttribute('role', 'button'); box.setAttribute('aria-label', title); box.tabIndex = 0;
        box.append(e); box.onclick = ev => { ev.stopPropagation(); onClick(); };
        box.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick(); } };
        const o = new k.CustomOverlay({ position: at(lat, lng), content: box, xAnchor: 0.5, yAnchor: 1, zIndex: z, clickable: true });
        o.setMap(m); items.push(o);
      },
      fit(pts, minLevel = 4) {
        if (!pts.length) return;
        const b = new k.LatLngBounds(); pts.forEach(([a, c]) => b.extend(at(a, c)));
        m.setBounds(b, 50, 40, 40, 40); if (m.getLevel() < minLevel) m.setLevel(minLevel);
      },
      // 핀을 카드 아래쪽 빈 곳 가운데로
      focus(lat, lng) {
        m.setLevel(3); m.setCenter(at(lat, lng));
        const pr = m.getProjection(), pt = pr.containerPointFromCoords(at(lat, lng));
        pt.y -= div.clientHeight * 0.18; m.setCenter(pr.coordsFromContainerPoint(pt));
      },
      popup(lat, lng, e, above) {
        const box = card.show(e);
        // 핀이 카드에 가리면 지도를 내려서 카드 밑으로
        requestAnimationFrame(() => { const pt = m.getProjection().containerPointFromCoords(at(lat, lng)), need = box.offsetTop + box.offsetHeight + above + 16 - pt.y; if (need > 0) m.panBy(0, -need); });
      },
      onZoom(fn) { k.event.addListener(m, 'zoom_changed', fn); },
      center(lat, lng, lv) { m.setLevel(lv); m.setCenter(at(lat, lng)); },
      // 내 위치 파란 점 (지우기와 상관없이 남음)
      me(lat, lng) {
        if (!meDot) { const d = document.createElement('div'); d.className = 'medot'; d.setAttribute('aria-label', '내 위치'); meDot = new k.CustomOverlay({ position: at(lat, lng), content: d, xAnchor: 0.5, yAnchor: 0.5, zIndex: 30000 }); meDot.setMap(m); }
        else meDot.setPosition(at(lat, lng));
      },
    };
  }
  // 카카오맵이 막히면(사이트 주소 미등록 등) 오픈스트리트맵을 불러서 쓴다
  if (!window.L) await new Promise((ok, no) => {
    const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = '/leaflet.css'; document.head.append(c);
    const s = document.createElement('script'); s.src = '/leaflet.js'; s.onload = ok; s.onerror = no; document.head.append(s);
  });
  const m = L.map(div, { zoomControl: false }).setView([37.55, 126.98], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
  const layer = L.layerGroup().addTo(m); let meDot = null; m.on('click', card.close);
  // 카카오 레벨(작을수록 가까움)을 Leaflet 확대 단계로
  const zoom = lv => 20 - lv;
  return {
    clear() { layer.clearLayers(); },
    px(lat, lng) { return m.latLngToLayerPoint([lat, lng]); },
    add(lat, lng, e, w, h, z, title, onClick) {
      L.marker([lat, lng], { title, alt: title, zIndexOffset: z, icon: L.divIcon({ html: e, iconSize: [w, h], iconAnchor: [w / 2, h], className: 'leaflet-div-icon' }) }).on('click', onClick).addTo(layer);
    },
    fit(pts, minLevel = 4) { if (pts.length) m.fitBounds(pts, { padding: [40, 40], maxZoom: zoom(minLevel) }); },
    focus(lat, lng) { m.setView([lat, lng], zoom(3), { animate: false }); m.panBy([0, -div.clientHeight * 0.18], { animate: false }); },
    popup(lat, lng, e, above) {
      const box = card.show(e);
      requestAnimationFrame(() => { const pt = m.latLngToContainerPoint([lat, lng]), need = box.offsetTop + box.offsetHeight + above + 16 - pt.y; if (need > 0) m.panBy([0, -need]); });
    },
    onZoom(fn) { m.on('zoomend', fn); },
    center(lat, lng, lv) { m.setView([lat, lng], zoom(lv)); },
    me(lat, lng) {
      if (!meDot) meDot = L.marker([lat, lng], { interactive: false, zIndexOffset: 30000, icon: L.divIcon({ html: '<div class="medot"></div>', iconSize: [18, 18], iconAnchor: [9, 9], className: 'leaflet-div-icon' }) }).addTo(m);
      else meDot.setLatLng([lat, lng]);
    },
  };
};
