// Three receding ridges cut a deep notch at the head of the valley.
export const skyline=[
  [[-49,10],[-34,11],[-26,4],[-20,7],[-14,6],[-8,4],[-5,7],[-1,3],[3,4],[5,7],
   [7,4],[10,3],[13,1.4],[16,3.8],[18,4.6],[22,5],[25,8],[29,7],[35,9],[42,8],[56,11]],
  [[-72,12],[-45,11],[-32,17],[-27,12],[-22,10],[-14,13],[-9,9],[-6,10],[-1,6],[4,7],
   [8,5],[12,7],[16,6],[22,4],[25,7],[28,6],[35,8],[38,11],[42,10],[51,14],[60,8],[74,12]],
  [[-99,13],[-65,9],[-47,16],[-36,11],[-30,15],[-25,12],[-18,19],[-14,12],[-9,15],[-5,12],
   [-3,14],[3,11],[8,12],[13,9],[19,12],[28,10],[37,12],[40,14],[41,12],[48,18],[51,12],
   [56,14],[61,12],[75,16],[99,8]],
]

// Grow ridges downhill from each summit. Fracture the same spine at several
// scales to keep sharp transverse ledges and long uninterrupted snow chutes.
export function massif(vertex,faces){
  const {sin,cos,PI}=Math
  let seed=1279757
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
  function spur(x,y,z,rx,rz,skew,lean,segments=62,rows=17){
    const peak=vertex(x,y,z,3)
    let top
    const base=rand()*6.2
    const rough=Array.from({length:segments},rand)
    for(let i=1;i<=rows;i++){
      const t=i/rows,f=t**1.19
      const ring=[]
      for(let j=0;j<segments;j++){
        const angle=2*PI*j/segments+base+.073*sin(t*4.9+base)+.033*rand()
        const groove=1.48*sin(angle*5.0+.51*t)+.64*sin(angle*9.0-.82*t+base)
          +.53*cos(angle*15.+.37*t)+.26*sin(angle*26.-t*1.6)+.74*rough[j]
        const seam=sin(t*16.8+angle*3.0)+.62*cos(t*36.2-angle*2.)
        const rise=f*(1+.139*groove+.037*seam+.088*rand())
        const a=x+t*skew+rx*rise*cos(angle)
        const b=y-(y-1.6)*f+(.127*groove+.19*seam+.44*rand())*Math.sqrt(f)
        const c=z+t*lean+rz*rise*sin(angle)
        ring.push(vertex(a,b,c,3))
      }
      for(let j=0;j<segments;j++){
        const k=(j+1)%segments
        if(!top)faces.push(peak,ring[k],ring[j])
        else if(rand()>0)faces.push(top[j],top[k],ring[j],ring[j],top[k],ring[k])
        else faces.push(top[j],top[k],ring[k],ring[k],ring[j],top[j])
      }
      top=ring
    }
  }
  spur(22.74,23.77,-53.4,17.64,17.43,5.36,1.58,136,35)
  spur(16.98,20.08,-55.7,12.4,14.4,-5.1,2.1,98,26)
  spur(19.45,17.17,-48.3,9.1,9.72,-1.7,2.31)
  spur(26.56,18.19,-50.5,8.82,11.63,3.86,3.22)
  spur(12.79,15.93,-54.1,9.67,10.43,-2.36,3.19)
  spur(34.84,16.75,-58.72,10.94,15.1,3.9,4.7)
  spur(-21.46,17.32,-57.22,10.57,13.43,-3.74,4.16)
}

// The sun disk and the glow at the edge of the snow share a direction.
export const sunPath='normalize(vec3(mix(.312,-.32,phase),mix(.291,.196,phase)+.703*sin(phase*3.14159),-1.))'

export const alpenglow=/*glsl*/`
  if(layer>2.5){
    vec3 outcrop=normalize(mix(face,normalize(n),.24));
    float ledge=outcrop.y*.86+.21*ridge+.43*shale+.093*scree+tint.g*.194;
    float ice=smoothstep(.64,.94,ledge+(p.y-17.)*.028+climate.y*.163);
    vec3 rockFace=mix(vec3(.084,.153,.211),vec3(.183,.216,.241),ridge);
    vec3 snowfield=vec3(.819,.927,.97)*(.707+.37*shale+.163*scree+.13*tint.r);
    vec3 granite=mix(rockFace,snowfield,ice);
    float hour=sin(phase*3.14159);
    float sunward=dot(normalize(vec3(direction.x,.32+hour*.42,.16)),outcrop);
    float slopeLight=smoothstep(-.075,.66,sunward);
    float lastLight=smoothstep(8.7,18.61,p.y+2.7*ridge-6.73*dusk);
    vec3 sky=mix(vec3(.243,.428,.661),vec3(.133,.182,.431),dusk);
    vec3 lit=mix(vec3(1.69,.794,.385),vec3(1.48,.384,.296),dusk);
    lit=mix(lit,vec3(1.39,1.43,1.56),hour*hour);
    c=granite*(sky*(.78+.22*outcrop.y)+lit*slopeLight*lastLight);
    c=mix(c,fog,.082+.55*(1.-smoothstep(5.,15.,p.y)));
  }
`

