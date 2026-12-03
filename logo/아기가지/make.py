import subprocess,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
K='#3B2350'
def svg(bg,b): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="{bg}"/>{b}</svg>'
BODY='M0 -235C120 -235 185 -165 215 -60C240 25 305 75 305 180C305 300 190 345 0 345C-190 345 -305 300 -305 180C-305 75 -240 25 -215 -60C-185 -165 -120 -235 0 -235Z'
CAP='M0 -285C120 -285 205 -225 226 -128C234 -88 214 -62 182 -66C150 -70 130 -88 112 -112C96 -66 52 -36 0 -36C-52 -36 -96 -66 -112 -112C-130 -88 -150 -70 -182 -66C-214 -62 -234 -88 -226 -128C-205 -225 -120 -285 0 -285Z'
def st(w=16): return f'stroke="{K}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"'
def eyes(k):
    o=''
    for s in(-1,1):
        x=s*128
        if k=='dot': o+=f'<ellipse cx="{x}" cy="118" rx="27" ry="33" fill="{K}"/><circle cx="{x+9}" cy="106" r="11" fill="#fff"/><circle cx="{x-9}" cy="132" r="6" fill="#fff"/>'
        elif k=='happy': o+=f'<path d="M{x-32} 130Q{x} 78 {x+32} 130" fill="none" {st(17)}/>'
        elif k=='wink': o+= f'<path d="M{x-30} 100L{x+24} 120L{x-30} 142" fill="none" {st(16)}/>' if s<0 else f'<path d="M{x+30} 100L{x-24} 120L{x+30} 142" fill="none" {st(16)}/>'
        elif k=='star':
            import math
            p=' '.join(f'{x+(42 if i%2==0 else 20)*math.sin(i*math.pi/5):.0f},{118-(42 if i%2==0 else 20)*math.cos(i*math.pi/5):.0f}' for i in range(10))
            o+=f'<polygon points="{p}" fill="#FFD84D" {st(10)}/>'
    return o
MOUTH={'w':f'<path d="M-36 148Q-18 178 0 150Q18 178 36 148" fill="none" {st(14)}/>','o':f'<path d="M-32 145Q0 138 32 145Q30 198 0 198Q-30 198 -32 145Z" fill="{K}" {st(10)}/><ellipse cx="0" cy="182" rx="16" ry="11" fill="#FF8FA0"/>'}
def gaji(eye='dot',mouth='w',arm='down',col='#A678DE',hi='#C9A8F2',back=''):
    feet=''.join(f'<ellipse cx="{x}" cy="348" rx="62" ry="38" fill="{col}" {st()}/>' for x in(-115,115))
    a={'down':''.join(f'<ellipse cx="{s*292}" cy="195" rx="38" ry="60" transform="rotate({s*-28} {s*292} 195)" fill="{col}" {st()}/>' for s in(-1,1)),
       'up':''.join(f'<ellipse cx="{s*312}" cy="75" rx="38" ry="64" transform="rotate({s*38} {s*312} 75)" fill="{col}" {st()}/>' for s in(-1,1)),'none':''}[arm]
    return f'{back}{feet}{a}<path d="{BODY}" fill="{col}" {st()}/><path d="M-246 175C-246 120 -222 80 -200 40" fill="none" stroke="{hi}" stroke-width="26" stroke-linecap="round"/><path d="M0 -275C-8 -325 12 -352 52 -358" fill="none" stroke="{K}" stroke-width="66" stroke-linecap="round"/><path d="M0 -275C-8 -325 12 -352 52 -358" fill="none" stroke="#5FAF62" stroke-width="36" stroke-linecap="round"/><path d="{CAP}" fill="#82CF7A" {st()}/><path d="M-128 -205Q-85 -242 -30 -248" fill="none" stroke="#B4E8A8" stroke-width="20" stroke-linecap="round"/>{eyes(eye)}{MOUTH[mouth]}<ellipse cx="-196" cy="182" rx="40" ry="25" fill="#FF9DB5"/><ellipse cx="196" cy="182" rx="40" ry="25" fill="#FF9DB5"/>'
S={}
S['1_멀뚱가지']=svg('#FFE7A3',f'<g transform="translate(540 545) scale(1.04)">{gaji()}</g>')
S['2_신난가지']=svg('#FFCBD9',f'<g transform="translate(540 550) rotate(-5) scale(1)">{gaji("happy","o","up")}</g>')
hands=''.join(f'<ellipse cx="{x}" cy="285" rx="42" ry="38" fill="#A678DE" {st()}/>' for x in(-168,168))
mp=f'<g transform="translate(0 285)" {st(13)}><path d="M-165 -48L-55 -72V66L-165 92Z" fill="#fff"/><path d="M-55 -72L55 -48V92L-55 66Z" fill="#FFE9A8"/><path d="M55 -48L165 -72V66L55 92Z" fill="#fff"/><path d="M-125 45Q-70 -20 0 25T112 -12" fill="none" stroke="#FF6B7D" stroke-dasharray="1 25"/></g>'
S['3_지도가지']=svg('#C6EBDD',f'<g transform="translate(540 535) scale(1)">{gaji("star","w","none")}{mp}{hands}</g>')
S['4_같이가지']=svg('#D3E4FF',f'<g transform="translate(345 585) rotate(-5) scale(.6)">{gaji("wink","w")}</g><g transform="translate(725 590) rotate(5) scale(.6)">{gaji("happy","o","down","#FFF3D6","#FFFFFF")}</g><path d="M540 360C505 322 472 296 490 264C506 238 534 246 540 268C546 246 574 238 590 264C608 296 575 322 540 360Z" fill="#FF8FA8" {st(12)}/>')
ch='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
css='<meta charset=utf-8><style>body{margin:0;background:#fff;font:700 24px "Apple SD Gothic Neo"}svg{display:block}'
def shot(body,out,w,h):
    open('t.html','w').write(css+body)
    subprocess.run([ch,'--headless=new','--hide-scrollbars',f'--window-size={w},{h}',f'--screenshot={os.path.abspath(out)}','file://'+os.path.abspath('t.html')],capture_output=True,timeout=60)
for k,s in S.items(): open(k+'.svg','w').write(s); shot('svg{width:1080px;height:1080px}</style>'+s,k+'.png',1080,1080)
c='body{display:grid;grid-template-columns:repeat(2,500px)}div{padding:20px;text-align:center}.r{display:flex;gap:24px;align-items:center;justify-content:center;padding:0}span svg{border-radius:50%}p{margin:14px}</style>'
for k,s in S.items(): c+=f'<div><div class=r><span style="width:310px">{s}</span><span style="width:56px">{s}</span></div><p>{k.replace("_"," ")}</p></div>'
shot(c,'비교.png',1000,900); os.remove('t.html')
