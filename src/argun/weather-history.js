// Only changes of weather are recorded. Integrate their durations against
// the battle clock so paused frames and a seek never add another layer.
export class WeatherHistory {
  changes=[]
  update(stage,time){
    const view=stage.view??stage
    const choice=view.options?.weather??0
    const original=view.director?.previous?.weather
    this.preview=original!==undefined&&original!==choice?choice:undefined
    // A live photo before a wave can run through several changes of weather.
    // Discard those changes on exit, even if the player picked clear skies again.
    if(original===undefined)this.photo=null
    if(stage.view)return
    if(original!==undefined){
      if(view.b.paused||view.director.hold)return
      if(this.preview===undefined&&!this.photo)return
      this.photo??=this.changes.slice()
    }
    const changes=this.photo??this.changes
    const last=changes.at(-1)
    if(last&&(time<last.t||last.choice===choice))return
    if(last?.t===time)changes.pop()
    if(changes.at(-1)?.choice!==choice){
      changes.push({t:changes.length?time:0,choice})
      if(changes.length>96)changes.shift()
    }
  }
  at(time){
    return this.preview??this.changes.findLast(c=>c.t<=time)?.choice??0
  }
  // The sky darkens first. In a frozen photo, show the selected weather
  // immediately without writing the preview into the battle's history.
  rain(time){
    if(!this.photo&&this.preview!==undefined)return 1
    const start=(this.photo??this.changes).findLast(c=>c.t<=time)?.t??0
    const t=Math.max(0,Math.min(1,(time-start)/9))
    return .035+.965*t*t*(3-2*t)
  }
  // Villagers have nine seconds of work in either direction. A warning
  // interrupts the trip until they have walked back after the all-clear.
  shelter(time,alerts){
    if(!this.photo&&this.preview!==undefined)return Number(!!this.preview)
    const changes=this.photo??this.changes
    let work=0
    for(let i=0;i<changes.length;i++){
      const {t,choice}=changes[i]
      if(t>=time)break
      const to=Math.min(time,changes[i+1]?.t??time)
      let dt=to-t
      for(const {start,end} of alerts){
        if(start>=to)break
        dt-=Math.max(0,Math.min(end+1.8,to)-Math.max(start,t))
      }
      work=Math.max(0,Math.min(9,work+(choice?dt:-dt)))
    }
    return work/9
  }
  amount(start,time,kind,fill,drain){
    if(time<=start)return 0
    if(this.preview!==undefined)return this.preview===kind?Math.min(1,(time-start)/fill):0
    let level=0
    for(let i=0;i<this.changes.length;i++){
      const {t,choice}=this.changes[i]
      if(t>=time)break
      const next=Math.min(time,this.changes[i+1]?.t??time)
      const dt=next-Math.max(t,start)
      if(dt>0)level=Math.max(0,Math.min(1,level+dt*(choice===kind?1/fill:-1/drain)))
    }
    return level
  }
  wetness(time){
    return this.amount(0,time,1,2,16)
  }
  pool(start,time){
    return this.amount(start,time,1,3,22)
  }
  snow(start,time){
    return this.amount(start,time,2,7,10)
  }
}
