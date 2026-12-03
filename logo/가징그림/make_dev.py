# 노트북 하는 가징 + 깡통 AI + 말풍선. python3 make_dev.py
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make.py')).read()
exec(src.split('S = {}')[0])  # 그림체·도우미 함수만 가져옴
exec('ch=' + src.split('ch =')[1].split('\n')[0]); exec('def svg' + src.split('def svg')[1].split('for k, b')[0])
GREY, GREY2 = '#C9CED6', '#AEB5C0'
def bubble(x, y, w, h, tx, ty, text, size=52):  # (x,y) 왼쪽 위, (tx,ty) 꼬리 끝
    cx = x + w / 2
    tail = f'M{cx-34} {y+h-2}L{tx} {ty}L{cx+30} {y+h-2}Z'
    return (fill(f'M{x+40} {y}H{x+w-40}Q{x+w} {y} {x+w} {y+40}V{y+h-40}Q{x+w} {y+h} {x+w-40} {y+h}H{x+40}Q{x} {y+h} {x} {y+h-40}V{y+40}Q{x} {y} {x+40} {y}Z', '#fffdf7', 11)
            + fill(tail, '#fffdf7', 11) + f'<path d="M{cx-27} {y+h-8}H{cx+23}" stroke="#fffdf7" stroke-width="16"/>'
            + (txt(cx, y + h / 2 + size * .36, text, size) if text else ''))
def robot(x, y):  # 깡통 AI, (x,y)=몸통 가운데 아래
    b = (ln(f'M{x-45} {y}V{y+70}H{x-80}') + ln(f'M{x+45} {y}V{y+70}H{x+80}')  # 다리
         + ln(f'M{x-95} {y-200}Q{x-160} {y-150} {x-150} {y-80}') + ln(f'M{x+95} {y-200}Q{x+150} {y-250} {x+175} {y-310}')  # 팔 (오른팔 번쩍)
         + fill(f'M{x-95} {y-280}V{y-20}A95 26 0 0 0 {x+95} {y-20}V{y-280}Z', GREY)  # 깡통 몸
         + f'<ellipse cx="{x}" cy="{y-280}" rx="95" ry="26" fill="{GREY2}" {st(11)}/>'
         + ln(f'M{x-95} {y-160}A95 26 0 0 0 {x+95} {y-160}', 8, '#8C94A1') + ln(f'M{x-95} {y-120}A95 26 0 0 0 {x+95} {y-120}', 8, '#8C94A1')
         + fill(f'M{x-70} {y-470}V{y-330}A70 20 0 0 0 {x+70} {y-330}V{y-470}Z', GREY)  # 깡통 머리
         + f'<ellipse cx="{x}" cy="{y-470}" rx="70" ry="20" fill="{GREY2}" {st(11)}/>'
         + ln(f'M{x} {y-490}V{y-560}', 10) + f'<circle cx="{x}" cy="{y-575}" r="18" fill="{CORAL}" {st(9)}/>'  # 안테나
         + ln(f'M{x-12} {y-330}V{y-306}M{x+12} {y-330}V{y-306}', 12)  # 목
         + f'<rect x="{x-46}" y="{y-430}" width="30" height="30" rx="6" fill="{SKY}" {st(8)}/><rect x="{x+16}" y="{y-430}" width="30" height="30" rx="6" fill="{SKY}" {st(8)}/>'
         + ln(f'M{x-28} {y-372}H{x+28}', 9) + ln(f'M{x-14} {y-380}V{y-364}M{x} {y-380}V{y-364}M{x+14} {y-380}V{y-364}', 6)  # 입 그릴
         + f'<rect x="{x-40}" y="{y-235}" width="80" height="50" rx="8" fill="{K}"/>' + ln(f'M{x-24} {y-210}L{x-12} {y-200}L{x+20} {y-222}', 7, G))  # 가슴 화면
    return b
laptop = (fill('M150 905H600L575 885H175Z', '#BFB8CF', 11)  # 받침
          + fill('M205 885L235 680H520L550 885Z', '#D9D3E6', 11)  # 뚜껑 뒷면
          + f'<g transform="translate(378 785) scale(.12) translate(-540 -640)">{fill(CAP, G, 60)}</g>')  # 뚜껑 가지 꼭지 로고
def scene(t1, t2):
    return (ln('M60 905H1020', 11)
      + gaji(380, 610, .78, 'blank', [], front=['M330 720Q350 800 430 830', 'M752 720Q735 800 650 830'])
      + laptop + robot(810, 830)
      + bubble(80, 70, 470, 150, 300, 300, t1) + bubble(580, 80, 420, 130, 735, 270, t2, 46))
S = {'10_개발중': scene('1000명 모으자', '코드 짜는 중'), '10_개발중_빈말풍선': scene('', '')}
for k, b in S.items():
    s = svg(b); open(k + '.svg', 'w').write(s)
    open('t.html', 'w').write('<meta charset=utf-8><style>body{margin:0}svg{display:block;width:1080px;height:1080px}</style>' + s)
    subprocess.run([ch, '--headless=new', '--hide-scrollbars', '--window-size=1080,1080', f'--screenshot={os.path.abspath(k + ".png")}', 'file://' + os.path.abspath('t.html')], capture_output=True, timeout=60)
os.remove('t.html')
