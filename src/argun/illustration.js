// Two print treatments of the moving scene. Both work from the same
// colour and depth as the main camera, before any HUD is drawn.
export const illustration=/*glsl*/`
  float tone(vec2 uv){return sqrt(max(.0,luminance(texture2D(beauty,uv).rgb)));}
  // Enter four overlapping sectors along the local edge, never across it.
  // Bright poppies, torch flames and river spray survive as accents.
  vec3 brushwork(vec3 c){
    vec2 paperUV=gl_FragCoord.xy*vec2(.004,.003);
    vec3 fibers=texture2D(field,paperUV).rgb-.5;
    float radius=clamp(.0042/texel.y,2.1,5.1)*(.87+fibers.r*.55)*pigment;
    vec2 dx=vec2(texel.x,0.)*radius*.53,dy=vec2(0.,texel.y)*radius*.53;
    float t=sqrt(max(.0,luminance(c)));
    float l=tone(uv0-dx),r=tone(uv0+dx),u=tone(uv0+dy),d=tone(uv0-dy);
    float sw=tone(uv0-dx-dy),se=tone(uv0+dx-dy);
    float nw=tone(uv0-dx+dy),ne=tone(uv0+dx+dy);
    vec2 g=vec2(r-l,u-d)*2.+vec2(ne+se-sw-nw,ne+nw-se-sw);
    float edge=clamp(length(g)*.94,.0,1.);
    float a=atan(g.y+.0001,g.x+.0002)+1.570796;
    a=mix(.62+3.1*fibers.r,a,smoothstep(.02,.26,edge));
    vec2 x=vec2(cos(a),sin(a));
    vec2 y=vec2(-x.y,x.x);
    x*=texel*radius*(1.+.42*edge);
    y*=texel*radius*(.86-.48*edge);
    vec3 sum=vec3(0.);
    float total=0.;
    const vec2 taps[6]=vec2[](vec2(.31,.17),vec2(.83,.22),vec2(.15,.83),
      vec2(.52,.56),vec2(.81,.76),vec2(1.13,.37));
    for(int i=0;i<4;i++){
      vec2 q=x*(i<2?-1.:1.);
      vec2 p=y*(i%2==0?1.:-1.);
      vec3 mean=c*2.;
      vec2 moments=vec2(t,t*t)*2.;
      for(int j=0;j<6;j++){
        vec2 s=taps[j];
        vec3 sampleColor=texture2D(beauty,uv0+q*s.x+p*s.y).rgb;
        float brightness=sqrt(max(.0,luminance(sampleColor)));
        mean+=sampleColor;
        moments+=vec2(brightness,brightness*brightness);
      }
      moments*=.125;
      float var=max(0.,moments.y-moments.x*moments.x);
      float weight=1./(1.+820.*var);
      weight*=weight;
      sum+=mean*weight;
      total+=weight;
    }
    vec3 outColor=sum/max(.00001,total)*.125;
    float speck=smoothstep(.036,.248,t-luminance(outColor)/max(.001,t));
    vec3 block=mix(c,outColor,.952-.511*speck);
    vec2 canvas=mat2(.8,.6,-.6,.8)*paperUV;
    vec3 tooth=texture2D(field,canvas*vec2(.61,1.52)+fibers.r*.026).rgb-.5;
    block*=1.+.108*fibers.g+.059*tooth.b+.088*fibers.r+.161*tooth.g;
    return block;
  }

  // Separated plates for a blue-black key, ochre, and a pale turquoise wash.
  // Keep the density of the hatching on the page as the camera moves.
  float hatch(float p,float width){
    float d=abs(fract(p)-.5);
    float aa=clamp(.54*fwidth(p),.025,.23);
    return 1.-smoothstep(width-aa,width+aa,d);
  }
  vec3 engraving(vec3 c,float z){
    float size=clamp(1./(840.*texel.y),.82,1.93);
    vec2 p=gl_FragCoord.xy/size;
    vec3 burr=texture2D(field,p*.0041).rgb-.5;
    vec3 pulp=texture2D(field,p*.00081).rgb-.5;
    vec2 delta=size*texel*(.86+.44*pulp.g);
    vec2 x=vec2(delta.x,0.),y=vec2(0.,delta.y);
    float above=tone(uv0+y), below=tone(uv0-y);
    float left=tone(uv0-x),right=tone(uv0+x);
    float edge=length(vec2(above-below,left-right));
    float a=linearZ(uv0+x)+linearZ(uv0-x)-z*2.;
    float b=linearZ(uv0+y)+linearZ(uv0-y)-z*2.;
    float jump=max(abs(a),abs(b));
    float rim=smoothstep(.082,.336,edge)*.87+smoothstep(.21,.82,jump)*.44;
    rim*=1.-smoothstep(34.,68.,z)*.38;
    float l=luminance(c);
    float grain=.14*burr.g+.083*burr.b+.059*pulp.r;
    float exposure=.38*smoothstep(.62,1.,phase);
    float value=l*(1.+exposure)+.4*grain+.053*(1.-smoothstep(.16,.47,l));
    float direction=p.y*.945-p.x*.329+1.26*pulp.r+.8*burr.r;
    float line=hatch(direction/3.64,.148);
    float crossline=hatch((dot(p,vec2(.422,.906))+.83*burr.r-.67*pulp.g)/4.21,.13);
    float wash=smoothstep(.15,.55,value+.03*burr.r);
    float sun=smoothstep(.44,.782,value);
    float gold=smoothstep(.098,.42,c.r-c.b)*smoothstep(.267,.439,l);
    float cyan=smoothstep(.023,.16,c.g-c.r)*smoothstep(.14,.37,l);
    vec3 ink=vec3(.049,.118,.168);
    vec3 shade=mix(vec3(.091,.184,.236),vec3(.403,.52,.52),wash);
    vec3 light=mix(vec3(.792,.749,.594),vec3(.989,.937,.782),sun);
    vec3 hue=mix(shade,light,smoothstep(.28,.65,value));
    vec3 sepia=mix(vec3(.592,.283,.132),vec3(1.,.844,.506),smoothstep(.274,.772,value));
    hue=mix(hue,sepia,.89*gold);
    hue=mix(hue,vec3(.123,.592,.632)*(.53+.81*value),cyan*.79);
    hue=mix(hue,vec3(1.,.97,.851),smoothstep(.721,.941,value));
    float carbon=line*.365*(1.-smoothstep(.34,.77,value));
    carbon+=crossline*.364*(1.-smoothstep(.166,.44,value));
    float weathered=smoothstep(.007,.16,value-grain);
    carbon+=smoothstep(.11,.84,rim+.17*grain)*.78;
    hue=mix(hue,ink,clamp(carbon,0.,.915));
    hue+=vec3(.064,.046,.014)*(pulp.r+grain)*weathered;
    hue+=vec3(.55,.54,.42)*grain;
    return hue;
  }
`
