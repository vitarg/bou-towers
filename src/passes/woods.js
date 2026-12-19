import {clamp,ramp} from '../terrain.js'

const {max,min,sin,abs,hypot}=Math

// Tall firs on the banks, small birch stands where the meadow meets the scree.
// Leave the space directly in front of both passes free of crowns.
export function passWoods(land,surfaceY){
  const {height,bank,roadDistance,padDist,vd,rnd,range}=land
  const fir=[0x113039,0x144537,0x28645a],leaf=[0xde5f0d,0xffae24,0xff7c1c]
  const trees=[]
  land.seed=736597512
  for(const [x,z,h,dye,gold] of [
    [-16.6,-8.92,4.52],[-14.76,-8.49,3.8,0xf5a943,true],[-16.1,-8.45,2.4,0xe37221,true],
    [-9,-7.5,2.7],[-7.85,-7,4.2],[-7.32,-6.41,2.76],
    [-5.84,-6.22,1.76,0xda6e26,true],[.96,-6.56,2.63],
    [3.8,-7.6,4.54],[5,-7.75,3.73],[4.32,-6.57,2.15],
    [7.6,-6.79,3.74,0xff9634,true],[6.68,-7.6,2.63,0xe37429,true],
    [-14.45,-1.34,4.3],[-15.72,-.17,4.61],[-13.65,.18,2.3],
    [-15.69,3.31,2.86,0xe89624,true],[-14.7,3.56,2.04,0xf3b24d,true],
    [-15.07,11.69,6.6],[-13.37,14.5,7.82,0x0e3528],[-14.25,12.9,8.48],
    [-6.72,12.35,6.15],[-5.7,12.93,4.56],[-4.59,13.4,5.25],
    [12.83,11.6,8.45,0x123928],[11.3,12.87,6.63],[15.18,10.22,7.36],
    [14.59,6.37,3.46,0xffa930,true],[13.93,7.44,2.4,0xde6521,true],
  ]) {
    if(bank(x,z)<.06||padDist(x,z)<1.33||roadDistance(x,z)<1.17)continue
    trees.push({x,z,h,gold,dye:gold?leaf[trees.length%3]:dye})
  }
  for(let i=0;i<5800;i++){
    const x=range(-25,25),z=range(-17,15)
    const b=bank(x,z),road=roadDistance(x,z)
    if(road<1.6||padDist(x,z)<1.9||vd(x,z)<.39||b<.58)continue
    const y=max(height(x,z,b,road),surfaceY(x,z))
    if(y>4.65||z< -14.62||z>7&&z<10.5&&abs(x)<11.63)continue
    const grove=clamp((abs(x)-12.76)*.26+max(-z-5.3,z-9)*.35+sin(x*1.25+z*.87)*.34)
    if(rnd()>grove*grove*.94+.008)continue
    const h=range(1.33,4.21)*(1-.55*ramp(1.35,4.2,y))*(.62+.38*grove)
    // Keep a clear sweep through the firs for both low cameras on the ford.
    if(z>8&&x> -12.9-.33*h&&x< -8.45+.33*h&&z<13.25+.33*h)continue
    if(road<1.58+h*.82&&roadDistance(x,z-h*.63)<road)continue
    if(min(padDist(x,z-h*.42),padDist(x,z-h*.91))<1.36)continue
    if(trees.some(p=>hypot(p.x-x,p.z-z)<.186*(p.h+h)))continue
    if(y>1.3&&[-.12,.12].some(d=>max(surfaceY(x+d,z),height(x+d,z))<y-.26))continue
    const gold=rnd()<.088&&y<1.37&&z<7
    trees.push({x,z,h,gold,dye:(gold?leaf:fir)[trees.length%3]})
  }
  // Smaller windswept trees root in pockets of soil between the strata.
  for(let i=0;i<680;i++){
    const x=range(-12.2,8.52),z=range(-17.88,-8.61)
    if(x> -3.76&&x<.58&&z> -14.4)continue
    const y=surfaceY(x,z)
    if(y<1.53||y>11.26)continue
    const scale=1-.46*ramp(2.4,8.6,y)
    const h=range(.74,3.87)*scale
    if(trees.some(p=>hypot(p.x-x,p.z-z)<.157*(p.h+h)))continue
    if([.097,-.097].some(d=>min(surfaceY(x+d,z),surfaceY(x,z+d))<y-.27))continue
    if(rnd()>.73)continue
    trees.push({x,z,h,dye:fir[trees.length%3]})
  }
  return trees
}
