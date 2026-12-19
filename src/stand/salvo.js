// The depth pass reconstructs world positions for free. Reuse those points
// for the short splash of light on the ground around a muzzle or shell.
export const lamps=6

export function flashes(shots,effects,time){
  let n=0
  for(let i=effects.length-1;i>=0&&n<shots.length;i--){
    const e=effects[i]
    const blast=e.type==='blast'
    if(!blast&&(e.type!=='fire'||e.kind!=='cannon'))continue
    const duration=blast?.32:.19
    const t=(time-e.t)/duration
    if(t<0||t>=1)continue
    shots[n++].set(e.x,e.y,e.z,(1-t)**3*(blast?1:.7))
  }
  return n
}

export const afterglow=/*glsl*/`
  uniform vec4 shots[${lamps}];
  uniform int shotCount;
  vec3 reflectedFire(vec3 world,vec3 color,float dusk){
    float flare=0.;
    for(int i=0;i<shotCount;i++){
      vec3 delta=shots[i].xyz-world;
      float d=dot(delta,delta);
      float reach=clamp(1.-d*.086,0.,1.);
      flare+=shots[i].w*reach*reach/(.67+d);
    }
    return color+vec3(2.33,.79,.19)*flare*(.64+.89*dusk)*(.31+color);
  }
`
