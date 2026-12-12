import { towers, units } from './campaign.js'
import { dist } from './battle.js'
const {min,max,sin,cos,PI}=Math
const TAU=PI*2

function disc(c,x,y,r,color) {
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,TAU)
  c.fill()
}

function line(c,a,b,width,color) {
  c.strokeStyle=color
  c.lineWidth=width
  c.beginPath()
  c.moveTo(...a)
  c.lineTo(...b)
  c.stroke()
}

function reach(view,{pad,range:r,valid,upgrade}) {
  const c=view.ctx
  const shade=valid?'#82ffcf':'#ff8b67'
  c.save()
  function ring(radius) {
    c.beginPath()
    for(let i=0;i<97;i++) {
      const t=TAU*i/96
      c.lineTo(...view.screen(pad.x+cos(t)*radius,.16,pad.z+sin(t)*radius))
    }
    c.closePath()
  }
  ring(r)
  c.strokeStyle=shade
  c.lineWidth=2
  c.stroke()
  if(upgrade) {
    c.setLineDash([6,5])
    ring(upgrade.range)
    c.strokeStyle='#ffe194'
    c.stroke()
    c.setLineDash([])
  }
  for(const path of view.b.roads) {
    c.beginPath()
    let drawing=false
    for(const p of path.samples) {
      if(dist(p,pad)>r) { drawing=false; continue }
      const point=view.screen(p.x,.17,p.z)
      if(!drawing) c.moveTo(...point)
      else c.lineTo(...point)
      drawing=true
    }
    c.lineWidth=9*view.zoom
    c.strokeStyle=shade+'ba'
    c.stroke()
    c.lineWidth=2
    c.strokeStyle='#fffdd9'
    c.stroke()
  }
  c.restore()
}

function plus(view,pad,hot,bad,chosen){
  const c=view.ctx, [x,y]=view.screen(pad.x,.34,pad.z)
  if(!hot && view.zoom>1.3 && view.b.pads.some(other=>{
    if(other.z<=pad.z || !other.tower) return false
    const [u,v]=view.screen(other.x,4.8,other.z)
    return v<y+12 && Math.abs(x-u)<view.screen(other.x+1.65,4.8,other.z)[0]-u
  })) return
  const r=min(59,view.screen(pad.x+1,.34,pad.z)[0]-x)
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  c.shadowColor='#392408d0'
  c.shadowOffsetY=2
  c.shadowBlur=3
  if(hot || chosen) {
    c.beginPath()
    c.ellipse(0,0,1.1,.83,0,0,TAU)
    c.lineWidth=.075
    c.strokeStyle=bad?'#ff8b67':hot?'#ffec92':'#fff6bb'
    c.stroke()
    c.fillStyle=bad?'#ef594961':'#f4b73452'
    c.fill()
  }
  if(bad) c.rotate(.7854)
  c.scale(hot?1.19:1,hot?1.19:1)
  c.beginPath()
  c.moveTo(-.127,-.449)
  for(let i=0;i<4;i++) {
    c.lineTo(.127,-.449)
    c.lineTo(.127,-.127)
    c.lineTo(.449,-.127)
    c.rotate(PI/2)
  }
  c.closePath()
  c.fillStyle=bad?'#ffb7a1':hot?'#fffad3':'#fff0bd'
  c.fill()
  c.lineWidth=.03
  c.strokeStyle='#6a502b'
  c.stroke()
  c.restore()
}

function signs(view) {
  const c=view.ctx
  for(const path of view.b.roads) {
    for(let i=2.2;i<path.length-1;i+=10.5) {
      const p=path.at(i), next=path.at(i+.2)
      const [x,y]=view.screen(p.x,.15,p.z),[nx,ny]=view.screen(next.x,.15,next.z)
      c.save()
      c.translate(x,y)
      c.rotate(Math.atan2(ny-y,nx-x))
      const q=min(2,(view.h/850)*view.zoom)
      c.scale(q,q)
      c.globalAlpha=.78+sin(view.b.time*3-i)*.18
      c.lineJoin='round'
      c.beginPath()
      for(const dx of [-5,4]) {
        c.moveTo(dx-4,-7); c.lineTo(dx+2,0); c.lineTo(dx-4,7)
      }
      c.strokeStyle='#90542bcc'; c.lineWidth=6
      c.stroke()
      c.strokeStyle='#ffedb4'; c.lineWidth=3.5
      c.stroke()
      c.restore()
    }
  }
}