// Inversion layer over the gorge. Bound the march to the actual section
// of the view ray between the near saddle and the point on the mountain.
// The second density sample, in the sun direction, catches the lit billows.
export const inversion=/*glsl*/`
  float billow(vec3 p){
    vec2 uv=vec2(p.x+.43*p.z+.56*p.y,p.z-.41*p.y)-clock*vec2(.222,.064);
    vec3 a=textureLod(field,uv*.0097,0.).rgb-.5;
    vec2 b=textureLod(field,uv*.028+.04*a.xy+clock*.00051,0.).rg-.5;
    float height=6.67+.157*(-p.z-23.)+5.23*a.r+1.45*a.g+2.42*b.r+.89*b.g;
    return height-abs(p.y-5.7)-4.25;
  }
  vec3 inversion(vec3 c,vec3 sun,vec3 shade,vec3 top){
    vec3 ray=p-cameraPosition;
    float lengthRay=length(ray);
    ray/=lengthRay;
    if(ray.z>=-.13||p.z>=-17.)return c;
    float nearEdge=max(0.,(-17.-cameraPosition.z)/ray.z);
    float farEdge=min(lengthRay,(-47.-cameraPosition.z)/ray.z);
    if(farEdge<=nearEdge||min(cameraPosition.y+ray.y*nearEdge,p.y)>14.)return c;
    vec3 stepRay=ray*((farEdge-nearEdge)/11.);
    vec3 at=cameraPosition+ray*nearEdge+stepRay*.46;
    float edge=pow(max(0.,dot(ray,sun)),36.);
    vec4 mist=vec4(0.);
    for(int k=0;k<11;k++){
      float height=billow(at);
      if(height>-.66){
        float lit=billow(at+sun*1.72);
        float rim=smoothstep(-.4,1.98,height-lit);
        float warm=.09+.65*rim+.19*edge;
        float density=smoothstep(-.66,1.42,height)*smoothstep(17.,29.,-at.z);
        vec3 hue=mix(shade,top,warm);
        float w=(1.-mist.a)*density*(.079+.026*length(stepRay));
        mist+=vec4(hue,1.)*w;
      }
      at+=stepRay;
    }
    return c*(1.-mist.a)+mist.rgb;
  }
`

export const snowAir=/*glsl*/`
  vec3 cover=mix(vec3(.172,.323,.467),vec3(.132,.137,.276),dusk);
  vec3 caps=mix(vec3(1.13,.778,.542),vec3(.876,.396,.367),dusk);
  caps=mix(caps,vec3(.912,.957,1.06),sin(phase*3.14159));
  c=inversion(c,horizon,cover,caps);
  if(p.y>16.&&layer>2.5){
    vec2 sweep=vec2(.173*p.x-.24*p.y-.111*clock,.511*p.y-.072*clock);
    float powder=grain(sweep)+.47*grain(sweep*2.35);
    float crest=smoothstep(17.2,22.64,p.y+1.06*powder);
    float drift=smoothstep(.72,1.23,powder)*crest;
    c=mix(c,caps,.226*drift);
  }
`

export const twilight=/*glsl*/`
  vec3 moon=normalize(vec3(.42,.314,-1.));
  float r=distance(d,moon);
  float night=dusk*(1.-.86*climate.x-.42*climate.y);
  float afterglow=exp(-abs(d.y-.117)*7.52);
  vec3 velvet=mix(vec3(.238,.149,.287),vec3(.018,.056,.152),blue);
  velvet+=afterglow*(.17+.73*rim)*vec3(.81,.196,.137);
  c=mix(c,velvet,night*(.23+.46*blue)*(1.-.7*rim));
  float mask=distance(d,normalize(moon+vec3(-.009,.007,0.)));
  float silver=(1.-smoothstep(.015,.0167,r))*smoothstep(.0145,.016,mask);
  c+=night*(1.-.79*veil)*(vec3(2.,2.01,1.97)*silver+vec3(.149,.192,.311)*exp(-r*22.));
`
