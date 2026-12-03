# 프사 가징 그림체로 서비스 장면 그림. python3 make.py → svg·png
import subprocess, os, math
os.chdir(os.path.dirname(os.path.abspath(__file__)))
K, BG, P, G = '#33244A', '#F3E6BB', '#9466C4', '#79B562'
CORAL, GOLD, PINK, SKY = '#D97B5F', '#E8C15A', '#E99AA8', '#A9D3EE'
def st(w=13): return f'stroke="{K}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"'
def ln(d, w=13, c=K): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"/>'
def fill(d, c, w=13): return f'<path d="{d}" fill="{c}" {st(w)}/>'

# 프사 그대로 (1080 캔버스 좌표, 몸 가운데 ≈ 540,640)
BODY = 'M408 400C395 470 400 520 375 580C350 640 325 680 325 760C325 870 420 912 545 912C680 912 760 860 760 750C760 650 700 590 680 520C665 470 668 440 658 400Z'
CAP = 'M388 415C378 320 450 266 532 268C618 270 685 325 680 415L625 372L587 442L537 377L485 447L445 382Z'
STEM = 'M547 268C540 232 516 212 512 180'
ARMS = ['M325 700Q290 735 288 790', 'M763 708Q795 740 792 800']
LEGS = ['M466 908V982H424', 'M604 910L612 982H572']
dot = lambda x, y, r=14: f'<circle cx="{x}" cy="{y}" r="{r}" fill="{K}"/>'
FACE = {
  'none': '',
  'blank': dot(425, 623) + dot(651, 637) + ln('M510 686Q540 680 570 688', 12),
  'happy': ln('M403 630Q425 604 447 630', 12) + ln('M629 644Q651 618 673 644', 12) + ln('M502 680Q540 716 578 682', 12)
           + f'<ellipse cx="392" cy="672" rx="26" ry="15" fill="{PINK}"/><ellipse cx="690" cy="688" rx="26" ry="15" fill="{PINK}"/>',
  'wow': dot(425, 618, 16) + dot(651, 632, 16) + f'<ellipse cx="540" cy="694" rx="20" ry="24" fill="{K}"/>',
  'sleep': ln('M403 626Q425 640 447 626', 12) + ln('M629 640Q651 654 673 640', 12) + ln('M524 690Q540 682 556 690', 11),
  'lost': dot(430, 628, 12) + dot(646, 640, 12) + ln('M398 585L446 574', 10) + ln('M680 590L632 582', 10) + ln('M505 694Q522 680 540 694T575 692', 11),
  'drool': dot(425, 615, 15) + dot(651, 629, 15) + f'<ellipse cx="540" cy="690" rx="24" ry="20" fill="{K}"/><path d="M556 700C552 738 548 758 562 766C578 766 574 738 566 698Z" fill="{SKY}" {st(8)}/>',
  'full': ln('M403 626Q425 640 447 626', 12) + ln('M629 640Q651 654 673 640', 12) + ln('M502 680Q540 716 578 682', 12)
           + f'<ellipse cx="392" cy="672" rx="26" ry="15" fill="{PINK}"/><ellipse cx="690" cy="688" rx="26" ry="15" fill="{PINK}"/>',
}
def gaji(x=540, y=640, s=1, face='blank', arms=None, col=P, flip=False, extra='', front=(), mid=''):
    a = ARMS if arms is None else arms
    under = f'<path d="M410 420Q416 330 535 322Q654 330 658 420Z" fill="{col}"/>'  # 캡 톱니 사이 빈틈 메움
    body = ''.join(ln(d) for d in a + LEGS) + fill(BODY, col) + under + ln(STEM, 30) + ln(STEM, 12, G) + fill(CAP, G) + mid + FACE[face] + extra + ''.join(ln(d) for d in front)
    fx = -s if flip else s
    return f'<g transform="translate({x} {y}) scale({fx} {s}) translate(-540 -640)">{body}</g>'
def pin(x, y, r=46, c=CORAL, rot=0):  # 꼬리 끝이 (x,y)
    d = f'M0 0L{-r*.88:.0f} {-r*1.52:.0f}A{r} {r} 0 1 1 {r*.88:.0f} {-r*1.52:.0f}Z'
    return f'<g transform="translate({x} {y}) rotate({rot})">{fill(d, c, 11)}<circle cy="{-r*2:.0f}" r="{r*.36:.0f}" fill="#fff"/></g>'
def star(x, y, r, c=GOLD):
    pts = ' '.join(f'{x+(r if i%2==0 else r*.48)*math.sin(i*math.pi/5):.1f},{y-(r if i%2==0 else r*.48)*math.cos(i*math.pi/5):.1f}' for i in range(10))
    return f'<polygon points="{pts}" fill="{c}" {st(10)}/>'
