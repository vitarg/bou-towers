function point(e) {
  return {id:e.pointerId,x:e.clientX,y:e.clientY}
}

export function heldForPreview(e,downAt) {
  return e.pointerType==='touch' && e.timeStamp-downAt>=300
}

export class Gestures {
  constructor(view) {
    this.view=view
    this.reset()
  }

  reset() {
    this.points=[]
    this.tap=null
  }

  get active() { return this.points.length>0 }
  get dragging() { return this.active && !this.tap }

  down(e) {
    const p=point(e)
    this.tap=this.active ? null : p
    this.downAt=e.timeStamp
    this.points.push(p)
  }

  withinTap(e) {
    return Math.hypot(e.clientX-this.tap.x,e.clientY-this.tap.y)<=(e.pointerType==='mouse' ? 4 : 9)
  }

  move(e) {
    const i=this.points.findIndex(p=>p.id===e.pointerId)
    if(i<0) return false
    const prev=this.tap || this.points[i]
    const p=this.points[i]=point(e)
    // Keep extra fingers up to date in case one of the first two is lifted.
    if(i>1 || (this.tap && this.withinTap(e))) return false
    this.tap=null
    const dx=p.x-prev.x, dy=p.y-prev.y
    if(!dx && !dy) return false
    const other=this.points[1-i]
    if(other) {
      const before=Math.hypot(prev.x-other.x,prev.y-other.y)
      const after=Math.hypot(p.x-other.x,p.y-other.y)
      this.view.pan(dx/2,dy/2)
      if(before && after && before!==after)
        this.view.zoomBy(after/before,(p.x+other.x)/2,(p.y+other.y)/2)
    } else this.view.pan(dx,dy)
    return true
  }

  up(e,preview=false) {
    const held=preview && heldForPreview(e,this.downAt)
    const pick=!held && this.tap?.id===e.pointerId && this.withinTap(e)
    this.cancel(e)
    return pick
  }

  cancel(e) {
    const i=this.points.findIndex(p=>p.id===e.pointerId)
    if(i<0) return
    this.points.splice(i,1)
    this.tap=null
  }
}
