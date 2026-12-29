import {CatmullRomCurve3,Vector3} from 'three'

export const standLenses=['river','guard','ropes','water','hearth','summit','beacons','tower','highlands','yard','field','portrait']

// Eye, subject and vertical field of view for landscape and portrait. The
// third value is the plane of focus. Keep the low lenses in the river gorge
// to leave room for every possible combination of towers on the near bank.
const views={
  river:[
    [9.58,2.54,10.48, 11.81,2.58,-.65,45],
    [11.42,2.26,11.42, 14.23,.99,1.51,67.1],11.32,
  ],
  guard:[
    [11.98,.83,-.47, 11.88,1.16,-6.45,49],
    [11.9,1.09,1.71, 11.94,.98,-6.45,74],6.15,
  ],
  ropes:[
    [11.02,1.34,11.94, 10.63,.66,6.56,43],
    [10.6,2.13,13.23, 10.6,.68,6.56,74],5.63,
  ],
  hearth:[
    [13.72,4.96,-.12, 16.92,4.42,-1.05,32],
    [12.87,5.22,.19, 17.03,4.43,-1.15,49.4],3.52,
  ],
  summit:[
    [10.67,5.84,4.32, 21.87,14.32,-49,24],
    [10.68,6.85,4.55, 22.42,11.9,-51,47],54,
  ],
  beacons:[
    [-12.49,6.42,7.42, 1.88,5.16,-11.89,39.6],
    [-13.31,7.76,-1.34, 3.38,4.,-7.5,35],19.38,
  ],
  battery:[
    [-13.54,7.16,-1.27, .61,4.93,-12.52,49.12],
    [-13.04,7.36,-2.61, 2.85,4.66,-10.07,42],15.14,
  ],
  tower:[
    [-8.38,3.66,4.58, -13.1,2.45,-4.74,46],
    [-8.83,4.72,4.77, -13.38,2.44,-5.34,66],10.14,
  ],
  home:[
    [-10.77,4.86,1.48, -16.14,3.04,-2.41,72],
    [-9.86,5.91,4.42, -14.81,.61,-4.11,87.6],7.6,
  ],
  highlands:[
    [.28,9.83,25.89, .04,4.38,-4.51,46.13],
    [-10.93,10.75,22.54, -3.76,3.71,-3.86,66],27.5,
  ],
}

export function standView(b,shot,won){
  const built=i=>b.pads[i].tower
  if(shot==='tower'&&(won||[6,7,8,9].some(built)))return views.home
  if(shot==='beacons'&&[1,4,5,7,8,9].some(built))return views.battery
  return views[shot]
}

const path=points=>new CatmullRomCurve3(points.map(p=>new Vector3(...p)),false,'catmullrom',.45)
const track=path([
  [],[-10.33,5.48,1.31],[-9.04,6.48,1.02],[-7.87,7.8,2.24],
  [-5.62,8.94,5.04],[-3.13,9.3,9.19],[.71,9.94,13.54],
  [2.67,12.25,18.76],[1.75,18.3,24.06],[],
])
const subject=path([
  [],[-15.04,2.95,-4.02],[-13.94,3.28,-5.34],[-12.93,3.75,-6.88],
  [-10.32,4.21,-7.84],[-6.94,4.59,-8.32],[-2.42,4.79,-9.23],
  [1.34,4.05,-7.9],[3.26,2.4,-4.6],[],
])

export function homecoming(view,cam,target,p){
  if(p>0&&p<1){
    const fromWest=view.vertical
    const tall=Math.max(0,Math.min(1,(1.4-view.w/view.h)*1.3))
    track.points[0].copy(cam.position)
    subject.points[0].copy(target)
    track.points[1].set(-10.33+.94*tall,5.48+.85*tall,1.31+2.06*tall)
    track.points[2].set(-9.04+.36*tall,6.48+.49*tall,1.02+1.53*tall)
    subject.points[1].set(-15.04+.93*tall,2.95-1.42*tall,-4.02-.67*tall)
    track.points[8].set(fromWest?-13:1.75,18.3,fromWest?14.1:24.06)
    subject.points[8].set(fromWest?-1.31:3.26,2.4,fromWest?-.62:-4.6)
    track.points[9].copy(view.camera.position)
    subject.points[9].copy(view.center)
    track.getPoint(p,cam.position)
    subject.getPoint(p,target)
  }else if(p>=1){
    cam.position.copy(view.camera.position)
    target.copy(view.center)
  }
  cam.lookAt(target)
}