def spark(x, y, r=22): return ""  # 반짝이(+) 안 씀
def txt(x, y, t, size=64, c=K, rot=0): return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="900" fill="{c}" text-anchor="middle" transform="rotate({rot} {x} {y})" font-family="Apple SD Gothic Neo">{t}</text>'
def mapsheet(x, y, w, h, flipped=False):  # 세 번 접힌 지도
    t = w / 3
    p = [f'M{x} {y+18}L{x+t} {y}V{y+h}L{x} {y+h+18}Z', f'M{x+t} {y}L{x+2*t} {y+18}V{y+h+18}L{x+t} {y+h}Z', f'M{x+2*t} {y+18}L{x+w} {y}V{y+h}L{x+2*t} {y+h+18}Z']
    out = ''.join(fill(d, c, 11) for d, c in zip(p, ['#fffdf7', '#F7E8C2', '#fffdf7']))
    road = f'M{x+30} {y+h*.7}Q{x+w*.35} {y+h*.15} {x+w*.55} {y+h*.55}T{x+w-30} {y+h*.3}'
    return out + f'<path d="{road}" fill="none" stroke="{CORAL}" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 22"/>'
def phone(x, y, rot=0, w=170, h=290, inner=''):
    return (f'<g transform="translate({x} {y}) rotate({rot})"><rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="30" fill="{K}"/>'
            f'<rect x="{-w/2+12}" y="{-h/2+30}" width="{w-24}" height="{h-60}" rx="10" fill="#fffdf7"/>{inner}</g>')
def plane(x, y, s=1, rot=-18):
    return (f'<g transform="translate({x} {y}) rotate({rot}) scale({s})">{fill("M-70 10L80 -40L-10 50Z", "#fff", 10)}{fill("M-10 50L80 -40L5 20Z", "#E4DAF0", 10)}{ln("M-10 50L0 22", 9)}</g>')

S = {}
# 1 릴스를 DM으로 쓩: 폰 들고 종이비행기 날림
# 폰 화면: 재생 버튼 대신 음식 사진 + 하트·공유 아이콘 (유튜브처럼 안 보이게)
play = (f'<rect x="-55" y="-80" width="110" height="110" rx="10" fill="#F6D9C9"/>'
        + ln('M4 -12L36 -62M16 -12L46 -56', 6) + f'<path d="M-42 -12H42A42 32 0 0 1 -42 -12Z" fill="#fff" {st(7)}/>' + f'<path d="M-30 -12Q-20 -22 -10 -12T10 -12T30 -12" fill="none" stroke="#E8C15A" stroke-width="7" stroke-linecap="round"/>'
        + '<g transform="translate(-55 58) scale(.7) translate(55 -58)">'  # 아이콘 셋: 같은 높이·같은 간격, 사진 왼쪽 끝에 맞춤
        + f'<path d="M-43 68C-60 57 -55 41 -43 49C-31 41 -26 57 -43 68Z" fill="none" {st(6)}/>'
        + f'<path d="M-15 64A12.5 12.5 0 1 1 -9 69L-19 71Z" fill="none" {st(6)}/>'
        + f'<path d="M12 48L38 46L29 70L24 59Z" fill="none" {st(6)}/>' + '</g>')
S['1_릴스공유'] = (gaji(470, 650, .95, 'happy', ['M325 700Q290 735 288 790', 'M763 700Q830 690 850 610'])
  + phone(865, 520, 12, 150, 250, play)
  + f'<path d="M820 380Q760 300 700 250T560 150" fill="none" stroke="{K}" stroke-width="8" stroke-linecap="round" stroke-dasharray="4 26"/>'
  + plane(500, 140, 1.15, -30) + spark(250, 260) + spark(930, 820, 18))
# 2 핀 꽂기: 지도 위에서 큰 핀을 꽂는 중
S['2_핀꽂기'] = (mapsheet(120, 800, 840, 170) + pin(300, 905, 26) + pin(820, 880, 26, '#6A93C9')
  + pin(745, 760, 78, CORAL, 8) + gaji(470, 600, .9, 'blank', ['M325 700Q290 735 288 790', 'M763 690Q800 640 790 590']) + spark(880, 330))
# 3 같이가징: 친구 가지 둘이랑, 겹친 곳 ★
S['3_같이가징'] = (gaji(270, 670, .7, 'happy', None, '#B593DE') + gaji(810, 670, .7, 'happy', None, '#7C52AE', True)
  + gaji(540, 640, .82, 'wow') + star(540, 205, 70) + spark(380, 210) + spark(700, 190, 18))
# 4 확정 쾅: 도장 찍음
stamp = f'<g transform="translate(790 820) rotate(-12)"><circle r="120" fill="none" stroke="#8357B8" stroke-width="14"/><circle r="96" fill="none" stroke="#8357B8" stroke-width="5"/>{txt(0, 26, "확정", 76, "#8357B8")}</g>'
S['4_확정'] = (f'<rect x="620" y="660" width="340" height="320" rx="18" fill="#fffdf7" {st(11)}/>' + stamp
  + f'<g transform="translate(745 520) rotate(-8)"><rect x="-40" y="-110" width="80" height="120" rx="34" fill="#C9A06A" {st(11)}/><rect x="-80" y="0" width="160" height="58" rx="12" fill="#8357B8" {st(11)}/></g>'
  + gaji(400, 640, .9, 'blank', ['M325 700Q290 735 288 790', 'M763 690Q840 640 905 575'])
  + ln('M880 640L920 670M900 600L950 605', 10))
