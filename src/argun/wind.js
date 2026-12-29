// Seconds to the crest at the centre, then travel time per unit of ground.
// Evaluate the pulse from the scene clock, even when seeking backwards.
const peak=4,period=13,rise=1.1,fade=2.15,travel=.14,cross=.5
export {period as gustPeriod,cross as downwindZ}

export function gustTime(x,z){
  return peak+travel*(x+cross*z)
}

export function gust(time,x,z){
  const phase=time-gustTime(x,z)
  const dt=phase-period*Math.round(phase/period)
  const u=Math.max(0,1-Math.abs(dt)/(dt<0?rise:fade))
  return u*u*(3-2*u)
}

export const windGLSL=/* glsl */`
  const vec2 downwind=vec2(1.,${cross});
  float gust(float time,vec2 foot){
    float phase=time+${period/2-peak}-${travel}*dot(foot,downwind);
    float dt=mod(phase,${period}.)-${period/2};
    return 1.-smoothstep(0.,dt<0.?${rise}:${fade},abs(dt));
  }
`
