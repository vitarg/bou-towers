// The depth pass reconstructs world positions for free. Reuse those points
// for the short splash of light on the ground around a muzzle or shell.
export const lamps=6

export function flashes(shots,effects,time){
  let n=0
  for(let i=effects.length-1;i>=0;i--){
    const e=effects[i]
    const blast=e.type==='blast',rifle=e.kind==='rifle'||e.kind==='hero'
    if(!blast&&(e.type!=='fire'||(!rifle&&e.kind!=='cannon')))continue
    const t=(time-e.t)/(blast?.34:rifle?.135:.22)
    if(t<0||t>=1)continue
    // Keep the strongest lights in a simultaneous volley, even when
    // several riflemen fired a fraction of a second after the cannon.
    const energy=(1-t)**2*(blast?1:e.weapon==='pistol'?.165:rifle?.24:.7)
    let k=n
    while(k>0&&shots[k-1].w<energy)k--
    if(k===shots.length)continue
    if(n<shots.length)n++
    for(let j=n-1;j>k;j--)shots[j].copy(shots[j-1])
    shots[k].set(e.x,e.y,e.z,energy)
  }
  return n
}

export const afterglow=/*glsl*/`
  uniform vec4 shots[${lamps}];
  uniform int shotCount;
  vec3 reflectedFire(vec3 world,vec3 color,float dusk){
    // Screen derivatives recover the visible facet without an extra
    // normals buffer. Keep some warm bounce on its unlit side.
    vec3 n=cross(dFdx(world),dFdy(world));
    n*=inversesqrt(max(1.e-14,dot(n,n)));
    float flare=0.;
    for(int i=0;i<shotCount;i++){
      vec3 delta=shots[i].xyz-world;
      float d=dot(delta,delta);
      float reach=max(0.,1.-d*.052);
      float incidence=max(0.,dot(n,delta)*inversesqrt(.015+d));
      flare+=shots[i].w*reach*reach*(.32+.68*incidence)/(.69+.72*d);
    }
    vec3 reflected=vec3(3.2,1.08,.24)*flare*(.82+.81*dusk);
    return color+reflected*(.22+.79*min(color,vec3(.86)));
  }
`
