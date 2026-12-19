import { towers, units, heroes } from './campaign.js'
import { dist, heroRange } from './battle.js'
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

function ring(view,center,radius) {
  const c=view.ctx
  c.beginPath()
  for(let i=0;i<96;i++) {
    const t=TAU*i/96
    c.lineTo(...view.screen(center.x+cos(t)*radius,.16,center.z+sin(t)*radius))
  }
  c.closePath()
}

function reach(view,{pad,range:r,valid,upgrade}) {
  const c=view.ctx
  const shade=valid?'#82ffcf':'#ff8b67'
  c.save()
  ring(view,pad,r)
  c.strokeStyle=shade
  c.lineWidth=2
  c.stroke()
  if(upgrade) {
    c.setLineDash([6,5])
    ring(view,pad,upgrade.range)
    c.strokeStyle='#ffe194'
    c.stroke()
    c.setLineDash([])
  }
  const others=view.b.pads.filter(p=>p!==pad && p.tower).map(p=>({
    pad:p, range:towers[p.tower.kind].levels[p.tower.level].range,
  }))
  const shared=new Path2D()
  for(const path of view.b.roads) {
    c.beginPath()
    let drawing=false,paired=false
    for(const p of path.samples) {
      if(dist(p,pad)>r) { drawing=paired=false; continue }
      const point=view.screen(p.x,.17,p.z)
      if(!drawing) c.moveTo(...point)
      else c.lineTo(...point)
      drawing=true
      const overlap=others.some(other=>dist(p,other.pad)<=other.range)
      if(overlap) {
        if(paired) shared.lineTo(...point)
        else shared.moveTo(...point)
      }
      paired=overlap
    }
    c.lineWidth=9*view.zoom
    c.strokeStyle=shade+'ba'
    c.stroke()
    c.lineWidth=2
    c.strokeStyle='#fffdd9'
    c.stroke()
  }
  if(others.length) {
    const scale=view.zoom
    c.lineWidth=12*scale
    c.strokeStyle='#ffe29a'
    c.stroke(shared)
    c.lineWidth=9*scale
    c.strokeStyle='#573e24'
    c.stroke(shared)
    c.setLineDash([6*scale,5*scale])
    c.strokeStyle='#ffda76'
    c.stroke(shared)
  }
  c.restore()
}

