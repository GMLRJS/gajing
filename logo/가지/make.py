import subprocess,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
K='#2A1838'
def svg(bg,b): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="{bg}"/>{b}</svg>'
BODY='M0 -250C95 -250 135 -175 150 -70C165 25 215 70 215 170C215 290 120 355 0 355C-120 355 -215 290 -215 170C-215 70 -165 25 -150 -70C-135 -175 -95 -250 0 -250Z'
CAP='M-128 -190C-118 -262 -62 -292 0 -292C62 -292 118 -262 128 -190C142 -158 140 -122 126 -92C98 -112 78 -134 64 -160C50 -120 26 -92 0 -72C-26 -92 -50 -120 -64 -160C-78 -134 -98 -112 -126 -92C-140 -122 -142 -158 -128 -190Z'
def gaji(col='#7B3FA8',hi='#A36BCB',eye='open',mouth='smile'):
    e=''.join(f'<ellipse cx="{x}" cy="88" rx="25" ry="32" fill="{K}"/><circle cx="{x+8}" cy="76" r="9" fill="#fff"/>' for x in(-74,74)) if eye=='open' else ''.join(f'<path d="M{x-28} 96q28 -38 56 0" fill="none" stroke="{K}" stroke-width="15" stroke-linecap="round"/>' for x in(-74,74))
    m='<path d="M-30 132Q0 196 30 132Z" fill="#2A1838" stroke="#2A1838" stroke-width="10" stroke-linejoin="round"/><path d="M-13 158q13 -12 26 0q-13 18 -26 0z" fill="#FF7F8E"/>' if mouth=='open' else f'<path d="M-24 134q24 28 48 0" fill="none" stroke="{K}" stroke-width="14" stroke-linecap="round"/>'
    return f'<path d="M-6 -275C-12 -318 4 -345 40 -362" fill="none" stroke="#3F8F4C" stroke-width="44" stroke-linecap="round"/><path d="{BODY}" fill="{col}"/><path d="M-158 130C-160 85 -134 48 -122 5" fill="none" stroke="{hi}" stroke-width="26" stroke-linecap="round"/><path d="{CAP}" fill="#55B264"/>{e}{m}<ellipse cx="-130" cy="146" rx="34" ry="22" fill="#FF8FA3" opacity=".85"/><ellipse cx="130" cy="146" rx="34" ry="22" fill="#FF8FA3" opacity=".85"/>'
def limb(d,w=34): return f'<path d="{d}" fill="none" stroke="{K}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
S={}
S['1_가지얼굴']=svg('#FFD95A',f'<g transform="translate(540 545) scale(1.17)">{gaji(mouth="open")}</g>')
mapp='<g transform="translate(0 235)" stroke="#2A1838" stroke-width="12" stroke-linejoin="round"><path d="M-165 -35L-55 -62V92L-165 120Z" fill="#fff"/><path d="M-55 -62L55 -35V120L-55 92Z" fill="#FFE9A8"/><path d="M55 -35L165 -62V92L55 120Z" fill="#fff"/><path d="M-125 70Q-70 0 0 50T100 5" fill="none" stroke="#FF5A4F" stroke-width="11" stroke-dasharray="1 24" stroke-linecap="round"/></g><circle cx="-168" cy="260" r="30" fill="#8F50BC"/><circle cx="168" cy="260" r="30" fill="#8F50BC"/>'
S['2_지도든가지']=svg('#BFE8D4',f'<g transform="translate(540 530)">{limb("M-75 335V425H-110")}{limb("M75 335V425H110")}{gaji()}{mapp}</g>')
S['3_신나게가지']=svg('#FFB199',f'<g transform="translate(540 515) rotate(8) scale(.92)"><rect x="-285" y="-35" width="180" height="280" rx="65" fill="#F0A020"/>{limb("M-80 330L-130 405L-225 400")}{limb("M85 330L130 400L115 470H165")}{limb("M195 120Q285 95 300 5")}{gaji(eye="happy",mouth="open")}<path d="M-138 -20Q-198 70 -178 235" fill="none" stroke="#F0A020" stroke-width="32" stroke-linecap="round"/></g>')
S['4_같이가지']=svg('#CFE3FF',f'<g transform="translate(385 570) rotate(-7) scale(.82)">{gaji(eye="happy")}</g><g transform="translate(700 590) rotate(7) scale(.78)">{gaji("#F6EFD9","#FFFFFF",mouth="open")}</g>')
ch='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
css='<meta charset=utf-8><style>body{margin:0;background:#fff;font:700 24px "Apple SD Gothic Neo"}svg{display:block}'
def shot(body,out,w,h):
    open('t.html','w').write(css+body)
    subprocess.run([ch,'--headless=new','--hide-scrollbars',f'--window-size={w},{h}',f'--screenshot={os.path.abspath(out)}','file://'+os.path.abspath('t.html')],capture_output=True,timeout=60)
for k,s in S.items(): open(k+'.svg','w').write(s); shot('svg{width:1080px;height:1080px}</style>'+s,k+'.png',1080,1080)
c='body{display:grid;grid-template-columns:repeat(2,500px)}div{padding:20px;text-align:center}.r{display:flex;gap:24px;align-items:center;justify-content:center;padding:0}span svg{border-radius:50%}p{margin:14px}</style>'
for k,s in S.items(): c+=f'<div><div class=r><span style="width:310px">{s}</span><span style="width:56px">{s}</span></div><p>{k.replace("_"," ")}</p></div>'
shot(c,'비교.png',1000,900); os.remove('t.html')