# 5 길은 모름: 지도 거꾸로 들고 멍
qm = txt(780, 300, '?', 130) + txt(870, 230, '?', 80) + txt(300, 260, '?', 90)
S['5_길은모름'] = (gaji(540, 690, .9, 'lost', ['M325 700Q300 640 360 600', 'M763 700Q790 640 730 600'])
  + f'<g transform="translate(545 640) rotate(180)">{mapsheet(-210, -95, 420, 190)}</g>' + qm)
# 6 오늘 30개 다 씀: 자는 가징
S['6_쉬는가징'] = (gaji(520, 650, .9, 'sleep')
  + txt(820, 330, 'Z', 110) + txt(900, 230, 'z', 76) + txt(950, 160, 'z', 52)
  + f'<path d="M220 200A70 70 0 1 0 300 300A55 55 0 1 1 220 200Z" fill="{GOLD}" {st(10)}/>')
# 7 배부름: 누워서 배 빵빵 (몸만 눕히고 얼굴은 똑바로)
belly = (f'<ellipse cx="760" cy="720" rx="70" ry="125" fill="{P}" {st()}/><ellipse cx="715" cy="720" rx="62" ry="113" fill="{P}"/>'
         + ln('M800 680Q812 720 800 760', 9, '#B593DE'))
empty = f'<path d="M850 905H1010A80 58 0 0 1 850 905Z" fill="#fffdf7" {st(11)}/>' + ln('M880 905L990 850', 10) + ln('M902 905L1008 858', 10)
face7 = (ln('M378 700Q394 712 410 700', 11) + ln('M432 668Q443 677 456 662', 10)  # 옆얼굴: 하늘 보는 눈 하나 + 위쪽 가장자리 입
         + f'<ellipse cx="396" cy="730" rx="20" ry="11" fill="{PINK}"/>')
S['7_배부름'] = (ln('M60 962H1020', 11) + empty
  + '<g transform="rotate(-8 640 958)"><g transform="translate(0 135) rotate(-90 540 640)">' + gaji(540, 640, .85, 'none', [], mid=belly) + '</g>' + face7 + ln('M460 780Q530 850 605 772') + '</g>'
  + ln('M760 905Q780 925 772 950', 9) + ln('M795 890Q820 915 810 945', 9)  # 뒤뚱
  + txt(250, 560, '꺼억', 58, K, -10) + spark(420, 380) + spark(860, 420, 18))

# 8 릴스 보다 침 고임: 저장각
heart = lambda x, y, r: f'<path d="M{x} {y+r*.9}C{x-r*1.4} {y} {x-r*.9} {y-r*1.1} {x} {y-r*.35}C{x+r*.9} {y-r*1.1} {x+r*1.4} {y} {x} {y+r*.9}Z" fill="{CORAL}" {st(9)}/>'
S['8_저장각'] = (gaji(540, 640, .9, 'drool', [], front=['M345 720Q380 840 440 880', 'M745 728Q710 840 640 880'])
  + phone(540, 870, 0, 190, 120, f'<rect x="-75" y="-30" width="150" height="60" rx="8" fill="#F6D9C9"/><path d="M-28 -6H28A28 22 0 0 1 -28 -6Z" fill="#fff" {st(6)}/>') + heart(250, 300, 40) + heart(830, 250, 30) + heart(900, 420, 22))
# 9 안녕: 손 흔들기 (첫 화·소개용)
S['9_안녕'] = (gaji(540, 650, .92, 'happy', ['M325 700Q290 735 288 790', 'M763 690Q850 640 860 520'])
  + ln('M900 470Q930 500 925 545', 10) + ln('M935 430Q975 480 965 545', 10) + spark(230, 280) + spark(820, 860, 18))

ch = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
def svg(b): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="{BG}"/>{b}</svg>'
def shot(body, out, w, h):
    open('t.html', 'w').write('<meta charset=utf-8><style>body{margin:0;background:#fff;font:700 24px "Apple SD Gothic Neo"}svg{display:block}' + body)
    subprocess.run([ch, '--headless=new', '--hide-scrollbars', f'--window-size={w},{h}', f'--screenshot={os.path.abspath(out)}', 'file://' + os.path.abspath('t.html')], capture_output=True, timeout=60)
for k, b in S.items():
    s = svg(b); open(k + '.svg', 'w').write(s); shot('svg{width:1080px;height:1080px}</style>' + s, k + '.png', 1080, 1080)
c = 'div{display:inline-block;width:320px;margin:8px;text-align:center}svg{width:320px;height:320px}</style>'
for k, b in S.items(): c += f'<div>{svg(b)}<p>{k.replace("_", " ")}</p></div>'
shot(c, '모아보기.png', 1020, 1250); os.remove('t.html')
