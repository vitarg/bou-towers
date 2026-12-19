// Look back towards the mountains. Orbit in a half circle so the player
// never sees the unmodelled side of the distant scenery behind the board.
const {sin,cos,min,max,atan2,abs,PI}=Math
const clamp=(x,lo,hi)=>min(hi,max(lo,x))
const radius=4.52

// The village, trees and completed towers already have known footprints.
// Keeping the sight line above those volumes also protects the near plane,
// without raycasting every triangle of a moving canopy.
function elevation(view,a,base){
  const {b,land}=view
  const {x,z}=b.hero
  const s=sin(a),c=cos(a)
  let lift=0
  function screen(u,v,r,top){
    const dx=u-x,dz=v-z
    const front=s*dx+c*dz
    if(front<=0||front>radius+r+.48||top<base)return
    const edge=abs(dx*c-dz*s)-r
    if(edge>.59)return
    const coverage=clamp(min(.59-edge,radius+r+.48-front)/.48,0,1)
    lift=max(lift,atan2(top-base+.38,max(.25,front-r))*coverage)
  }
  for(const p of b.pads)if(p.tower)screen(p.x,p.z,1.08,4.7)
  const [vx,vz]=b.map.village
  screen(vx,vz,2.95,6.35)
  for(const tree of land.woodland)screen(tree.x,tree.z,tree.h*.19,tree.y+tree.h)
  for(let i=1;i<=5;i++){
    const d=i*radius/5
    lift=max(lift,atan2(land.heroY(x+s*d,z+c*d)+.55-base,d))
  }
  return min(1.34,lift)
}

export class Portrait {
  constructor(view){
    this.view=view
  }
  reset(){
    const v=this.view,{hero:h}=v.b
    const base=v.land.heroY(h.x,h.z)+1
    const side=Math.sign(v.b.map.village[0])
    let best=Infinity
    for(const [i,yaw] of [-28,15,-44,37,0,-59,58,74,-74].entries()){
      const a=yaw*side*PI/180
      const cost=elevation(v,a,base)+i*.034
      if(cost<best){
        best=cost
        this.yaw=a
      }
    }
    this.direction=this.yaw<=0?1:-1
    this.pitch=.075
    this.zoom=1
  }
  pan(dx,dy){
    const sensitivity=2.53/(this.view.w*this.zoom)
    this.yaw=clamp(this.yaw-dx*sensitivity,-1.34,1.34)
    this.pitch=clamp(this.pitch+dy*1.72/(this.view.h*this.zoom),-.069,.94)
  }
  zoomBy(factor){
    this.zoom=clamp(this.zoom*factor,.81,2.68)
  }
  compose(camera){
    const v=this.view,{x,z}=v.b.hero,aspect=v.w/v.h
    const base=v.land.heroY(x,z)
    const s=sin(this.yaw),c=cos(this.yaw),close=clamp((this.zoom-1)/1.47,0,1)
    const pitch=max(this.pitch,elevation(v,this.yaw,base+1))
    const offset=.85*this.direction*clamp((aspect-.6)/.98,0,1)/this.zoom
    const dist=radius*cos(pitch)
    camera.position.set(x+s*dist,base+1+radius*sin(pitch),z+c*dist)
    camera.lookAt(x+c*offset,base+1.01+.32*close,z-s*offset)
    camera.aspect=aspect
    camera.fov=(38+9*clamp((.9-aspect)*2,0,1))/this.zoom
    camera.updateProjectionMatrix()
    v.scene.fog.near=7
    v.scene.fog.far=72
  }
}
