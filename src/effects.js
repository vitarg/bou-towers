import { Vector3 } from 'three'
import { towers, units, heroes } from './campaign.js'
import { dist, heroRange } from './battle.js'
import { bulletTrail } from './argun/ballistics.js'
import { t } from './language.js'
const {min,max,sin,cos,PI}=Math
const TAU=PI*2
const flagTip=new Vector3()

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

function heroMarkers(view,ui) {
  const {ctx:c,b}=view, h=b.hero, {color,cloth,skills}=heroes[h.kind]
  const ink='#102324', gold='#ffe19b'
  const ceiling=view.mapTop+(b.paused?60:3)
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
  function targets(center,range) {
    for(const e of b.enemies) if(e.hp>0 && dist(center,e)<=range) {
      const {x,z}=view.position(e)
      c.beginPath()
      c.arc(...view.screen(x,view.land.groundY(x,z),z),12*size,0,TAU)
      outline(color)
    }
  }
  function bell(pad) {
    // The pole can turn with the gun or the archers' platform.
    const {x,y,z}=view.buildings[pad.id].banner.getWorldPosition(flagTip)
    const [u,v]=view.screen(x,y+.2,z)
    const s=clampSize(size,.9,1.2), gap=15*s
    const beside=v>=view.mapTop-gap && v<ceiling+2*gap
    c.save()
    c.translate(beside?u+gap:u,beside?max(v,ceiling+gap):v-gap)
    c.scale(s,s)
    disc(c,0,0,12,ink)
    c.lineWidth=1.5
    c.strokeStyle=color
    c.stroke()
    disc(c,0,-7,1.7,gold)
    disc(c,0,7,1.8,gold)
    c.beginPath()
    c.arc(0,-2,5,PI,TAU)
    c.quadraticCurveTo(5,2,7,4)
    c.lineTo(-7,4)
    c.quadraticCurveTo(-5,2,-5,-2)
    c.fill()
    c.restore()
  }
  function countdown(x,y) {
    if(x<0 || x>view.w || y<0 || y>view.h) return
    const seconds=Math.ceil(h.support-1e-8)
    const boost=h.trail?t('Бег ×3, огонь ×2','Run ×3, fire ×2'):t('Бег и стрельба ×2','Run & shoot ×2')
    const text=boost+' · '+seconds+t(' с',' s')
    const font=clampSize(14*size,12,15)
    c.font='800 '+font+'px "Manrope Variable", sans-serif'
    const width=Math.ceil(c.measureText(text).width)+16, height=font+10
    let left=clampSize(x-width/2,view.mapLeft+3,view.mapRight-width-3)
    let top=y-28*size-height-6
    if(top<ceiling) {
      // Beside the pennant, or below the hero on a narrow portrait screen.
      const gap=15*size+4
      const side=x<(view.mapLeft+view.mapRight)/2 ? x+gap : x-gap-width
      if(side>=view.mapLeft && side+width<=view.mapRight) {
        left=side
        top=max(ceiling,y-16*size-height/2)
      } else top=point(h)[1]+16*size
    }
    c.beginPath()
    c.roundRect(left,top,width,height,5)
    c.fillStyle=ink+'ed'
    c.fill()
    c.strokeStyle=color
    c.lineWidth=1
    c.stroke()
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle=gold
    c.fillText(text,left+width/2,top+height/2)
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
      c.fillRect(-4.5,-4.5,9,9)
    }
    c.restore()
    if(remaining<1) line(c,[x-12*size,y-28*size],[x+(24*remaining-12)*size,y-28*size],3,color)
  }
  c.save()
  c.lineJoin='round'
  const size=clampSize(view.scale/32,.72,1.36)
  const aim=ui.aiming && (ui.target || ui.lesson?.enemy)
  if(h.chime && b.state==='active') {
    field(view.position(h),skills[0].range)
    for(const pad of b.pads) {
      if(!pad.tower || dist(h,pad)>skills[0].range) continue
      bell(pad)
    }
  } else if(ui.lesson?.support) field(view.position(h),skills[0].range,true)
  else if(ui.inspectHero && !aim) field(view.position(h),heroRange,true)
  if(h.area && b.state==='active') {
    const [x,y]=point(h.area)
    field(h.area,h.area.range)
    if(h.areaTime>4) targets(h.area,h.area.range)
    line(c,[x,y],[x,y-32],3,gold)
    banner(x,y-28,.76,h.areaTime/5)
  }
  if(aim) {
    const range=skills[1].range||heroRange
    field(aim,range,true)
    disc(c,...point(aim),6,ink)
    disc(c,...point(aim),4,color)
    targets(aim,range)
  }
  const [x,y]=point(h,1.83)
  banner(x,y,size,h.support?h.support/6:1)
  if(h.kind==='zelimkhan' && h.support && b.state==='active') countdown(x,y)
  c.restore()
}

