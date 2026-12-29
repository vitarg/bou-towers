// Filaments of mist rising off the thaw. Anchor the layer in world space
// so it slips behind the bridge and through the saddle as the camera moves.
export const riverMist=/*glsl*/`
  float channel=point.x-11.81+.21*(point.z+4.);
  vec2 taper=vec2(channel*.19,(point.z+8.)*.093);
  float extent=1.-smoothstep(.0,1.,dot(taper,taper));
  if(extent>0. && point.y<5.4){
    vec2 curl=vec2(point.x+point.z*.34,point.z+point.y*1.14);
    vec3 eddies=textureLod(field,(curl-vec2(.127,.049)*seconds)*vec2(.047,.063),0.).rgb-.5;
    float bank=.85+.46*local+1.62*eddies.r+.43*eddies.g-.21*(point.z+7.);
    float layer=1.-smoothstep(.32,1.96,abs(point.y-bank));
    float steam=smoothstep(-.35,.27,eddies.r+.51*eddies.g+.3*eddies.b);
    // Keep vapour above the channel, but let the playable bridge cut a
    // clear path through it when seen from the overhead camera.
    float deck=(1.-smoothstep(.85,2.1,abs(surface.z+6.)))*smoothstep(6.,15.,eye.y);
    pool+=(1.-.63*deck)*extent*layer*(.16+.84*steam)*(.66+.34*illumination)*dt;
  }
`

// A warm edge on the last slope, cooler shade under the firs in the gorge.
export const snowline=/*glsl*/`
  float lightwell=smoothstep(1.43,8.35,-world.z)*smoothstep(6.6,14.4,world.x);
  float amber=dawn*clearing*lightwell*(1.-smoothstep(12.,18.,-world.z))*(.5+.5*fringe);
  color*=1.+vec3(.39,.28,.13)*amber;
  color+=vec3(.181,.098,.021)*amber*smoothstep(.22,2.38,world.y);
  float hollow=smoothstep(7.,15.,-world.z)*smoothstep(6.,13.,world.y-world.z*.58);
  float blue=(1.-smoothstep(2.2,7.3,abs(world.x-12.)))*hollow;
  color=mix(color,vec3(.193,.396,.567),clearing*blue*(1.-dusk)*.214);
  float cold=smoothstep(4.,15.,-world.z)*dusk*(1.-smoothstep(4.,12.,world.y));
  color*=mix(vec3(1.),vec3(.81,.89,1.13),cold);
`
