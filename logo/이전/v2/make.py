import subprocess,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
K='#17150F'
def svg(bg,b): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080"><rect width="1080" height="1080" fill="{bg}"/>{b}</svg>'
S={}
S['1_갈']=svg('#FF5A1F',f'<text x="520" y="690" text-anchor="middle" font-family="BHS,Apple SD Gothic Neo" font-size="520" letter-spacing="-20" fill="#FFF8E8">갈?</text>')
# 걸어가는 지도: 접힌 3면 + 눈 + 걷는 다리
legs=f'<g fill="none" stroke="{K}" stroke-width="36" stroke-linecap="round" stroke-linejoin="round"><path d="M450 690L400 790L300 815"/><path d="M620 690L665 780L655 880"/></g><path d="M268 775q-32 26-18 66q14 22 40 6l42-40z" fill="{K}"/><path d="M630 862h105q30 0 30 34v10H630z" fill="{K}"/>'
mp=f'<g stroke="{K}" stroke-width="24" stroke-linejoin="round"><path d="M250 300L430 240V680L250 740Z" fill="#FFF8E8"/><path d="M430 240L640 310V750L430 680Z" fill="#FFD23F"/><path d="M640 310L830 245V685L640 750Z" fill="#FFF8E8"/></g><path d="M300 640C350 560 385 600 412 540" fill="none" stroke="#FF5A1F" stroke-width="20" stroke-linecap="round" stroke-dasharray="1 38"/><path d="M695 350l85 85M780 350l-85 85" transform="translate(0 10)" stroke="#FF5A1F" stroke-width="30" stroke-linecap="round"/>'
face=f'<ellipse cx="490" cy="440" rx="22" ry="34" fill="{K}"/><ellipse cx="585" cy="468" rx="22" ry="34" fill="{K}"/><path d="M500 540Q535 590 580 566" fill="none" stroke="{K}" stroke-width="20" stroke-linecap="round"/>'
S['2_걷는지도']=svg('#7CCBFF',legs+mp+face)
road='M300 270H700Q780 270 780 350V455Q780 540 700 540H380Q300 540 300 625V730Q300 810 380 810H780'
S['3_ㄹ길']=svg('#0E7A4F',f'<path d="{road}" fill="none" stroke="#FFF8E8" stroke-width="158" stroke-linecap="round" stroke-linejoin="round"/><path d="{road}" fill="none" stroke="#0E7A4F" stroke-width="18" stroke-dasharray="52 44"/><circle cx="780" cy="810" r="54" fill="#FF5A1F"/>')
ch='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
css='<meta charset=utf-8><style>@font-face{font-family:BHS;src:url(bhs.ttf)}body{margin:0;background:#fff;font:700 24px "Apple SD Gothic Neo"}svg{display:block}'
def shot(body,out,w,h):
    open('t.html','w').write(css+body)
    subprocess.run([ch,'--headless=new','--hide-scrollbars','--allow-file-access-from-files',f'--window-size={w},{h}','--virtual-time-budget=3000',f'--screenshot={os.path.abspath(out)}','file://'+os.path.abspath('t.html')],capture_output=True,timeout=60)
for k,s in S.items(): shot('svg{width:1080px;height:1080px}</style>'+s,k+'.png',1080,1080)
c='body{display:grid;grid-template-columns:repeat(3,400px)}div{padding:25px;text-align:center}.r{display:flex;gap:20px;align-items:center;justify-content:center;padding:0}span svg{border-radius:50%}</style>'
for k,s in S.items(): c+=f'<div><div class=r><span style="width:260px">{s}</span><span style="width:52px">{s}</span></div><p>{k.replace("_"," ")}</p></div>'
shot(c,'비교.png',1200,400); os.remove('t.html')