function heroMarkers(view,ui) {
  const {ctx:c,b}=view, h=b.hero, {color,cloth,skills}=heroes[h.kind]
  const ink='#102324', gold='#ffe19b'
  const point=(p,dy=0)=>{
    const {x,z}=view.position(p)
    return view.screen(x,view.land.heroY(x,z)+dy,z)
  }
  function outline(shade,width=2) {
    c.lineWidth=width+2.5
    c.strokeStyle=ink
    c.stroke()
    c.strokeStyle=shade
    c.lineWidth=width
    c.stroke()
  }
  function field(center,radius,preview=false) {
    ring(view,center,radius)
    c.fillStyle=color+(preview?'33':'17')
    c.fill()
    if(!preview) c.setLineDash([6,5])
    outline(color,1.8)
    c.setLineDash([])
  }
  function banner(x,y,size,remaining=1) {
    c.save()
    c.translate(x,y)
    c.scale(size,size)
    c.beginPath()
    c.moveTo(-13,-28);c.lineTo(13,-28);c.lineTo(12,-10);c.lineTo(0,-2);c.lineTo(-12,-10)
    c.closePath()
    c.fillStyle=cloth
    c.fill()
    outline(gold,1.6)
    c.fillStyle=color
    c.translate(0,-17)
    if(h.kind==='idris') {
      c.fillRect(-6,-2,12,8)
      c.fillRect(-3,-6,6,6)
      c.fillStyle=cloth
      c.fillRect(-1,2,2,4)
    } else {
      c.rotate(PI/4)
      if(h.kind==='leyla') {
        c.fillRect(-6,0,6,6)
        c.fillRect(0,-6,6,6)
      } else c.fillRect(-4.5,-4.5,9,9)
    }
    c.restore()
    if(remaining<1) line(c,[x-12*size,y-28*size],[x+(24*remaining-12)*size,y-28*size],3,color)
  }
  c.save()
  c.lineJoin='round'
  const size=clampSize(view.scale/32,.72,1.36)
  const aim=ui.aiming && ui.target
  const trail=aim && h.kind==='zelimkhan'
  const dest=trail ? aim : h.goal
  if(dist(h,dest)>.05) {
    const end=point(dest)
    c.setLineDash([5,4])
    line(c,point(h),end,4,ink+'aa')
    line(c,point(h),end,2,color)
    c.setLineDash([])
    c.beginPath()
    c.arc(...end,8*size,0,TAU)
    outline(color)
  }
  if(h.chime) {
    field(view.position(h),skills[0].range)
    for(const pad of b.pads) {
      if(!pad.tower || dist(h,pad)>skills[0].range) continue
      const [x,y]=view.badge(pad,1.25)
      disc(c,x,y,12,cloth)
      for(const d of [0,5]) {
        line(c,[x-6,y+d],[x,y+d-5],2.5,gold)
        line(c,[x,y+d-5],[x+6,y+d],2.5,gold)
      }
    }
  } else if(ui.inspectHero && !aim) field(view.position(h),heroRange,true)
  if(h.area) {
    const [x,y]=point(h.area)
    field(h.area,h.area.range)
    if(h.kind==='leyla') {
      for(const dx of [-16,16]) line(c,[x+dx,y],[x+dx,y-25],6,'#54311f')
      for(const dy of [-7,-18]) {
        line(c,[x-23,y+dy],[x+23,y+dy],8,ink)
        line(c,[x-22,y+dy],[x+22,y+dy],5,'#e1b478')
      }
    } else line(c,[x,y],[x,y-32],3,gold)
    banner(x,y-(h.kind==='leyla'?1:28),.76,h.areaTime/5)
  }
  for(const p of h.posts) banner(...point(p,1.47),size*.6,h.support/6)
  if(aim) {
    const range=skills[1].range||heroRange
    field(aim,range,true)
    disc(c,...point(aim),6,ink)
    disc(c,...point(aim),4,color)
    for(const e of b.enemies) if(dist(aim,e)<=range) {
      c.beginPath()
      c.arc(...point(e),12*size,0,TAU)
      outline(color)
    }
  }
  // In portrait the far post can be directly behind Leyla's banner.
  if(ui.previewWatch) {
    const r=clampSize(view.scale*.45,9,21)
    for(const post of b.watchPositions()) {
      const [x,y]=point(post)
      disc(c,x,y,r,'#163a32ed')
      c.setLineDash([r*.48,r*.24])
      outline('#99e9ca',1.8)
      c.setLineDash([])
      c.beginPath()
      c.moveTo(x,y-r*.56)
      c.lineTo(x+r*.49,y-r*.33)
      c.quadraticCurveTo(x+r*.48,y+r*.4,x,y+r*.6)
      c.quadraticCurveTo(x-r*.48,y+r*.4,x-r*.49,y-r*.33)
      c.closePath()
      c.fillStyle='#99e9ca'
      c.fill()
    }
  } else banner(...point(h,1.83),size,h.support?h.support/6:1)
  c.restore()
}

