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
S['1_멍']=svg('#F6E7B8',f'<g transform="translate(535 565) scale(.98)">{gaji(F["blank"],LEG+ARM)}</g>')
S['2_침']=svg('#CBE6D5',f'<g transform="translate(540 565) rotate(6) scale(.98)">{gaji(F["drool"],LEG+ARM)}</g>')
S['3_눈따로']=svg('#FFD3C2',f'<g transform="translate(535 565) rotate(-4) scale(.98)">{gaji(F["apart"],LEG+ln("M-200 130Q-280 120 -290 40")+ln("M222 140Q285 120 296 40"))}</g>')
mp=f'<g transform="translate(5 258) rotate(180)" {st(12)}><path d="M-125 -60L-42 -78V58L-125 78Z" fill="#fff"/><path d="M-42 -78L42 -60V78L-42 58Z" fill="#fff"/><path d="M42 -60L125 -78V58L42 78Z" fill="#fff"/><path d="M-78 -22l34 40M-44 -22l-34 40" transform="translate(140 0)" stroke="#E5615A" fill="none"/></g>'
S['4_지도거꾸로']=svg('#D2DFF3',f'<g transform="translate(535 565) scale(.98)">{gaji(F["lost"],LEG)}{mp}{ln("M-205 150Q-230 240 -125 262")}{ln("M228 150Q245 245 132 262")}</g>')
ch='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
css='<meta charset=utf-8><style>body{margin:0;background:#fff;font:700 24px "Apple SD Gothic Neo"}svg{display:block}'
def shot(body,out,w,h):
    open('t.html','w').write(css+body)
    subprocess.run([ch,'--headless=new','--hide-scrollbars',f'--window-size={w},{h}',f'--screenshot={os.path.abspath(out)}','file://'+os.path.abspath('t.html')],capture_output=True,timeout=60)
for k,s in S.items(): open(k+'.svg','w').write(s); shot('svg{width:1080px;height:1080px}</style>'+s,k+'.png',1080,1080)
c='body{display:grid;grid-template-columns:repeat(2,500px)}div{padding:20px;text-align:center}.r{display:flex;gap:24px;align-items:center;justify-content:center;padding:0}span svg{border-radius:50%}p{margin:14px}</style>'
for k,s in S.items(): c+=f'<div><div class=r><span style="width:310px">{s}</span><span style="width:56px">{s}</span></div><p>{k.replace("_"," ")}</p></div>'
shot(c,'비교.png',1000,900); os.remove('t.html')
