import {BufferGeometry,Float32BufferAttribute,Mesh} from 'three'

// Water carries three continuous flow parameters in the colour channel.
// Share each vertex across adjacent triangles. Each strip starts a separate
// grid so streams can break apart without a triangle spanning the gap.
export class WaterGrid {
  points=[]
  flow=[]
  indices=[]

  strip(width,reverse=false){
    const start=this.points.length/3
    return (x,y,z,u,v,w)=>{
      const d=this.points.length/3
      this.points.push(x,y,z)
      this.flow.push(u,v,w)
      if(d<start+width||(d-start)%width===0)return
      const a=d-width-1,b=d-1,c=d-width
      if(reverse)this.indices.push(a,c,b,c,d,b)
      else this.indices.push(a,b,c,b,d,c)
    }
  }

  mesh(parent,material,name,flat=false){
    let g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.points,3))
    g.setAttribute('color',new Float32BufferAttribute(this.flow,3))
    g.setIndex(this.indices)
    if(flat)g=g.toNonIndexed()
    g.computeVertexNormals()
    const surface=new Mesh(g,material)
    surface.name=name
    surface.receiveShadow=true
    parent.add(surface)
  }
}
