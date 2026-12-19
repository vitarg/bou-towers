import {clamp,ramp} from '../terrain.js'
import {watch} from './lookouts.js'

const {abs,sin,hypot}=Math

// Tall conifers enclose the playfield but leave two clear corridors through
// the valley. The smaller, warmer groups mark the entrances to the bridges.
export function timberline(land,surfaceY){
  const {bank,roadDistance,padDist,vd,rnd,range,height}=land
  land.seed=7365543
  const forest=[]
  function plant(x,z,h,gold=false,dye){
    if(bank(x,z)<.06||padDist(x,z)<1.76||roadDistance(x,z)<1.19)return
    forest.push({x,z,h,gold,dye})
  }
  for(const [x,z,h,dye] of [
    [-16.66,-8.88,3.8,0xf2ab22],[-11.26,-9.33,2.38,0xc24a17],
    [-8.87,-8.15,2.78,0xffa51b],[-5.74,-9.42,2.37,0xd97516],
    [1.01,-8.35,2.66,0xe88517],[5.16,-8.65,3.33,0xf8a827],
    [9.18,-10.51,2.45,0xd96e12],[18.84,-5.24,2.92,0xde8b13],
    [14.85,3.86,2.27,0xeb7f0f],[16.36,5.02,3.67,0xfea91f],
    [7.03,9.79,1.96,0xcb6417],[-13.49,6.42,3.33,0xee901b],
    [-15.44,6.15,2.51,0xe06b11],[-16.57,2.14,2.92,0xe98918],
  ])plant(x,z,h,true,dye)
  for(const [x,z,h] of [
    [-11.96,11.99,7.74],[-13.36,10.94,5.76],[-16.65,9.24,5.11],[-9.12,12.58,4.92],
    [14.73,11.71,6.34],[16.52,10.97,5.14],[6.26,12.88,4.62],[4.63,13.43,3.39],
    [-18.82,-2.36,4.52],[-14.28,-9.78,4.74],[-10.37,-10.97,4.74],
    [-5.62,-11.64,4.12],[-3.63,-10.38,3.34],[-2.51,-11.49,4.69],
    [.58,-12.07,3.87],[5.89,-11.24,3.56],[6.56,-9.95,2.31],
    [9.41,-12.04,3.36],[18.63,-8.92,5.13],[19.1,3.72,4.18],
    [14.73,2.26,2.12],[16.81,3.26,3.52],[7.95,9.11,1.77],
    [-14.04,1.92,2.81],[-12.36,6.66,2.54],[-6.58,9.34,1.44],
  ])plant(x,z,h,false,z>10?0x123329:undefined)
  for(let i=0;i<6200;i++){
    const x=range(-24,24),z=range(-17,16)
    if(z>7.72&&x>8.3&&x<14.4)continue
    if(z>9.45&&abs(x)<4.32)continue
    if(z>-13.5&&x>9.42&&x<15.24&&z<3.36)continue
    if(z>-.52&&z<6.14&&x>9.2&&x<16.45)continue
    if(z< -6.94&&z> -10.47&&x> -9.7&&x<10.36)continue
    if(z> -4.13&&z<.92&&x< -12)continue
    const d=roadDistance(x,z),b=bank(x,z)
    if(b<.45||d<1.62||vd(x,z)<.44||padDist(x,z)<1.97)continue
    if(watch.some(([u,v,,w])=>hypot(u-x,v-z)<w+.94))continue
    const ridge=clamp((abs(x)-12)*.19+Math.max(-z-6.3,z-7.5)*.24+sin(x*1.25+z*.7)*.34)
    if(rnd()>ridge*ridge*.87)continue
    const y=height(x,z,b,d),rock=surfaceY(x,z)
    if(y>4.24||rock>y+.58)continue
    const h=range(1.63,4.37)*(.63+.37*ridge)*(1-.59*ramp(1.26,4.9,y))
    if(z> -9&&z<9.3&&abs(x)<12.91)continue
    if(d<1.52+h*.42&&roadDistance(x,z-h*.63)<d)continue
    if(forest.some(p=>hypot(p.x-x,p.z-z)<.227*(p.h+h)))continue
    const gold=rnd()<.117&&z>-11
    plant(x,z,h,gold,gold?undefined:rnd()<.47?0x234d46:undefined)
  }
  return forest
}
