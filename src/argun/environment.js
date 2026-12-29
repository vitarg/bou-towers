import * as T from 'three'

const {PI,sin,cos}=Math
const {toHalfFloat}=T.DataUtils
const width=256,height=width/2
const luminance=c=>.2126*c.r+.7152*c.g+.0722*c.b
const longitude=(x,z)=>Math.floor(width*(.5+Math.atan2(z,x)/(2*PI)))%width

// Project the real ridges from the middle of the valley once. The panorama
// uses the same longitude and south-to-north row order as Three's equirectUv.
function skyline(scene){
  const crest=new Float32Array(width)
  const {attributes:{position:points},userData}=scene.getObjectByName('ridges').geometry
  const count=userData?.ridgeCount??points.count
  for(let i=0;i<count;i++){
    const x=points.getX(i),y=points.getY(i)-1.5,z=points.getZ(i)
    if(y<=0)continue
    const column=longitude(x,z)
    crest[column]=Math.max(crest[column],y/Math.sqrt(x*x+y*y+z*z))
  }
  return crest
}

function panorama({sun,scene},sky,hemisphere,crest,weather){
  const snow=weather===2,rain=snow?0:weather
  const disk=sky.sunDirection.value.clone()
  const tint=sky.sunTint.value
  // At dawn and dusk the disk drops behind the ridge. The haze there keeps
  // a soft orange glow instead of the full reflection of the bright core.
  const clearance=disk.y-crest[longitude(disk.x,disk.z)]
  const visible=T.MathUtils.smoothstep(clearance,-.09,.025)
  const core=tint.clone().lerp(new T.Color(0xffffff),.3).multiplyScalar(3*visible)
  const haze=scene.fog.color
  const blue=hemisphere.color.clone().lerp(sky.high.value,.48)
  const rim=sky.low.value.clone().lerp(haze,snow?.64:.3+.62*rain)
  const ground=hemisphere.groundColor.clone().multiplyScalar(.78)
  const peak=haze.clone().lerp(blue,snow?.65:.16)
  const pixels=new Uint16Array(width*height*4)
  const c=new T.Color(),band=new T.Color()
  const horizontal=new Float32Array(width)
  const strength=sun.intensity*(snow?.57:1-.78*rain)
  for(let i=0;i<width;i++){
    const angle=((i+.5)/width-.5)*2*PI
    horizontal[i]=disk.x*cos(angle)+disk.z*sin(angle)
  }
  let energy=0,area=0
  for(let j=0;j<height;j++){
    const elevation=((j+.5)/height-.5)*PI
    const y=sin(elevation),radius=cos(elevation)
    if(y<0)band.copy(ground).lerp(haze,.4*(1+y)**6)
    else band.copy(rim).lerp(blue,T.MathUtils.smoothstep(y,.02,.43))
    for(let i=0;i<width;i++){
      c.copy(band)
      if(y>=0){
        if(y<crest[i])c.copy(haze).lerp(peak,y/crest[i])
        const distance=1-(radius*horizontal[i]+y*disk.y)
        const glow=strength*(.18*Math.exp(-14*distance)+.4*Math.exp(-480*distance))
        const light=strength*Math.exp(-640*distance)
        c.r+=tint.r*glow+core.r*light
        c.g+=tint.g*glow*.71+core.g*light
        c.b+=tint.b*glow*.61+core.b*light
      }
      const offset=4*(j*width+i)
      pixels[offset]=toHalfFloat(c.r)
      pixels[offset+1]=toHalfFloat(c.g)
      pixels[offset+2]=toHalfFloat(c.b)
      pixels[offset+3]=toHalfFloat(1)
      energy+=radius*luminance(c)
      area+=radius
    }
  }
  // WebGLRenderer filters this HDR source into a PMREM on first use and
  // releases the filtered target along with the source on texture.dispose().
  const map=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.HalfFloatType)
  map.mapping=T.EquirectangularReflectionMapping
  map.colorSpace=T.LinearSRGBColorSpace
  map.wrapS=T.RepeatWrapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return {map,mean:energy/area,disk}
}

export function environment(view,sky,hemisphere){
  const {scene,renderer}=view
  const turn=new T.Quaternion(),disk=sky.sunDirection.value
  let crest,source,hour,season,previous
  function dispose(){
    source?.map.dispose()
    source=null
    scene.environment=null
    scene.environmentRotation.set(0,0,0)
  }
  function update(phase,weather,intensity){
    if(view.lowDetail||!renderer.extensions.has('EXT_color_buffer_float')){
      if(source)dispose()
      hemisphere.intensity=intensity
      return
    }
    // Keep the glint on the moving disk between convolutions. Limit the
    // rotation to five degrees and restore the exact skyline at rest. Around
    // noon the palette changes even while the disk hardly moves.
    const settled=phase===previous||phase===view.director?.choice
    if(!source||weather!==season||source.disk.dot(disk)<cos(PI/36)||
      Math.abs(phase-hour)>=.1||settled&&phase!==hour){
      dispose()
      crest??=skyline(scene)
      source=panorama(view,sky,hemisphere,crest,weather)
      scene.environment=source.map
      hour=phase
      season=weather
    }else if(previous!==phase){
      scene.environmentRotation.setFromQuaternion(turn.setFromUnitVectors(source.disk,disk))
    }
    previous=phase
    // Three multiplies environment radiance by PI for diffuse irradiance.
    // Replace part of the existing fill while preserving its average energy.
    const fill=(luminance(hemisphere.color)+luminance(hemisphere.groundColor))*.5
    hemisphere.intensity=.55*intensity
    scene.environmentIntensity=.45*intensity*fill/(PI*source.mean)
  }
  update.dispose=dispose
  return update
}
