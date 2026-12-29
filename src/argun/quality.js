// Measure real frame intervals, not game time. Ignore the slowest sample
// (typically shader compilation) and require headroom before going back up.
export class FrameBudget {
  level=0
  constructor(){
    this.reset()
  }

  reset(){
    this.duration=this.longest=this.frames=0
  }

  add(dt){
    if(!(dt>0))return false
    this.duration+=dt
    this.longest=Math.max(this.longest,dt)
    this.frames++
    if(this.duration<1.6 || this.frames<8)return false
    const ms=(this.duration-this.longest)*1000/(this.frames-1)
    const previous=this.level
    // Keep a 30 Hz display at native quality, but step down before a
    // sustained miss of that budget turns the camera into a slideshow.
    if(ms>36) this.level=ms>65?2:Math.min(2,this.level+1)
    else if(this.duration<6 && this.level && ms<19)return false
    else if(ms<19) this.level=Math.max(0,this.level-1)
    this.reset()
    return previous!==this.level
  }
}
