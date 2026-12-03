import math,subprocess,os
R,B,Y,N='#E5484D','#2F6FED','#FFC53D','#1C2340'
def pin(cx,cy,r,d):
    y=r*r/d; x=r*math.sqrt(1-(r/d)**2)
    return f'M{cx} {cy+d}L{cx-x:.1f} {cy+y:.1f}A{r} {r} 0 1 1 {cx+x:.1f} {cy+y:.1f}Z'
def star(cx,cy,r,f=Y):
    p=' '.join(f'{cx+(r if i%2==0 else r*.48)*math.sin(i*math.pi/5):.1f},{cy-(r if i%2==0 else r*.48)*math.cos(i*math.pi/5):.1f}' for i in range(10))
    return f'<polygon points="{p}" fill="{f}" stroke="{f}" stroke-width="{r*.16}" stroke-linejoin="round"/>'
def svg(bg,body): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080"><rect width="1080" height="1080" fill="{bg}"/>{body}</svg>'
a,b=pin(415,450,215,430),pin(665,450,215,430)
L={}
L['A']=svg('#FFF6E5',f'<defs><clipPath id="c"><path d="{a}"/></clipPath></defs><path d="{a}" fill="{R}"/><path d="{b}" fill="{B}"/><path d="{b}" fill="{Y}" clip-path="url(#c)"/>'+star(540,445,58,'#fff'))
p=pin(540,445,285,500)
L['B']=svg(N,f'<defs><clipPath id="p"><path d="{p}"/></clipPath></defs><g clip-path="url(#p)"><rect width="540" height="1080" fill="{R}"/><rect x="540" width="540" height="1080" fill="{B}"/></g><circle cx="540" cy="445" r="172" fill="#fff"/>'+star(540,453,112))
L['C']=svg(B,f'<path d="M300 270H780A110 110 0 0 1 890 380V610A110 110 0 0 1 780 720H630L540 850L450 720H300A110 110 0 0 1 190 610V380A110 110 0 0 1 300 270Z" fill="#fff"/><path d="M330 590C410 400 490 400 540 500S670 600 735 430" fill="none" stroke="{N}" stroke-width="22" stroke-linecap="round" stroke-dasharray="1 46"/><circle cx="330" cy="590" r="46" fill="{R}"/>'+star(745,420,78))
L['D']=svg(Y,f'<path fill="{N}" fill-rule="evenodd" d="M390 215H690A90 90 0 0 1 780 305V545A90 90 0 0 1 690 635H632L540 790L448 635H390A90 90 0 0 1 300 545V305A90 90 0 0 1 390 215ZM430 325A20 20 0 0 0 410 345V505A20 20 0 0 0 430 525H650A20 20 0 0 0 670 505V345A20 20 0 0 0 650 325Z"/><rect x="225" y="770" width="630" height="100" rx="50" fill="{N}"/>'+star(540,430,68,R))
ch='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
def shot(src,out,w,h): subprocess.run([ch,'--headless=new','--hide-scrollbars','--disable-gpu',f'--window-size={w},{h}',f'--screenshot={os.path.abspath(out)}','file://'+os.path.abspath(src)],capture_output=True,timeout=60)
for k,s in L.items():
    open(f'{k}.svg','w').write(s); shot(f'{k}.svg',f'{k}.png',1080,1080)
h='<meta charset=utf-8><style>body{margin:0;background:#fff;font:700 26px "Apple SD Gothic Neo";display:grid;grid-template-columns:1fr 1fr;width:1000px}div{padding:30px;text-align:center}img{border-radius:50%;vertical-align:middle;margin:0 14px}</style>'
for k,n in zip('ABCD',['A 겹친 핀','B 반반 핀','C DM 여행길','D 모 글자 핀']): h+=f'<div><img src={k}.svg width=270><img src={k}.svg width=56><p>{n}</div>'
open('compare.html','w').write(h); shot('compare.html','비교.png',1000,820); os.remove('compare.html')
