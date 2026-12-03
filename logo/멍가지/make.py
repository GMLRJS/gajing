import subprocess,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
K='#33244A'
def svg(bg,b): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="{bg}"/>{b}</svg>'
def st(w=15): return f'stroke="{K}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"'
def ln(d,w=15): return f'<path d="{d}" fill="none" {st(w)}/>'
# 좌우가 안 맞는 울퉁불퉁한 몸
BODY='M-30 -270C70 -290 128 -215 138 -110C148 -15 226 40 232 165C238 300 130 352 5 350C-135 348 -222 290 -212 150C-205 45 -150 10 -142 -100C-134 -205 -105 -256 -30 -270Z'
CAP='M-150 -150C-160 -255 -80 -312 0 -306C88 -300 152 -240 146 -150L92 -196L52 -128L2 -192L-50 -124L-92 -186Z'
def dots(a=(-112,60),b=(118,74),r=15): return ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{K}"/>' for x,y in(a,b))
def gaji(face,limbs,col='#9466C4'):
    return f'{limbs}<path d="{BODY}" fill="{col}" {st()}/>{ln("M10 -300C6 -345 -14 -352 -22 -392",34)}<path d="M10 -300C6 -345 -14 -352 -22 -392" fill="none" stroke="#79B562" stroke-width="10" stroke-linecap="round"/><path d="{CAP}" fill="#79B562" {st()}/>{face}'
LEG=ln('M-70 340V425H-112')+ln('M72 340L78 425H38')
ARM=ln('M-200 130Q-250 165 -252 228')+ln('M222 140Q270 180 262 240')
F={
'blank':dots()+ln('M-24 122Q6 116 34 124',13),
'drool':dots((-118,66),(126,58),14)+f'<ellipse cx="2" cy="142" rx="30" ry="24" fill="{K}"/><path d="M22 154C18 190 12 212 26 220C42 220 38 190 32 152Z" fill="#A9DDF5" {st(8)}/>',
'apart':f'<circle cx="-110" cy="62" r="44" fill="#fff" {st(12)}/><circle cx="118" cy="66" r="38" fill="#fff" {st(12)}/><circle cx="-132" cy="54" r="12" fill="{K}"/><circle cx="136" cy="82" r="12" fill="{K}"/>'+ln('M-34 150Q-16 132 0 148T34 144',13),
'lost':dots((-96,72),(110,72),13)+ln('M-128 30L-92 20',11)+ln('M146 30L108 20',11)+ln('M-18 142Q6 124 30 142',13)}
S={}
face=dots((-112,62),(118,76),20)+ln('M-28 130Q6 123 38 132',16)
def wrap(bg,inner): return svg(bg,f'<g transform="translate(540 575) scale(1.06)">{inner}</g>')
BG='#F6E7B8'
def pinp(r,d): return f'M0 {d}L{-r*.88:.0f} {r*.48:.0f}A{r} {r} 0 1 1 {r*.88:.0f} {r*.48:.0f}Z'
def star(r):
    import math
    return '<polygon points="'+' '.join(f'{(r if i%2==0 else r*.48)*math.sin(i*math.pi/5):.1f},{-(r if i%2==0 else r*.48)*math.cos(i*math.pi/5):.1f}' for i in range(10))+'" fill="#FFD23F" stroke="#33244A" stroke-width="7" stroke-linejoin="round"/>'
PIN=f'<path d="{pinp(58,118)}" fill="#E5484D" {st(13)}/><circle r="20" fill="#fff"/>'
# 1 꼭지 대신 머리에 핀이 꽂힘
g=gaji(face,LEG+ARM).replace(ln("M10 -300C6 -345 -14 -352 -22 -392",34),'').replace('<path d="M10 -300C6 -345 -14 -352 -22 -392" fill="none" stroke="#79B562" stroke-width="10" stroke-linecap="round"/>','')
S['1_머리에핀']=wrap(BG,f'<g transform="translate(6 -395) rotate(9)">{PIN}</g>'+g)
# 2 배에 겹친 곳 배지
S['2_별배지']=wrap(BG,gaji(face,LEG+ARM)+f'<g transform="translate(8 240)"><path d="M0 -58A58 58 0 0 0 0 58Z" fill="#E5484D"/><path d="M0 -58A58 58 0 0 1 0 58Z" fill="#2F6FED"/><circle r="58" fill="none" {st(12)}/><circle r="38" fill="#fff"/>{star(28)}</g>')
# 3 손에 핀을 풍선처럼
S['3_핀풍선']=wrap(BG,gaji(face,LEG+ln('M-200 130Q-250 165 -252 228')+ln('M222 140Q270 120 290 70')+ln('M290 80Q318 0 300 -78',8))+f'<g transform="translate(296 -190)">{PIN}</g>')
# 4 배가 지도: 접힌 지도 앞치마
S['4_지도앞치마']=wrap(BG,gaji(face,LEG+ARM)+f'<g transform="translate(8 238)" {st(11)}><path d="M-105 -42L-35 -56V54L-105 66Z" fill="#fff"/><path d="M-35 -56L35 -42V66L-35 54Z" fill="#FFF0BF"/><path d="M35 -42L105 -56V54L35 66Z" fill="#fff"/><path d="M-78 32Q-40 -22 0 12T62 -4" fill="none" stroke="#E5484D" stroke-dasharray="1 20"/></g>')
ch='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
css='<meta charset=utf-8><style>body{margin:0;background:#fff;font:700 24px "Apple SD Gothic Neo"}svg{display:block}'
def shot(body,out,w,h):
    open('t.html','w').write(css+body)
    subprocess.run([ch,'--headless=new','--hide-scrollbars',f'--window-size={w},{h}',f'--screenshot={os.path.abspath(out)}','file://'+os.path.abspath('t.html')],capture_output=True,timeout=60)
for k,s in S.items(): open(k+'.svg','w').write(s); shot('svg{width:1080px;height:1080px}</style>'+s,k+'.png',1080,1080)
c='body{display:grid;grid-template-columns:repeat(2,500px)}div{padding:20px;text-align:center}.r{display:flex;gap:24px;align-items:center;justify-content:center;padding:0}span svg{border-radius:50%}p{margin:14px}</style>'
for k,s in S.items(): c+=f'<div><div class=r><span style="width:310px">{s}</span><span style="width:56px">{s}</span></div><p>{k.replace("_"," ")}</p></div>'
shot(c,'비교.png',1000,900); os.remove('t.html')