function battleFx(view) {
  const {ctx:c,b}=view, scale=view.zoom*view.h/840
  const t=b.time
  for(const p of view.land.chimneys) {
    for(let i=0;i<7;i++) {
      const a=(t*.47+i/7)%1
      const [x,y]=view.screen(p.x+a*.75+sin(a*8+t)*.16,p.y+a*1.72,p.z)
      disc(c,x,y,(2.3+a*8)*scale,'rgba(249,242,219,'+(1-a)*.31+')')
    }
  }
  for(const shot of b.shots) {
    const {from,target,tower}=shot
    const a=(b.time-shot.time)/shot.flight
    const pos=u=>view.screen(from.x+(target.x-from.x)*u,from.y+((units[target.kind].horse?1.23:.68)-from.y)*u+sin(u*PI)*(shot.splash?1:.45),from.z+(target.z-from.z)*u)
    const p=pos(a)
    if(tower.kind==='archer') {
      line(c,pos(max(0,a-.53)),p,3.8*scale,'#fff29199')
      line(c,pos(max(0,a-.32)),p,2.9*scale,'#553c1b')
      line(c,pos(max(0,a-.19)),p,1.6*scale,'#fff5b4')
    }
    if(shot.splash) {
      line(c,pos(max(0,a-.18)),p,4*scale,'#fff0c490')
      disc(c,...p,5.3*scale,'#faca67')
      disc(c,...p,4*scale,'#27282d')
    }
  }
  let live=0
  for(const fx of view.fx) {
    const age=t-fx.t
    // Drop effects as soon as the last visible layer fades.
    if(age>1 || (fx.type!=='text' && age>=.61/.72)) continue
    if(fx.type==='impact' && age>=.22) continue
    if(fx.type==='fire' && fx.kind==='archer' && age>=1/6) continue
    view.fx[live++]=fx
    const [x,y]=view.screen(fx.x,fx.y,fx.z)
    c.save()
    if(fx.type==='text'){
      const size=min(23,max(14,15*scale))*(fx.bad?1.52:1)
      c.globalAlpha=min(1,(1-age)*3)
      c.font='800 '+size+'px "Manrope Variable", sans-serif'
      c.strokeStyle='#372718'
      c.lineWidth=3.3
      c.textAlign='center'
      c.fillStyle=fx.bad?'#ff8864':'#ffdc76'
      const dy=y-age*46
      c.strokeText(fx.text,x,dy);c.fillText(fx.text,x,dy)
    } else if(fx.type==='fire' && fx.kind==='archer') {
      c.globalAlpha=max(0,1-age*6)
      disc(c,x,y,4*scale,'#fff1c1')
    } else {
      const blast=fx.type==='blast', smoke=fx.type==='fire', dust=fx.type==='dust'
      const r=scale*(blast?41:dust?35:fx.kind==='cannon'?19:smoke?11:12)
      if(smoke && fx.kind==='rifle' && age<.19) {
        const to=view.screen(fx.to.x,units[fx.to.kind].horse?1.23:.68,fx.to.z)
        c.globalAlpha=1-age/.19
        line(c,[x,y],to,4*scale,'#ffb43095')
        line(c,[x,y],to,1.6*scale,'#fffcd9')
      }
      if(!dust && age<.22){
        c.globalAlpha=1-age/.22
        c.shadowBlur=r*.92
        c.shadowColor='#ff9f30'
        disc(c,x,y,r*.79,'#ff9b27ce')
        disc(c,x,y,r*.49,'#fff8cd')
        c.shadowBlur=0
        for(let i=0;i<9;i++){
          const a=i*TAU/9
          const point=m=>[x+cos(a)*r*m,y+sin(a)*r*m*.8]
          line(c,point(.45+age*3),point(.8+age*4),2*scale,'#ffe593')
        }
      }
      if(blast||dust||smoke) for(let j=0;j<8;j++){
        const a=j*2.39
        c.globalAlpha=max(0,.61-age*.72)
        disc(c,x+r*cos(a)*(.34+age),y+r*sin(a)*(.3+age*.71)-age*25*scale,r*(.17+.28*age),smoke?'#f7f4e3':dust?'#f6dfad':'#64534b')
      }
    }
    c.restore()
  }
  view.fx.length=live
  for(const e of b.enemies){
    if(e.hp<=0) continue
    const [x,y]=view.screen(e.x,units[e.kind].horse?2.29:1.63,e.z)
    const w=clampSize(scale*19,15,51)*(e.kind==='officer'?1.5:1)
    c.fillStyle='#32201b'
    c.fillRect(x-w/2-1,y-1,w+2,5)
    c.fillStyle=e.slow<1?'#7cebe7':e.kind==='officer'?'#ff9f37':'#f25e46'
    c.fillRect(x-w/2,y,w*(e.hp/e.max),3)
    if(e.slow<1) {
      for(const dx of [-3,2]) {
        line(c,[x+dx-2,y-6],[x+dx,y-3],1.6,'#89fffb')
        line(c,[x+dx+2,y-6],[x+dx,y-3],1.6,'#89fffb')
      }
    }
  }
}
const clampSize=(v,a,b)=>min(b,max(a,v))

export function draw(view,{selected,hover,kind,inspect,showUpgrade}) {
  const b=view.b, pad=selected || (view.zoom<1.78||kind ? hover : null)
  const key=pad?.tower?.kind || inspect || kind
  const valid=!!pad?.tower || (!b.paused && (!key || towers[key].price<=b.gold))
  const levels=key && towers[key].levels
  const coverage=pad && levels && {
    pad,valid,range:levels[pad.tower?.level||0].range,
    upgrade:showUpgrade && !pad.tower?.level && levels[1],
  }
  view.render(coverage)
  if(b.state==='ready' && !pad) signs(view)
  if(coverage) reach(view,coverage)
  for(const p of b.pads) {
    if(!p.tower) plus(view,p,p===pad,!!key&&!valid&&!pad?.tower&&p===pad,!!kind && !pad?.tower)
    else if(p.tower.level || p===pad) {
      const [x,y]=view.screen(p.x,.28,p.z+.99)
      const c=view.ctx
      const w=p.tower.level ? 13:8
      c.fillStyle='#24302a'
      c.fillRect(x-w,y-5,w*2,11)
      for(const dx of p.tower.level ? [-5,5] : [0]) {
        line(c,[x+dx-3,y+2],[x+dx,y-1],2,'#ffdc8d')
        line(c,[x+dx+3,y+2],[x+dx,y-1],2,'#ffdc8d')
      }
    }
  }
  battleFx(view)
}
