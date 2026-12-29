// Only changes of weather are recorded. Integrate their durations against
// the battle clock so paused frames and a seek never add another layer.
export class WeatherHistory {
  changes=[]
  update(stage,time){
    const view=stage.view??stage
    const choice=view.options?.weather??0
    const original=view.director?.previous?.weather
    this.preview=original!==undefined&&original!==choice?choice:undefined
    if(stage.view||original!==undefined)return
    const last=this.changes.at(-1)
    if(last&&(time<last.t||last.choice===choice))return
    if(last?.t===time)this.changes.pop()
    if(this.changes.at(-1)?.choice!==choice){
      this.changes.push({t:this.changes.length?time:0,choice})
      if(this.changes.length>96)this.changes.shift()
    }
  }
  at(time){
    return this.preview??this.changes.findLast(c=>c.t<=time)?.choice??0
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
