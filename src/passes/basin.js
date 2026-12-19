// Profile of the tributary feeding the river just above the ridge bridge.
// The bank, the water surface and the boulders all use these same sections.
const {abs,sin,min,max,sqrt}=Math
// Height scale shared by the rock shelves and the lips of the waterfall.
export const elevation=1.05
export function axis(x){
  const t=min(1,max(0,(x+12.6)*.099))
  return -9.48+1.36*t+.29*sin(t*9.24)+.12*sin(t*16.02)
}
export function reach(x){
  const neck=.84+.072*sin(x*2.7)+.09*sin(x*4.3)
  const pool=2.1*sqrt(max(0,1-((x+1.87)/3.42)**2))
  return max(neck,pool)+.052*sin(x*6.92)
}
export function tributary(x,z){
  if(x < -14||x>4.1)return Infinity
  return max(abs(z-axis(x))-reach(x),-x-12.61,x-1.42)
}

// Water spreads away from the foot of the falls, then turns left and runs
// into the river. The hero can wade here from the northern edge of the map.
export function branchFlow(x,z){
  if(x < -11.45||tributary(x,z)>0)return
  const west=min(1,max(0,(-x-3.9)/2.64))
  const slope=(axis(x+.16)-axis(x-.16))/.32
  const dx=x+2.38,dz=z+8.38
  const outward=(1-west)*.72/max(.36,Math.hypot(dx,dz))
  return [dx*outward-west*1.42,dz*outward-west*1.42*slope]
}
