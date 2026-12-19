// One distant sheet of light every 29–43 seconds. The river clock keeps
// the glow and its delayed thunder together through pauses and photo mode.
export function stormAge(time){
  const cycle=Math.floor(time/36)
  return time-cycle*36-5.24-3.8*Math.sin(cycle*2.39)
}

// The last rays through a gap in the clouds cross the head of the pass.
// These portions run inside the existing depth-limited mist pass, so smoke,
// foliage and the spray do not get a second full-screen composition.
export const gorgeAir=/*glsl*/`
  float stream=1.-smoothstep(2.2,6.3,abs(point.x+2.36));
  float face=stream*smoothstep(4.5,11.8,-point.z);
  float mouth=smoothstep(12.1,18.3,-point.x);
  float bank=mouth*(1.-smoothstep(.66,3.8,abs(abs(point.z)-6.71)));
  if(face+bank>.003) {
    vec2 eddy=vec2(point.x-.37*point.z,point.y+.18*point.z);
    vec3 n=textureLod(field,eddy*vec2(.058,.096)-vec2(.019,.007)*seconds,0.).rgb-.5;
    float noise=clamp(.43+1.86*n.r+.84*n.g+.25*n.b,.0,1.);
    float level=point.y+1.41*n.r;
    float banked=1.-smoothstep(.19,1.98,abs(level-.36));
    float spray=1.-smoothstep(.34,2.52,abs(level-1.18));
    float veil=smoothstep(3.21,6.7,level);
    float mass=face*(.45*spray+.84*veil)+1.62*bank*banked;
    pool+=mass*(.17+.91*noise)*dt;
  }
  float aperture=dot(point,vec3(.72,.344,-.648))+4.31+.4*sin(seconds*.21);
  float ray1=1.-smoothstep(.013,1.16,abs(aperture));
  float ray2=1.-smoothstep(.015,.39,abs(aperture-1.78));
  float ray3=1.-smoothstep(.063,1.2,abs(aperture+3.37));
  float sun=ray1+.39*ray2+.66*ray3;
  float shaft=sun*smoothstep(2.54,10.72,-point.z)*smoothstep(3.5,12.,-point.x);
  amount+=mist*shaft*dt*(1.06+illumination*.9)*(1.-smoothstep(.04,.33,phase));
`

export const clearing=/*glsl*/`
  float lightwell=smoothstep(.6,9.6,-world.z)*smoothstep(5.37,14.4,-world.x);
  float glow=lightwell*(1.-smoothstep(12.73,23.,-world.z));
  float misty=smoothstep(5.34,12.77,-world.z)*smoothstep(1.47,6.82,world.y);
  float aperture=dot(world,vec3(.72,.344,-.648))+4.31+.4*sin(seconds*.21);
  float ray=1.-smoothstep(.09,2.13,abs(aperture));
  float amber=dawn*glow*(.51+.57*ray+.49*fringe);
  color*=1.+vec3(.71,.32,.076)*amber;
  color+=vec3(.16,.084,.031)*amber*smoothstep(.12,2.6,world.y);
  float crest=misty*(1.-smoothstep(2.9,12.77,abs(world.x+2.4)));
  color=mix(color,vec3(.134,.328,.429),crest*(.21-.11*dusk));
  vec3 gold=vec3(.136,.071,.032);
  color+=gold*climate.x*amber*fringe*1.6;
  color*=mix(vec3(1.),vec3(.85,.96,1.036),climate.x*(1.-amber));
  if(airPulse>.001 && climate.x>.5){
    vec3 source=vec3(-12.2,6.83,-17.82);
    vec3 light=source-world;
    float alignment=max(0.,dot(normalize(world-eye),normalize(source-eye)));
    float halo=pow(alignment,56.);
    float back=smoothstep(8.,18.,-world.z)*smoothstep(.19,5.9,world.y);
    float veil=(.23+.46*halo+.43*halo*halo)*pow(alignment,14.)*back;
    float glow=exp(-.009*dot(light,light))*smoothstep(.13,5.6,world.y);
    color+=vec3(.476,.668,1.)*airPulse*(1.-dusk*.56)*(.284*veil+(.093+color*.74)*glow);
  }
`
