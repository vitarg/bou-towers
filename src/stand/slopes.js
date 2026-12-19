import {Color,Ray,Vector3} from 'three'

// Keep the saddle above the stone bridge clear. It frames the high peak
// from the river and gives the second watch a clean silhouette.
const shoulders=[
  [-22.84,-13.7,3.69,2.13],[-16.68,-14.43,3.12,2.47],
  [-12.03,-15.31,2.38,4.6],[-8.23,-15.78,2.14,3.35],
  [-2.8,-14.6,2.46,2.67],[1.84,-16.3,3.91,4.13],[6.36,-15.74,2.69,3.28],
  [10.33,-16.57,2.88,2.72],[20.56,-14.89,3.62,5.37],[22.87,-10.51,3.14,3.73],
]

// The white rock above the lower road is a landmark and a place to stand.
// Use its actual triangles for both a click through the camera and a footstep.
// Store only this outcrop, never the transient construction mesh of the map.
function ledges(layer,start){
  const triangles=[]
  for(let i=start;i<layer.offset;i+=9){
    const read=n=>new Vector3().fromArray(layer.positions,i+n)
    triangles.push([read(0),read(3),read(6)])
  }
  const ray=new Ray(),point=new Vector3()
  function pick(eye,aim){
    ray.origin.copy(eye)
    ray.direction.subVectors(aim,eye).normalize()
    let nearest=Infinity,hit
    for(const [a,b,c] of triangles){
      if(ray.intersectTriangle(a,b,c,false,point)){
        const d=eye.distanceToSquared(point)
        if(d<nearest){
          nearest=d
          hit=point.clone()
        }
      }
    }
    return hit
  }
  const above=new Vector3(),below=new Vector3()
  function height(x,z){
    if(x<12.36||x>15.7||z<4.2||z>10.9)return -Infinity
    return pick(above.set(x,8,z),below.set(x,-2,z))?.y??-Infinity
  }
  return {pick,height}
}

export const slopes={
  // Leave the upstream face of the first watch exposed.
  height(x,z,h){return x>15.34&&x<18.89&&z> -2.72&&z<2.8?h*.27:h},
  shoulders,
  ledge(layer,slab,{ao,height}){
    const chalk=new Color(0xffe6c6).multiplyScalar(1.86)
    const vein=new Color(0xffdab2).multiplyScalar(1.39)
    const start=layer.offset
    for(const [x,z,w,h,d,az,lean,tone,shelf] of [
      [13.66,5.24,.72,2.21,.66,.35,.13,chalk,true],[13.16,5.37,.46,1.35,.41,.26,.24,chalk],
      [13.94,5.76,.55,.72,.28,-.35,.26,vein],[14.43,5.37,.48,1.08,.67,.29,.12,vein],
      [13.87,9.19,.84,1.62,.63,.17,.23,chalk],[13.24,9.1,.48,.76,.44,.47,.21,chalk],
      [14.57,9.43,.57,.97,.72,.29,.16,vein],[13.65,8.7,.44,.47,.28,.19,.28,vein],
    ]){
      slab(x,height(x,z)-h*.16,z,w,h,d,az,lean,tone,1,w,shelf)
      ao(x,z,w*1.74,.44)
    }
    // Low steps on the upstream approach give a continuous slope to
    // someone arriving from the shallows.
    for(const [x,z,r,h] of [[12.86,5.08,.32,.49],[13.07,5.05,.39,.82],[13.28,5.15,.42,1.19]]){
      slab(x,-.5,z,r,h,.4,.29,.12,vein,1,r)
    }
    return ledges(layer,start)
  },
}