function buildSite(view,pad,hot,bad){
  const c=view.ctx, [x,y]=view.screen(pad.x,.3,pad.z)
  if(!hot && view.zoom>1.3 && view.b.pads.some(other=>{
    if(!other.tower || (view.vertical ? view.facing*(other.x-pad.x)<=0 : other.z<=pad.z)) return false
    const [u,v]=view.screen(other.x,4.8,other.z)
    return v<y+12 && Math.abs(x-u)<1.65*view.unit(other.x,4.8,other.z)
  })) return
  const r=clampSize(view.unit(pad.x,.3,pad.z),14,72)
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  c.beginPath()
  c.ellipse(0,0,1.1,.83,0,0,TAU)
  c.lineWidth=.075
  c.strokeStyle=bad?'#ff8b67':hot?'#ffec92':'#fff6bb'
  c.stroke()
  c.fillStyle=bad?'#ef594961':'#f4b73452'
  c.fill()
  c.restore()
}

function battleFx(view) {
  const {ctx:c,b}=view, scale=max(.55,view.scale/34)
  const t=view.time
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
      if(tower.kind==='rifle') continue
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
    if(fx.type==='hoof'||(view.painted && fx.type!=='text')) continue
    // Drop effects as soon as the last visible layer fades.
    if(age>1 || (fx.type!=='text' && age>=.61/.72)) continue
    if(fx.type==='impact' && age>=.22) continue
    if(fx.type==='fire' && fx.kind==='archer' && age>=1/6) continue
    if(!view.painted)view.fx[live++]=fx
    if(age<0)continue
    const [x,y]=view.screen(fx.x,fx.y,fx.z)
    c.save()
    const trail=fx.bullet&&bulletTrail(view,fx,age)
    if(trail){
      const {tail,tip,opacity}=trail
      const a=view.screen(tail.x,tail.y,tail.z),b=view.screen(tip.x,tip.y,tip.z)
      const tint=c.createLinearGradient(...a,...b)
      tint.addColorStop(0,'#ffb64800')
      tint.addColorStop(.7,'#ffdb83')
      tint.addColorStop(1,'#fffbe1')
      c.globalAlpha=opacity
      line(c,a,b,max(1.6,2.4*scale),tint)
      c.globalAlpha=1
    }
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
      const falling=fx.action==='upgrade', smallArms=fx.kind==='hero'||fx.kind==='rifle'
      const r=smallArms ? scale*(smoke?7:4) : scale*(blast?41:falling?24:dust?35:fx.kind==='cannon'?19:smoke?11:12)
      const duration=smallArms?.13:.22
      if(!dust && age<duration){
        c.globalAlpha=1-age/duration
        const flash=blast?r*min(1,.48+age*7):r
        c.shadowBlur=flash*.92
        c.shadowColor='#ff9f30'
        disc(c,x,y,flash*.79,'#ff9b27ce')
        disc(c,x,y,flash*.49,'#fff8cd')
        c.shadowBlur=0
        const rays=smallArms?(smoke?0:5):9
        for(let i=0;i<rays;i++){
          const a=i*TAU/rays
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
  const preview=ui.aiming && ui.target && b.hero?.kind==='zelimkhan'
  const showSigns=b.state==='ready' && !selected && !coverage
  view.render(coverage,elapsed,preview ? ui.target : undefined,showSigns)
  if(kind) {
    for(const p of b.pads) if(!p.tower) buildSite(view,p,p===pad,!valid && p===pad)
  }
  for(const p of b.pads) {
    if(p.tower && (p.tower.level || p===pad)) {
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
  // Keep the remaining skill time and bells readable over health bars and rewards.
  if(b.hero)heroMarkers(view,ui)
}
