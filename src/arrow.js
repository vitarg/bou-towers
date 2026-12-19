import * as T from 'three'

// One shaft from the bowstring to the road. Its origin is the steel point,
// local +Z follows the flight and the nock is exactly one draw behind it.
export const arrowLength=.63
const {sin,cos}=Math,TAU=2*Math.PI

function shaft(){
  const pos=[],rgb=[]
  function face(p,q,r,colour){
    pos.push(...p,...q,...r)
    const c=new T.Color(colour)
    for(let i=0;i<3;i++)rgb.push(c.r,c.g,c.b)
  }
  for(let i=0;i<6;i++) {
    const at=(k,r,d)=>[cos(k*TAU/6)*r,sin(k*TAU/6)*r,d]
    const p=at(i,.012,-arrowLength),q=at(i+1,.012,-arrowLength)
    const r=at(i,.012,-.075),s=at(i+1,.012,-.075)
    face(p,q,r,0x966233)
    face(q,s,r,0xba8144)
    face(at(i,.033,-.092),at(i+1,.033,-.092),[0,0,0],0xb3b6b3)
    if(i%2===0){
      face(at(i,.011,-.461),at(i,.047,-.539),at(i,.011,-.61),0xffe6b5)
      face(at(i,.011,-.61),at(i,.047,-.539),at(i,.044,-.598),0xc74822)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  return geo
}

export const arrowGeometry=shaft()
export const arrowMaterial=new T.MeshLambertMaterial({
  vertexColors:true,side:T.DoubleSide,emissive:0x3e2911
})