function plus(view,pad,hot,bad,chosen){
  const c=view.ctx, [x,y]=view.screen(pad.x,.34,pad.z)
  if(!hot && view.zoom>1.3 && view.b.pads.some(other=>{
    if(!other.tower || (view.vertical ? view.facing*(other.x-pad.x)<=0 : other.z<=pad.z)) return false
    const [u,v]=view.screen(other.x,4.8,other.z)
    return v<y+12 && Math.abs(x-u)<1.65*view.unit(other.x,4.8,other.z)
  })) return
  const r=clampSize(view.unit(pad.x,.34,pad.z),14,59)
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  if(view.painted && !hot && !chosen) {c.scale(.58,.58);c.globalAlpha=.78}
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
      const q=clampSize(view.scale/34,.57,2)
      c.scale(q,q)
      c.globalAlpha=.78+sin(view.time*3-i)*.18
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
  const {ctx:c,b}=view, scale=max(.55,view.scale/34)
  const t=view.time
  const targetPoint=e=>{
    const {x,z}=view.position(e)
    return view.screen(x,view.targetY(e),z)
  }
  if(!view.painted) {
    for(const p of view.land.chimneys) {
      for(let i=0;i<7;i++) {
        const a=(t*.47+i/7)%1
        const [x,y]=view.screen(p.x+a*.75+sin(a*8+t)*.16,p.y+a*1.72,p.z)
        disc(c,x,y,(2.3+a*8)*scale,'rgba(249,242,219,'+(1-a)*.31+')')
      }
    }
    for(const shot of b.shots) {
      const {from,target,tower}=shot
      const a=min(1,(t-shot.time)/shot.flight)
      const {x,z}=view.position(target)
      const y=view.targetY(target)
      const pos=u=>view.screen(from.x+(x-from.x)*u,from.y+(y-from.y)*u+sin(u*PI)*(shot.splash?1:.45),from.z+(z-from.z)*u)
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
  }
  let live=0
  for(const fx of view.fx) {
    const age=(t-fx.t)*(fx.action==='sell'?2:1)
    // Argun has already drawn the smoke and projectiles in 3D and culled expired events.
    if(view.painted && fx.type!=='text' && fx.type!=='assist') continue
    // Drop effects as soon as the last visible layer fades.
    if(age>1 || (fx.type!=='text' && age>=.61/.72)) continue
    if((fx.type==='impact'||fx.type==='assist') && age>=.22) continue
    if(fx.type==='fire' && fx.kind==='archer' && age>=1/6) continue
    if(!view.painted)view.fx[live++]=fx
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
    } else if(fx.type==='assist') {
      const to=targetPoint(fx.to)
      c.globalAlpha=1-age/.22
      c.setLineDash([5,3])
      line(c,[x,y],to,2.6*scale,heroes[b.hero.kind].color)
    } else if(fx.type==='fire' && fx.kind==='archer') {
      c.globalAlpha=max(0,1-age*6)
      disc(c,x,y,4*scale,'#fff1c1')
    } else {
      const blast=fx.type==='blast', smoke=fx.type==='fire', dust=fx.type==='dust'
      const falling=fx.action==='upgrade'
      const r=scale*(blast?41:falling?24:dust?35:fx.kind==='cannon'?19:smoke?11:12)
      if(smoke && fx.kind==='rifle' && age<.19) {
        const to=targetPoint(fx.to)
        c.globalAlpha=1-age/.19
        line(c,[x,y],to,4*scale,'#ffb43095')
        line(c,[x,y],to,1.6*scale,'#fffcd9')
      }
      if(!dust && age<.22){
        c.globalAlpha=1-age/.22
        const flash=blast?r*min(1,.48+age*7):r
        c.shadowBlur=flash*.92
        c.shadowColor='#ff9f30'
        disc(c,x,y,flash*.79,'#ff9b27ce')
        disc(c,x,y,flash*.49,'#fff8cd')
        c.shadowBlur=0
        for(let i=0;i<9;i++){
          const a=i*TAU/9
          const reach=blast?flash*(1+.29*sin(5*i)):r
          const point=m=>[x+cos(a)*reach*m,y+sin(a)*reach*m*.8]
          line(c,point(.45+age*3),point(.8+age*4),2*scale,'#ffe593')
        }
      }
      if(blast||dust||smoke) for(let j=0;j<8;j++){
        const a=j*2.39
        c.globalAlpha=max(0,.61-age*.72)
        if(blast) c.globalAlpha*=min(1,age*6)
        const dy=falling ? 50*age*age : -25*age
        const spread=blast?r*(.7+.3*sin(7*j)):r
        disc(c,x+spread*cos(a)*(.34+age),y+spread*sin(a)*(.3+age*.71)+dy*scale,r*(.17+.28*age),smoke?'#f7f4e3':dust?'#f6dfad':'#64534b')
      }
    }
    c.restore()
  }
  if(!view.painted)view.fx.length=live
  for(const e of b.enemies){
    if(e.hp<=0) continue
    const pos=view.position(e)
    const [x,y]=view.screen(pos.x,units[e.kind].horse?2.29:1.63,pos.z)
    const w=clampSize(scale*19,15,51)*(e.kind==='officer'?1.5:1)
    c.fillStyle='#32201b'
    c.fillRect(x-w/2-1,y-1,w+2,5)
    c.fillStyle=e.pace<1?'#7cebe7':e.kind==='officer'?'#ff9f37':'#f25e46'
    c.fillRect(x-w/2,y,w*(e.hp/e.max),3)
    if(e.pace<1) {
      for(const dx of [-3,2]) {
        line(c,[x+dx-2,y-6],[x+dx,y-3],1.6,'#89fffb')
        line(c,[x+dx+2,y-6],[x+dx,y-3],1.6,'#89fffb')
      }
    }
  }
}
const clampSize=(v,a,b)=>min(b,max(a,v))

export function draw(view,ui,elapsed) {
  const {selected,hover,kind,inspect,showUpgrade}=ui
  const b=view.b, pad=selected || (view.zoom<1.78||kind ? hover : null)
  const key=pad?.tower?.kind || inspect || kind
  const valid=!!pad?.tower || (!b.paused && (!key || towers[key].price<=b.gold))
  const levels=key && towers[key].levels
  const coverage=pad && levels && {
    pad,valid,range:levels[pad.tower?.level||0].range,
    upgrade:showUpgrade && !pad.tower?.level && levels[1],
  }
  view.render(coverage,elapsed)
  if(b.state==='ready' && !pad) signs(view)
  if(coverage) reach(view,coverage)
  heroMarkers(view,ui)
  for(const p of b.pads) {
    if(!p.tower) plus(view,p,p===pad,!!key&&!valid&&!pad?.tower&&p===pad,!!kind && !pad?.tower)
    else if(p.tower.level || p===pad) {
      const [x,y]=view.badge(p,.99)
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
