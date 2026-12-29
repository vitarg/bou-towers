import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arrowGeometry, arrowLength, arrowMaterial } from './arrow.js';
import { createZelimkhan } from './zelimkhan.js';

const tau = Math.PI * 2;
const ivory = 0xffecc4, gold = 0xf3b84e, red = 0xd13826, ink = 0x1b1b22;
const boot = 0x30222a, leather = 0x683722, skin = 0xc88558, hair = 0x38211d;
const steel = 0xc8d7dc, wood = 0x975029;
const up = new THREE.Vector3(0, 1, 0);
const parts = new Map();
export const unitMaterials = Array.from({length: 7}, (_, i) =>
  new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.88,
    emissive: 0xff7443, emissiveIntensity: i * 0.24}));

// Each articulated part is baked once, including all its fabric and metal details.
class Part {
  shapes = [];

  add(shape, color, position, tilt, stretch) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute('uv');
    if (stretch) g.scale(...stretch);
    // Bake warm highlights and cool hems into each piece once. Faces keep
    // their uniform colour, including in the low camera along the road.
    const rgb = new THREE.Color(color);
    const v = g.attributes.position;
    const colors = new Float32Array(v.count * 3);
    g.computeBoundingBox();
    const {min,max} = g.boundingBox;
    for (let i=0; i<v.count; i++) {
      const shade = color === skin ? 0 : (v.getY(i)-min.y)/Math.max(.001,max.y-min.y) - .55;
      colors[3*i] = rgb.r * (1 + shade*.43);
      colors[3*i+1] = rgb.g * (1 + shade*.35);
      colors[3*i+2] = rgb.b * (1 + shade*.21);
    }
    if (tilt?.isQuaternion) g.applyQuaternion(tilt);
    else if (tilt) g.rotateX(tilt[0]).rotateY(tilt[1]).rotateZ(tilt[2]);
    g.translate(...position);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.shapes.push(g);
  }

  box(c, at, size, tilt) {
    this.add(new THREE.BoxGeometry(...size), c, at, tilt);
  }

  oval(c, at, size, tilt) {
    this.add(new THREE.DodecahedronGeometry(1), c, at, tilt, size);
  }

  taper(c, at, bottom, top, height, depth = 1, sides = 8, tilt) {
    this.add(new THREE.CylinderGeometry(top, bottom, height, sides), c, at, tilt, [1,1,depth]);
  }

  // Cross sections from sole to cuff or hem to shoulder. Offsetting a
  // section in depth lets the toe and heel follow the same ankle joint.
  profile(c, at, rows, sides = 10, tilt) {
    const positions = [], indices = [];
    for (const [y, w, d, z = 0] of rows) {
      for (let i=0; i<sides; i++) {
        const a = (i+.5)*tau/sides;
        positions.push(w*Math.sin(a),y,z+d*Math.cos(a));
      }
    }
    const top = (rows.length-1)*sides;
    for (let i=0; i<sides; i++) {
      const j = (i+1)%sides;
      for (let k=0; k<top; k+=sides) {
        const a=k+i, b=k+j;
        indices.push(a,b,a+sides,b,b+sides,a+sides);
      }
      if (i && j) indices.push(0,j,i,top,top+i,top+j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    this.add(g,c,at,tilt);
  }

  link(c, a, b, r, end = r, sides = 6) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const g = new THREE.CylinderGeometry(end, r, axis.length(), sides);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, axis.normalize());
    this.add(g, c, a.map((v, i) => (v + b[i]) / 2), rotation);
  }

  bake() {
    const g = mergeGeometries(this.shapes);
    g.computeVertexNormals();
    return g;
  }
}

function shoe(p, at, yaw = 0) {
  const tilt = [0,yaw,0];
  p.profile(ink,at,[[-.032,.053,.092,.03],[-.016,.057,.097,.03]],8,tilt);
  p.profile(boot,at,[[-.016,.056,.097,.03],[.017,.054,.091,.029],
    [.04,.05,.058,-.003],[.066,.046,.048,-.008]],8,tilt);
}

export function sentryBootGeometry() {
  return geometry('sentry-boot',p => {
    shoe(p,[0,.032,0]);
    p.taper(boot,[0,.129,0],.047,.066,.192,1.08);
    p.taper(leather,[0,.205,0],.069,.072,.028,1.06);
  });
}

function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
}

function geometry(key, sculpt) {
  if (!parts.has(key)) {
    const model = new Part();
    sculpt(model);
    parts.set(key, model.bake());
  }
  return parts.get(key);
}

function part(parent, key, position, sculpt) {
  const mesh = new THREE.Mesh(geometry(key, sculpt), unitMaterials[0]);
  mesh.name = key;
  mesh.position.set(...position);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Origin at the neck, +Z forwards. Keep faces blank across all units.
function head(p, kind) {
  const local = ['archer', 'rifle', 'cannon'].includes(kind);
  const guard = kind === 'guard', officer = kind === 'officer';
  const beard = local || guard;
  p.profile(skin,[0,0,.013],[[0,.07,.07],[.047,.098,.1],[.12,.108,.103],[.17,.102,.091]],12);
  p.oval(hair, [0,.091,-.05], [.11,.106,.08]);
  for (const s of [-1,1]) p.oval(skin, [s*.103,.069,.004], [.019,.031,.023]);
  if (beard) p.profile(hair,[0,0,.04],[[-.047,.053,.052,.022],[-.008,.091,.079,.011],[.045,.103,.086]],10);
  if (local) {
    const fur = kind === 'cannon' ? 0xc6ae83 : kind === 'archer' ? 0x43332a : 0x2a2331;
    const top = kind === 'rifle' ? .319 : kind === 'cannon' ? .273 : .297;
    p.profile(fur,[0,0,-.008],[[.14,.122,.125],[.177,.149,.143],
      [top-.033,.145,.143],[top,.117,.118]],13);
    p.taper(kind==='cannon' ? 0x92562e : fur,[0,top,-.008],.114,.09,.014,1,12);
    for (let i=0; i<14; i++) {
      const a=i*tau/14;
      p.link(fur,[.124*Math.sin(a),.145+.009*Math.cos(5*a),.122*Math.cos(a)-.008],
        [.128*Math.sin(a+.09),.208+.018*Math.sin(3*a),.127*Math.cos(a+.09)-.008],.02,.022,4);
    }
    return;
  }
  p.taper(ink,[0,.14,.08],.107,.11,.016,.79,10,[.12,0,0]);
  p.profile(ink,[0,0,0],[[.136,.119,.114],[.164,.132,.122],[.289,.155,.145],[.315,.153,.143]],12);
  p.taper(boot,[0,.158,0],.135,.135,.022,.94,12);
  p.profile(officer ? gold : red,[0,0,0],[[.289,.16,.15],[.314,.159,.149]],12);
  p.taper(kind === 'cavalry' ? red : ink,[0,.317,0],.149,.146,.009,.94,12);
  p.box(gold,[0,.217,.136],[.059,.063,.017],[.15,0,Math.PI/4]);
  p.box(0xb3722a,[0,.216,.147],[.027,.03,.008],[.15,0,Math.PI/4]);
  for (const s of [-1,1]) {
    p.link(gold,[s*.12,.257,.078],[s*.075,.194,.127],.007);
    p.link(gold,[s*.075,.194,.127],[0,.174,.133],.007);
  }
  if (guard || officer) {
    const plume = guard ? red : ivory;
    p.taper(gold,[0,.329,.096],.026,.036,.055);
    p.profile(plume,[0,0,0],[[.345,.027,.028,.096],[.423,.059,.069,.059],
      [.489,.064,.082,.005],[.532,.021,.063,-.048],[.541,.005,.014,-.104]],7);
  } else p.oval(red,[0,.341,.085],[.044,.045,.044]);
}

function tunic(p, kind) {
  const guard = kind === 'guard', officer = kind === 'officer';
  const riding = kind === 'cavalry' || officer;
  const coat = riding ? 0x22447b : guard ? 0x143e3b : 0x194336;
  p.profile(coat,[0,0,0],[[-.071,.177,.14,-.018],[.05,.133,.114],
    [.228,.182,.13],[.274,.18,.116],[.302,.112,.09]]);
  p.profile(guard ? 0xb1813d : boot,[0,0,0],[[-.073,.18,.144,-.018],[-.056,.174,.141,-.016]]);
  p.taper(red,[0,.298,0],.114,.1,.047,.89);
  p.profile(riding ? red : ivory,[0,0,0],[[.038,.144,.123],[.085,.15,.124]]);
  p.box(gold,[0,.06,.123],[.069,.046,.019]);
  p.box(0x9b5623,[0,.06,.135],[.042,.024,.007]);
  for (const s of [-1,1]) {
    p.taper(guard || riding ? gold : red,[s*.162,.276,0],.082,.073,.043,1.14,8,[0,0,-s*.2]);
    p.link(guard || riding ? ivory : 0xff7051,[s*.094,.303,.055],[s*.215,.278,.057],.011,.012,5);
    if (riding) {
      for (let i = 0; i < 4; i++) {
        p.link(gold,[0,.112+i*.04,.131],[s*(.083+i*.01),.132+i*.04,.103],.009);
      }
    } else {
      p.link(ivory,[s*.127,.298,.087],[0,.165,.141],.025,.024,4);
      p.link(ivory,[0,.165,.141],[-s*.094,.075,.105],.024,.024,4);
    }
  }
  if (!riding) {
    p.box(leather, [0,.179,-.147],[.286,.239,.107]);
    p.link(guard ? 0xd0b790 : 0x938678,[-.177,.306,-.153],[.177,.306,-.153],.072,.072,9);
    for (const s of [-1,1]) p.box(boot, [s*.095,.221,-.173],[.03,.286,.104]);
    p.box(boot, [-.134,.024,.079],[.103,.091,.095]);
    p.box(leather,[-.134,.044,.13],[.108,.047,.021]);
    p.box(gold,[-.134,.023,.144],[.018,.021,.008]);
    p.box(gold,[0,.165,.149],[.04,.04,.012],[0,0,.785]);
    for(const s of [-1,1]) {
      p.link(boot,[s*.099,.286,-.147],[s*.099,.286,-.224],.012);
      p.box(leather,[s*.096,.186,-.204],[.035,.053,.014]);
    }
  }
  return coat;
}

// Two-link inverse kinematics lets feet stay on the ground through the stance.
function stride(upper, lower, a, b, down, forward, sign) {
  const cos = THREE.MathUtils.clamp((down*down + forward*forward - a*a - b*b)/(2*a*b), -1, 1);
  const angle = sign * Math.acos(cos);
  upper.rotation.x = -Math.atan2(forward, down) - Math.atan2(b*Math.sin(angle), a + b*cos);
  lower.rotation.x = angle;
}

// A shorter, unarmed figure for the village. Both hands hold the same jug.
export function createVillager(potter = false) {
  const root = group(), cloth = potter ? 0xb94f29 : 0x167771, sash = potter ? 0xf1d190 : 0xe7a342;
  const outfit = potter ? 'potter-coat' : 'villager';
  const body = part(root,outfit,[0,.25,0],p => {
    p.profile(cloth,[0,0,0],[[-.095,.121,.1],[.032,.086,.074],[.17,.113,.087],[.206,.085,.069]]);
    p.profile(sash,[0,0,0],[[-.093,.124,.103],[-.077,.12,.1]]);
    p.profile(sash,[0,0,0],[[.015,.096,.082],[.047,.096,.081]]);
    p.profile(sash,[0,0,0],[[.19,.102,.081],[.213,.081,.067]]);
    if(potter) {
      p.box(0x653c28,[0,.088,.081],[.124,.142,.019]);
      p.box(0x8c512e,[0,-.016,.092],[.163,.118,.016],[-.21,0,0]);
      for (const s of [-1,1]) p.link(leather,[s*.078,.198,.034],[s*.049,.145,.082],.011);
    } else {
      p.link(ivory,[-.082,.182,.057],[0,.111,.094],.017,.014,4);
      p.link(ivory,[0,.111,.094],[.062,.037,.069],.014,.012,4);
      p.box(sash,[-.067,-.007,.066],[.026,.092,.017],[-.29,0,-.18]);
    }
  });
  const head = part(body,outfit+'-head',[0,.202,0],p => {
    p.profile(skin,[0,0,.008],[[0,.047,.045],[.033,.067,.067],[.114,.076,.073],[.141,.06,.059]]);
    p.oval(hair,[0,.076,-.039],[.077,.083,.051]);
    if(potter) {
      p.profile(0xe4c89e,[0,0,0],[[.114,.093,.091],[.164,.096,.097],[.202,.061,.06]]);
      p.profile(0x9b4424,[0,0,0],[[.135,.098,.098],[.151,.1,.101]]);
    } else {
      p.profile(ivory,[0,0,0],[[.113,.092,.093],[.155,.096,.099],[.189,.085,.089],[.208,.05,.058]]);
      p.profile(0xe3c68d,[0,0,0],[[.12,.096,.097],[.137,.098,.1]]);
      p.profile(ivory,[.018,0,0],[[-.082,.021,.014,-.122],[-.044,.047,.018,-.111],
        [.079,.054,.03,-.084],[.148,.047,.029,-.069]],7,[0,0,.2]);
    }
  });
  const arms = part(body,outfit+'-arms',[0,.186,0],p => {
    for (const s of [-1,1]) {
      p.link(cloth,[s*.089,0,0],[s*.121,-.128,.034],.044,.037);
      p.link(cloth,[s*.121,-.128,.034],[s*.083,-.155,.18],.037,.029);
      p.link(sash,[s*.095,-.147,.134],[s*.089,-.152,.156],.035,.034);
      p.oval(skin,[s*.083,-.155,.18],[.031,.037,.036]);
    }
  });
  const jug = part(arms,'water-jug',[0,-.155,.18],p => {
    p.profile(0xc3612f,[0,0,0],[[-.085,.049,.049],[-.06,.067,.067],
      [-.011,.086,.086],[.019,.081,.081],[.049,.048,.048],[.068,.046,.046]],12);
    for (const s of [-1,1]) {
      p.link(0x9c461a,[s*.045,.055,0],[s*.092,.045,0],.012);
      p.link(0x9c461a,[s*.092,.045,0],[s*.09,0,0],.012);
    }
    p.taper(0xffcb71,[0,.068,0],.057,.059,.018,1,12);
    p.profile(0xf5bd69,[0,0,0],[[-.012,.089,.089],[.002,.087,.087]],12);
    p.taper(0x502719,[0,.078,0],.044,.044,.004,1,12);
  });
  const water = part(jug,'jug-water',[0,.081,0],p => p.taper(0x55bdb9,[0,0,0],.042,.042,.004));
  const legs = [-1,1].map(s => {
    const thigh = part(root,outfit+'-thigh',[s*.048,.25,0],p => p.taper(cloth,[0,-.06,0],.034,.046,.128));
    const calf = part(thigh,'villager-calf',[0,-.119,0],p => {
      p.taper(boot,[0,-.055,0],.027,.04,.119);
      p.profile(boot,[0,-.106,.013],[[-.023,.035,.057],[.004,.036,.055],[.032,.031,.034,-.012]],8);
    });
    return { s, thigh, calf };
  });
  function animate(phase, walking, slope, lift, dip, full) {
    const wave = Math.sin(phase)*walking;
    body.position.y = .248 - .014*wave*wave;
    body.rotation.x = .055*walking + .52*dip;
    head.rotation.x = -.36*dip;
    arms.rotation.x = -1.12*lift - .46*dip;
    jug.rotation.x = -body.rotation.x - arms.rotation.x + 1.94*dip;
    water.visible = full;
    for (const {s,thigh,calf} of legs) {
      const swing = Math.max(0,s*Math.cos(phase))*walking;
      const z = .097*s*wave;
      thigh.position.y = body.position.y;
      stride(thigh,calf,.119,.106,body.position.y-.023-.058*swing-z*slope,z,1);
    }
  }
  return { root, animate };
}

// The left forearm carries the shield. The musket stays in the right hand.
// The raised boss at local +Z is also the arrow's contact point.
function guardArm(body) {
  part(body,'guard-arm',[-.17,.239,0],p => {
    p.link(0x194336,[0,.018,0],[-.059,-.141,-.014],.063,.052);
    p.link(0x194336,[-.059,-.141,-.014],[-.054,-.109,.112],.053,.046);
    p.link(red,[-.054,-.109,.104],[-.049,-.088,.143],.052);
    p.oval(skin,[-.049,-.079,.163],[.041,.051,.041]);
  });
  const shield = part(body,'buckler',[-.268,.181,.216],buckler);
  shield.rotation.order = 'YXZ';
  return shield;
}

function buckler(p) {
  const disk = (c,a,b,r,s) => p.link(c,[0,0,a],[0,0,b],r,s,16);
  p.link(boot,[0,-.114,-.065],[0,.114,-.065],.018);
  for(const s of [-1,1]) p.link(boot,[0,s*.105,-.069],[0,s*.105,0],.024);
  disk(leather,-.027,-.004,.243,.254);
  disk(0xb68947,-.004,.016,.255,.249);
  disk(0xf8cf79,.016,.025,.249,.229);
  disk(0x17424a,.025,.038,.228,.161);
  disk(0x51a09b,.038,.041,.161,.151);
  disk(0x296067,.041,.043,.151,.09);
  disk(0xc69b54,.042,.052,.09,.078);
  disk(0x596573,.052,.082,.073,.055);
  disk(steel,.082,.093,.055,.03);
  for(let i=0;i<8;i++){
    const a=i*tau/8, x=Math.sin(a), y=Math.cos(a);
    const r = i%2 ? .13 : .194;
    p.link(i%2 ? 0xc89252 : 0xffcd6b,[x*.077,y*.077,.048],[x*r,y*r,.04],i%2 ? .014 : .032,.001,4);
    p.link(0xf7cb7f,[x*.211,y*.211,.028],[x*.211,y*.211,.044],.013,.008,6);
  }
}

export const guardShieldGeometry = () => geometry('buckler', buckler);

function infantry(parent, kind) {
  const guard = kind === 'guard';
  if (guard) parent.scale.set(1.13,1.055,1.13);
  const body = part(parent,kind,[0,.41,0],p => {
    const coat = tunic(p,kind);
    p.link(coat,[.163,.257,0],[.198,.099,-.003],.066,.052);
    p.link(coat,[.198,.099,-.003],[.195,.172,.143],.052,.043);
    p.link(red,[.195,.15,.108],[.195,.172,.145],.048);
    p.oval(skin,[.196,.177,.163],[.043,.051,.041]);
    p.link(0x744024,[.214,-.068,.235],[.203,.123,.164],.049,.029);
    p.link(gold,[.214,-.075,.237],[.214,-.059,.232],.05,.049);
    p.link(wood,[.203,.12,.17],[.2,.594,.031],.029,.019);
    p.box(0x956237,[.23,.186,.139],[.027,.073,.043],[-.3,0,0]);
    p.link(steel,[.24,.201,.135],[.243,.245,.144],.012,.008);
    p.link(ink,[.201,.127,.148],[.196,.738,-.032],.019,.015);
    for (const y of [.29,.522,.672]) {
      const z=.187-.296*y;
      p.link(gold,[.2,y,z],[.2,y+.019,z-.006],.027);
    }
    p.link(steel,[.196,.723,-.029],[.196,.78,-.045],.022,.026,4);
    p.link(steel,[.196,.78,-.045],[.196,.917,-.083],.026,.001,4);
  });
  const cap = part(body,kind+'-head',[0,.311,.007], p => head(p,kind));
  const shield = guard && guardArm(body);
  const arm = !guard && part(body,'infantry-arm',[-.17,.239,0],p => {
    p.link(0x194336,[0,.018,0],[-.036,-.151,0],.062,.056);
    p.link(0x194336,[-.036,-.151,0],[-.03,-.264,.062],.054,.045);
    p.link(red,[-.03,-.247,.054],[-.03,-.281,.073],.049);
    p.oval(skin,[-.03,-.291,.08],[.046,.058,.044]);
  });
  const legs = [-1,1].map(s => {
    const thigh = part(parent,'infantry-thigh',[s*.079,.4,0],p => {
      p.taper(ivory,[0,-.115,0],.059,.071,.18,1.07);
    });
    const calf = part(thigh,'infantry-calf',[0,-.187,0],p => {
      p.taper(boot,[0,-.086,0],.046,.066,.192,1.16);
      p.taper(ink,[0,-.025,0],.067,.069,.035,1.15);
    });
    const foot = part(calf,'infantry-foot',[0,-.173,0],p => {
      shoe(p,[0,0,0]);
    });
    return {s, thigh, calf, foot};
  });
  return (phase, movement, hit, death, advance, contact) => {
    const wave = Math.sin(phase);
    const y = .39 - .048*wave*wave*movement - .12*death;
    body.position.y = y;
    body.rotation.set(.115*movement - hit*.28, wave*.12, wave*.042 + death*.35);
    cap.rotation.y = Math.sin(phase*.5)*.11;
    if (shield) {
      shield.rotation.set(-.46-.042*wave+.15*hit,-.87+.09*wave,-.14*wave);
      shield.position.z = .216-.052*hit;
    } else arm.rotation.x = wave*.68*movement + death*1.4;
    for (const {s, thigh, calf, foot} of legs) {
      thigh.position.y = y;
      const swing = Math.max(0,s*Math.cos(phase))*movement;
      const z = s * (.138*wave + .04*wave**3) * movement;
      stride(thigh,calf,.187,.173,y-.032-.095*swing,z,1);
      foot.rotation.x = .27*swing - thigh.rotation.x - calf.rotation.x;
      // The forward foot touches down as its half-cycle of lift ends.
      const since = (phase/tau + (s>0 ? .75 : .25) + 1e-8) % 1;
      if (since < advance && !death) contact?.(.178*movement,thigh.position.x,since);
    }
  };
}

// The cloth is attached at the shoulders. The following folds respond
// later than the collar and travel farther near the gold hem.
function ridingCape(rider) {
  const fall = .225;
  const collar = part(rider,'commander-cape',[0,.269,-.095],p => {
    p.link(red,[-.139,0,0],[.139,0,0],.053);
    p.taper(red,[0,-fall/2,0],.248,.177,fall+.012,.14,12);
  });
  const fold = part(collar,'commander-fold',[0,-fall,0],p => {
    p.taper(red,[0,-fall/2,0],.311,.242,fall+.014,.119,12);
  });
  const hem = part(fold,'commander-hem',[0,-fall,0],p => {
    p.taper(red,[0,-fall/2,0],.369,.306,fall+.016,.098,12);
    p.taper(gold,[0,-.209,0],.37,.362,.027,.105,12);
    p.taper(gold,[0,-.169,0],.357,.354,.009,.105,12);
  });
  return (phase,wind) => {
    collar.rotation.x = .99 + wind*(.1+.125*Math.sin(phase)) - .78*rider.rotation.x;
    fold.rotation.set(.28+.26*wind*Math.sin(phase-1.1),.072*Math.sin(phase*.5),0);
    hem.rotation.set(.05+.35*wind*Math.sin(phase-2.25),.112*Math.sin(phase*.5-.5),0);
  };
}

function bridle(horse,neck,rider) {
  const reins = [-1,1].map(side => {
    const strap = part(horse,'rein',[0,0,0],p => p.link(boot,[0,0,0],[0,1,0],.011,.011,5));
    return {strap,side};
  });
  const hand = new THREE.Vector3(), axis = new THREE.Vector3();
  return () => {
    hand.set(-.123,.133,.274).applyQuaternion(rider.quaternion).add(rider.position);
    for (const {strap,side} of reins) {
      strap.position.set(side*.16,.295,-.036).applyQuaternion(neck.quaternion).add(neck.position);
      strap.scale.y = axis.subVectors(hand,strap.position).length();
      strap.quaternion.setFromUnitVectors(up,axis.normalize());
    }
  };
}

function cavalry(parent, kind) {
  const officer = kind === 'officer';
  const coat = officer ? 0xede2c9 : 0x934626;
  const mane = officer ? 0x968673 : 0x311f20;
  const legsColor = officer ? 0xa59c8a : 0x452628;
  const horse = part(parent,kind+'-horse',[0,.72,0], p => {
    // A continuous croup, barrel and chest, narrow at the girth.
    p.profile(coat,[0,0,0],[[-.716,.095,.135,-.06],[-.601,.224,.254,-.047],
      [-.409,.281,.306,-.022],[-.236,.26,.282,-.016],[-.017,.252,.275,.008],
      [.196,.267,.298,.012],[.391,.264,.307,-.004],[.564,.203,.248,-.036],
      [.66,.119,.182,-.049]],12,[Math.PI/2,0,0]);
    p.taper(leather,[0,.01,0],.299,.291,.082,.97,10,[Math.PI/2,0,0]);
    const blanket = officer ? 0x95222c : 0xcc3023;
    p.oval(blanket,[0,.231,-.059],[.299,.107,.391]);
    p.oval(boot,[0,.281,-.045],[.244,.094,.324]);
    for (const s of [-1,1]) {
      p.box(blanket,[s*.255,.135,-.108],[.047,.316,.529],[0,0,s*.188]);
      p.box(gold,[s*.282,-.009,-.108],[.05,.036,.529],[0,0,s*.188]);
      p.box(0x802629,[s*.285,.022,-.108],[.036,.016,.526],[0,0,s*.188]);
      p.box(gold,[s*.267,.132,-.357],[.046,.286,.024],[0,0,s*.188]);
      for (const [size,depth,tint] of [[.102,.299,gold],[.066,.304,blanket],[.031,.309,ivory]]) {
        p.box(tint,[s*depth,.128,-.237],[.013,size,size],[Math.PI/4,0,s*.188]);
      }
      p.link(leather,[s*.157,.277,-.331],[s*.263,.125,-.435],.032);
      p.box(leather,[s*.251,.111,-.441],[.098,.177,.155],[.13,0,s*.21]);
      p.box(boot,[s*.274,.146,-.44],[.075,.085,.168],[.13,0,s*.21]);
      p.box(gold,[s*.312,.128,-.437],[.015,.031,.048]);
      p.link(leather,[s*.17,.26,.328],[s*.26,.044,.409],.027);
      p.link(leather,[s*.26,.044,.409],[s*.214,-.068,.546],.028);
      p.link(leather,[s*.214,-.068,.546],[s*.109,-.081,.659],.027);
      p.link(leather,[s*.109,-.081,.659],[0,-.081,.673],.025);
    }
    p.oval(gold,[0,-.076,.694],[.061,.063,.029]);
    p.link(leather,[-.216,.304,-.325],[.216,.304,-.325],.086);
    for (const s of [-1,1]) p.link(boot,[s*.126,.304,-.325],[s*.163,.304,-.325],.09);
  });
  const neck = part(horse,kind+'-neck',[0,.071,.392],p => {
    p.profile(coat,[0,0,0],[[-.079,.226,.221],[.065,.205,.237,.051],
      [.219,.16,.204,.099],[.423,.128,.16,.185],[.532,.119,.116,.235]],10);
    // The full forehead and muzzle are a single plain surface.
    p.profile(coat,[0,.496,.307],[[-.114,.105,.094],[-.043,.146,.142],
      [.075,.151,.158],[.19,.119,.126],[.348,.093,.1],[.411,.089,.092],
      [.45,.062,.059]],10,[2.16,0,0]);
    p.profile(mane,[0,0,0],[[.08,.055,.092,-.161],[.215,.077,.084,-.116],
      [.431,.073,.067,.028],[.556,.07,.085,.159],[.614,.054,.088,.245]],8);
    for (let i=0;i<5;i++) {
      const y=.235+i*.072, z=-.08+.053*i;
      p.link(mane,[.031,y,z],[.113,y-.121,z-.102],.058,.012,5);
    }
    p.link(mane,[0,.606,.217],[0,.583,.372],.059,.018);
    // Keep the reins behind the jaw so no stud or broken strap reads
    // as a facial feature in the low views along the bridge.
    for (const s of [-1,1]) {
      p.link(coat,[s*.075,.558,.257],[s*.109,.727,.316],.053,.006,5);
      const strap=[s*.181,.254,.199];
      p.link(boot,[s*.102,.471,.208],strap,.017);
      p.link(boot,strap,[s*.138,.161,.158],.019);
      p.link(boot,[s*.138,.161,.158],[s*.106,.02,.079],.018);
      p.link(boot,strap,[s*.16,.295,-.036],.011);
    }
  });
  const tail = part(horse,kind+'-tail',[0,.149,-.615],p => {
    p.link(mane,[0,0,0],[0,-.142,-.225],.043,.089);
    p.link(mane,[0,-.142,-.225],[0,-.215,-.346],.089,.07);
  });
  const tuft = part(tail,kind+'-tail-end',[0,-.215,-.346],p => {
    p.link(mane,[0,.012,.02],[0,-.11,-.183],.074,.055);
    p.link(mane,[0,-.11,-.183],[0,-.12,-.391],.056,.002);
    p.link(mane,[.026,-.074,-.105],[.044,-.19,-.307],.043,.003);
    p.link(mane,[-.024,-.065,-.104],[-.046,-.131,-.34],.04,.002);
  });
  const legs = [];
  for (const front of [true,false]) {
    for (const side of [-1,1]) {
      const upper = part(parent, kind+(front ? '-shoulder' : '-haunch'),[side*.136,.701,front ? .39 : -.39], p => {
        p.oval(coat,[0,-.082,0],[.136,front ? .201 : .226,front ? .129 : .169]);
        p.link(coat,[0,-.128,0],[0,-.334,0],.097,.051);
        p.oval(legsColor,[0,-.332,0],[.061,.066,.059]);
      });
      const lower = part(upper,kind+'-shin',[0,-.332,0],p => {
        p.link(legsColor,[0,0,0],[0,-.243,0],.051,.034);
        p.link(ivory,[0,-.221,0],[0,-.31,0],.039,.044);
      });
      const hoof = part(lower,'hoof',[0,-.321,0],p => {
        p.taper(boot,[0,0,0],.064,.049,.067,1.3,7);
      });
      legs.push({front,side,upper,lower,hoof});
    }
  }
  const rider = part(horse,kind+'-rider',[0,.321,-.044],p => {
    const color = tunic(p,kind);
    p.link(color,[-.173,.257,0],[-.224,.111,.066],.063,.055);
    p.link(color,[-.224,.111,.066],[-.123,.133,.274],.052,.044);
    p.oval(skin,[-.123,.133,.274],[.05,.045,.052]);
    for (const s of [-1,1]) {
      p.link(0x29354b,[s*.094,0,.017],[s*.261,-.183,.147],.089,.069);
      p.link(red,[s*.152,.017,.024],[s*.306,-.179,.166],.013);
      p.link(boot,[s*.261,-.172,.147],[s*.306,-.402,.051],.069,.046);
      shoe(p,[s*.306,-.41,.063]);
      p.link(leather,[s*.246,-.098,.023],[s*.346,-.347,.107],.013);
      p.link(gold,[s*.346,-.347,.107],[s*.365,-.447,.12],.011);
      p.box(gold,[s*.306,-.447,.122],[.123,.019,.036]);
    }
  });
  const cap = part(rider,kind+'-head',[0,.313,0],p => head(p,kind));
  const sword = part(rider,'sabre-arm',[.164,.242,0],p => {
    p.link(0x22447b,[0,0,0],[.109,-.14,.093],.067,.053);
    p.link(0x22447b,[.109,-.14,.093],[.125,-.077,.269],.053,.046);
    p.link(red,[.122,-.096,.217],[.125,-.077,.269],.051);
    p.oval(skin,[.126,-.063,.292],[.044,.049,.048]);
    p.link(gold,[.12,.017,.251],[.138,-.008,.399],.018);
    p.link(boot,[.124,-.137,.263],[.129,.003,.316],.021);
    p.link(gold,[.13,-.134,.264],[.139,-.086,.352],.011);
    p.link(gold,[.139,-.086,.352],[.138,-.008,.399],.011);
    p.link(steel,[.13,0,.32],[.144,.386,.464],.029,.02,4);
    p.link(steel,[.144,.386,.464],[.15,.571,.493],.02,.002,4);
  });
  const cape = officer && ridingCape(rider);
  const reins = bridle(horse,neck,rider);
  return (phase, movement, hit, death, advance, contact, strideDistance, floor) => {
    const nod = -Math.sin(phase), bounce = .048*nod*movement - .22*death;
    horse.position.y = .72 + bounce;
    horse.rotation.x = .064*Math.cos(phase)*movement;
    neck.rotation.x = .106*nod*movement - .26*hit + .57*death;
    tail.rotation.set(-.3+.16*nod,.24*Math.cos(phase*.5),0);
    tuft.rotation.set(.08-.23*Math.sin(phase-1.08),.31*Math.cos(phase*.5-.83),0);
    rider.position.y = .328 + .031*Math.cos(phase)*movement + death*.094;
    rider.rotation.set(.16*movement-.127*nod-hit*.35+death*.74,.063*Math.cos(phase),0);
    cap.rotation.x = .046*nod;
    sword.rotation.x = .46 + .25*Math.sin(phase+.85) + .43*hit;
    if (cape) cape(phase,movement);
    reins();
    let landing;
    // Hind pair, fore pair, suspension. During the planted quarter of
    // a stride, move the hoof back exactly as far as the body advances.
    // Ease the return at both ends and fold the legs early enough for
    // the two hooves on the same side to clear each other in midair.
    const stance = .25;
    const distance = Math.min(2.39,strideDistance)*Math.min(1,movement*3);
    for (const {front,side,upper,lower,hoof} of legs) {
      const t = (phase/tau + (front ? .615 : 0) + (side < 0 ? .127 : 0)) % 1;
      const swing = Math.max(0,(t-stance)/(1-stance));
      const arc = swing*(1-swing);
      const fold = swing*swing*(3-2*swing) + 2*arc*arc*(1-2*swing);
      const reach = distance*(stance*.5-t+fold);
      const curl = Math.sin(Math.PI*swing)**2*movement;
      const lift = .224*curl;
      const {x,z} = upper.position;
      const sole = .0335 + (floor ? floor(z+reach,x) : 0);
      // The shoulder and hip slide within the torso. Keep the two links
      // within reach and the sole flat all the way through push-off.
      const high = sole+lift+Math.sqrt(.65*.65-reach*reach);
      upper.position.y = Math.min(high,.661+bounce);
      stride(upper,lower,.332,.321,upper.position.y-sole-lift,reach,front ? 1 : -1);
      hoof.rotation.x = .68*curl*Math.cos(Math.PI*swing) - upper.rotation.x - lower.rotation.x;
      // A slow frame can span several contacts. Keep each timestamp.
      if ((t+1e-8)%1 < advance && !death) {
        landing = z+distance*stance*.5;
        contact?.(landing,x,(t+1e-8)%1);
      }
    }
    return landing;
  };
}

export function createUnit(kind, seed = 0) {
  const mounted = kind === 'officer' || kind === 'cavalry';
  const root = group(), body = group(root);
  const move = mounted ? cavalry(body, kind) : infantry(body, kind);
  const meshes = [];
  root.traverse(m => { if (m.isMesh) meshes.push(m); });
  let phase = (seed * 2.4) % tau, lastTime, lastColor = 0;
  function animate(time, speed, hit = 0, death = 0, contact, floor) {
    const dt = lastTime === undefined ? 0 : Math.max(0,time-lastTime);
    lastTime = time;
    const strideLength = mounted ? 2.39 : .782;
    // Heads, tails and cloth sway over two strides. Wrapping after just
    // one stride would snap them to the opposite side on every landing.
    phase = (phase + dt * tau * speed / strideLength) % (2*tau);
    const amount = Math.min(1, speed / (mounted ? 1.25 : .69)) * (1 - death);
    const landing = move(phase, amount, hit, death, dt*speed/strideLength,
      contact && ((along,across,t) => contact(along,across,t*strideLength/speed)),
      strideLength/root.scale.z,floor);
    body.rotation.z = (seed % 2 ? 1 : -1) * (death * 1.56 + hit * .087);
    body.position.y = death * (mounted ? .239 : .142);
    const color = Math.round(hit * 6);
    if (color !== lastColor) {
      for (const mesh of meshes) mesh.material = unitMaterials[color];
      lastColor = color;
    }
    return landing;
  }
  animate(0,0);
  lastTime = undefined;
  const shield = kind === 'guard' ? meshes.find(m=>m.name==='buckler') : null;
  return {root, meshes, animate, shield};
}

// The pistol and hand share a pivot through recoil.
function shootingArm(body, kind, coat, trim) {
  const x = 0, y = .048, end = .595;
  const arm = part(body,kind+'-gun',[-.189,.264,0],p => {
    p.link(coat,[0,0,0],[-.023,-.042,.159],.069,.057);
    p.link(coat,[-.023,-.042,.159],[0,0,.295],.057,.047);
    p.link(trim,[-.006,-.011,.259],[0,0,.295],.051);
    p.oval(skin,[0,0,.322],[.047,.052,.049]);
    p.link(wood,[0,-.083,.276],[0,.031,.341],.028,.035);
    p.oval(gold,[0,-.083,.276],[.034,.023,.033]);
    const lock = .307;
    p.link(wood,[x,y-.026,lock],[x,y-.024,end-.069],.035,.018);
    p.link(ink,[x,y,lock],[x,y,end],.027,.019,8);
    p.link(steel,[x,y+.022,lock],[x,y+.016,end-.005],.006,.004);
    p.link(ink,[x,y,lock+.033],[x,y+.055,lock+.009],.014);
    p.box(gold,[x,y-.012,lock+.04],[.067,.035,.064]);
    for (const z of [lock+.107,end-.085]) p.link(gold,[x,y-.013,z],[x,y-.013,z+.017],.039,.039,8);
    p.link(steel,[x,y,end-.016],[x,y,end-.001],.022);
    p.link(ink,[x,y,end-.001],[x,y,end],.014);
    p.link(gold,[-.029,.025,.359],[-.032,-.023,.362],.008);
    p.link(gold,[-.032,-.023,.362],[0,-.042,.317],.008);
    p.box(steel,[.031,.033,.347],[.009,.019,.033]);
  });
  arm.rotation.order = 'YXZ';
  return {arm, muzzle:group(arm,x,y,end)};
}

export function createHero(kind, zelimkhan, shalta) {
  if (kind === 'zelimkhan') return createZelimkhan(zelimkhan, shalta);
  const coat = 0xb74a1b, trim = 0xffb33e;
  const root = group(), figure = group(root);
  figure.scale.set(1.22*1.12,1.22,1.22);
  const body = part(figure,kind+'-coat',[0,.395,0],p => {
    const hem = -.137;
    p.profile(coat,[0,0,0],[[hem,.223,.181],[.012,.151,.121],[.065,.131,.105],
      [.231,.188,.139],[.273,.193,.13],[.31,.119,.101]],14);
    p.profile(trim,[0,0,0],[[hem,.227,.185],[hem+.021,.217,.177]],14);
    p.profile(0x75261a,[0,0,0],[[-.108,.215,.174],[-.098,.21,.17]],14);
    p.profile(boot,[0,0,0],[[.026,.158,.131],[.082,.149,.124]],14);
    p.box(gold,[0,.055,.131],[.071,.046,.016]);
    p.box(ink,[0,.055,.141],[.047,.032,.011]);
    p.box(trim,[0,.055,.149],[.019,.019,.007],[0,0,.785]);
    for(let i=0;i<5;i++){
      const a=1.5+i*.82;
      p.link(0x9e391c,[.136*Math.sin(a),.024,.11*Math.cos(a)],
        [.222*Math.sin(a),-.116,.171*Math.cos(a)],.011,.023,4);
    }
    for (const s of [-1,1]) {
      p.link(trim,[0,.083,.111],[s*.077,.301,.127],.014);
      p.link(gold,[s*.048,.033,.118],[s*.091,hem,.167],.008);
      p.link(gold,[s*.04,.053,.125],[s*.119,.053,.074],.009);
      for (let i=0; i<4; i++) {
        const x=s*(.068+i*.02),z=.136-i*.009;
        p.link(0x672c26,[x,.157,z],[x,.232,z+.007],.012,.011,5);
        p.link(ivory,[x,.229,z+.007],[x,.248,z+.009],.011,.009,5);
      }
    }
    p.link(leather,[-.155,.304,.11],[-.039,.176,.168],.027,.023,5);
    p.link(leather,[-.039,.176,.168],[.137,.038,.138],.023,.026,5);
    p.box(gold,[-.021,.169,.189],[.038,.036,.01],[0,0,.79]);
    p.box(leather,[.162,.029,.08],[.117,.109,.114]);
    p.box(0x924428,[.162,.05,.137],[.122,.068,.017]);
    p.box(gold,[.162,.025,.151],[.033,.026,.01]);
    p.profile(0x842a1a,[0,.299,0],[[-.038,.184,.146],[-.012,.203,.159],[.026,.166,.14],[.042,.126,.108]],12,[0,0,.12]);
    p.profile(trim,[0,.299,0],[[-.016,.205,.161],[-.006,.2,.16]],12,[0,0,.12]);
    p.link(0x80261a,[.119,.303,-.047],[.144,.101,-.162],.061,.049,5);
    p.link(0x922d1d,[.144,.101,-.162],[.157,-.068,-.219],.051,.069,5);
    p.link(trim,[.157,-.047,-.211],[.157,-.065,-.219],.068,.07,5);
  });
  const cap = part(body,kind+'-head',[0,.326,.022],p => {
    head(p,'cannon');
    p.profile(coat,[0,0,-.008],[[.246,.143,.143],[.28,.148,.143],[.302,.122,.119]],13);
    p.profile(gold,[0,0,-.008],[[.273,.15,.147],[.284,.149,.146]],13);
    p.taper(0xd2944d,[0,.303,-.008],.121,.085,.016,.98,13);
  });
  const {arm, muzzle} = shootingArm(body,kind,coat,trim);
  const freeArm = part(body,kind+'-sleeve',[.189,.264,0],p => {
    p.link(coat,[0,.029,0],[0,-.146,0],.069,.055);
    p.link(coat,[0,-.146,0],[0,-.268,.091],.057,.05);
    p.link(trim,[0,-.243,.072],[0,-.27,.094],.053);
    p.oval(skin,[0,-.293,.112],[.042,.054,.044]);
  });
  const limbs = [-1,1].map(s => {
    const thigh = part(figure,'hero-thigh',[s*.083,.395,0],p => {
      p.taper(ink,[0,-.086,0],.059,.078,.225,1.08);
    });
    const calf = part(thigh,'hero-boot',[0,-.187,0],p => {
      p.taper(boot,[0,-.08,0],.038,.063,.17,1.14);
      p.taper(leather,[0,-.022,0],.065,.07,.032,1.16);
    });
    const foot = part(calf,'hero-foot',[0,-.173,0],p => {
      shoe(p,[0,-.004,0]);
    });
    return {s,thigh,calf,foot};
  });
  let heading = 0, pitch = 0, yaw = 0;
  function fire(time, target, speed) {
    // Aim in the scaled figure's coordinates, without changing the direction of travel.
    heading = Math.atan2(target.x-root.position.x,target.z-root.position.z);
    figure.rotation.y = heading-root.rotation.y;
    const local = figure.worldToLocal(target);
    const range = Math.max(.65,local.z);
    yaw = Math.atan2(-arm.position.x-muzzle.position.x,range);
    pitch = THREE.MathUtils.clamp(Math.atan2(.395+arm.position.y+muzzle.position.y-local.y,range),-.45,.55);
    animate(time,speed,1);
    const {x,y,z} = muzzle.getWorldPosition(new THREE.Vector3());
    return {x,y,z,weapon:'pistol'};
  }
  let phase = 0, lastTime = 0;
  function animate(time, speed = 0, action = 0) {
    const moving = Math.min(1,speed/3);
    phase = (phase + (time-lastTime)*Math.min(23,speed*3.2)) % tau;
    lastTime = time;
    const wave = Math.sin(phase)*moving;
    const hold = THREE.MathUtils.smoothstep(action,0,.65);
    const kick = action>.5 ? Math.sin(tau*(1-action)) : 0;
    const turn = heading-root.rotation.y;
    figure.rotation.y = Math.atan2(Math.sin(turn),Math.cos(turn))*hold;
    const y = body.position.y = .395 - .054*wave*wave*(1-hold);
    body.rotation.set((.013*Math.sin(2.4*time)+.126*moving)*(1-hold),.134*wave*(1-hold),.035*wave*(1-hold));
    body.position.z = -.024*kick;
    cap.rotation.y = .075*Math.sin(time*1.75)-body.rotation.y;
    const lowered = .99-.22*moving-.23*wave;
    arm.rotation.set(lowered*(1-hold)+pitch*hold-kick*.21,yaw*hold-.14*(1-hold),0);
    freeArm.rotation.set(wave*.69,.17,.136);
    for (const {s,thigh,calf,foot} of limbs) {
      thigh.position.y = y;
      const swing = Math.max(0,s*Math.cos(phase))*moving;
      stride(thigh,calf,.187,.173,y-.036-.099*swing,s*.177*wave,1);
      foot.rotation.x = .27*swing - thigh.rotation.x - calf.rotation.x;
    }
  }
  animate(0);
  return {root, animate, fire, muzzle};
}

// Both a drawing bow and a loading rifle need the hand to follow the
// weapon. Solve the elbow around it without stretching either sleeve.
function loadingArm(arms, kind, coat, accent) {
  const a=.205, b=.224;
  const sleeve = part(arms,kind+'-elbow',[.166,0,0],p => {
    p.link(coat,[0,0,0],[0,a,0],.063,.052);
  });
  const draw = part(arms,kind+'-draw',[0,0,0],p => {
    p.link(accent,[0,0,0],[0,b,0],.053,.038);
    p.oval(skin,[0,b,0],[.041,.047,.042]);
  });
  const hand=new THREE.Vector3(),axis=new THREE.Vector3(),side=new THREE.Vector3();
  return (x,y,z) => {
    hand.set(x,y,z);
    axis.subVectors(hand,sleeve.position);
    const d=axis.length(),along=(a*a-b*b+d*d)/(2*d);
    axis.normalize();
    if (kind==='archer') side.set(1,.17,-.67);
    else side.set(.68,-1,-.28);
    side.addScaledVector(axis,-side.dot(axis)).normalize();
    draw.position.copy(sleeve.position).addScaledVector(axis,along).addScaledVector(side,Math.sqrt(a*a-along*along));
    sleeve.quaternion.setFromUnitVectors(up,axis.subVectors(draw.position,sleeve.position).normalize());
    draw.quaternion.setFromUnitVectors(up,axis.subVectors(hand,draw.position).normalize());
  };
}

function gesture(time, start, hold, release, end) {
  const ease=THREE.MathUtils.smoothstep;
  return ease(time,start,hold)-ease(time,release,end);
}

function bow(arms, coat, accent, x) {
  const string = part(arms,'bowstring',[x,.122,.245],p => {
    for (const s of [-1,1]) p.link(ivory,[0,s*.515,0],[0,0,-.239],.004);
  });
  const draw=loadingArm(arms,'archer',coat,accent);
  const shaft = new THREE.Mesh(arrowGeometry,arrowMaterial);
  shaft.name='arrow';
  shaft.castShadow=shaft.receiveShadow=true;
  arms.add(shaft);
  const ease=THREE.MathUtils.smoothstep;
  return (recoil, check, inspect) => {
    const u=Math.min(1,(1-recoil)/.7);
    const reach=ease(u,.01,.34)-ease(u,.34,.68);
    const load=ease(u,.34,.68);
    const pull=ease(u,.68,1);
    // Keep a small positive span so the string never turns inside out.
    // Ease the tension, test it twice and keep the arrow on the string.
    const tug=gesture(check,.5,.82,.9,1.17)+.7*gesture(check,1.18,1.43,1.49,1.76);
    string.scale.z=.12+.88*pull+.88*Math.exp(-32*u)*Math.cos(37*u)-.73*inspect+.5*tug;
    const nock=.245-.239*string.scale.z;
    shaft.position.set(x,.122,nock+arrowLength);
    shaft.visible=u>=.68;
    draw(x+.021+.151*reach,.122+.129*reach,.006-.113*reach+(nock-.006)*load);
    return shaft.position.z;
  };
}

function rifleReload(arms, coat, accent) {
  const draw=loadingArm(arms,'rifle',coat,accent);
  const charge=part(arms,'rifle-charge',[0,0,0],p => {
    p.link(ivory,[0,0,-.028],[0,0,.043],.015);
    p.link(gold,[0,0,.043],[0,0,.065],.015,.009);
  });
  const ease=THREE.MathUtils.smoothstep;
  return (u, stroke) => {
    // Leave the fore-end in the supporting hand. The other hand goes
    // from the trigger to the belt pouch, loads the charge and grips again.
    const reach=ease(u,.13,.27)-ease(u,.3,.43);
    const lift=ease(u,.3,.43)-ease(u,.49,.59);
    const push=ease(u,.43,.49)-ease(u,.49,.59);
    const x=.14+.09*reach+.014*lift;
    const y=.087-.165*reach+.093*lift-.028*push;
    const z=.245-.065*reach-.048*lift+.089*push;
    draw(x,y+.028*stroke,z+.131*stroke);
    charge.position.set(x-.04,y-.009,z);
    charge.scale.setScalar(ease(u,.27,.325)-ease(u,.45,.49));
    return ease(u,.055,.25)-ease(u,.54,.76);
  };
}

// One spare ball stays beside each wheel. Keep it on the floor, independent
// of the bending torso, with the same radius and iron as a flying shot.
function gunnerArms(root, soldier, arms, coat, accent, side) {
  const cradle=group(root);
  // The spare follows the narrow strip between the wheel and the low rim.
  cradle.rotation.y=side*.065;
  const radius=.131;
  const ball=part(cradle,'cannonball',[side*.17,radius,.564],p => {
    p.add(new THREE.IcosahedronGeometry(radius,1),0x4a4541,[0,0,0]);
  });
  const [hand,brace]=[side,-side].map(s => part(arms,s<0 ? 'cannon-left-arm' : 'cannon-right-arm',[s*.16,0,0],p => {
    p.link(coat,[0,0,0],[s*.052,-.148,.057],.063,.055);
    p.link(0x835533,[s*.052,-.148,.057],[s*.01,-.135,.24],.056,.042);
    p.link(accent,[s*.021,-.138,.19],[s*.01,-.135,.235],.05,.047);
    p.oval(skin,[s*.01,-.135,.254],[.045,.047,.049]);
  }));
  soldier.rotation.order='YXZ';
  hand.rotation.order='YXZ';
  return check => {
    const bend=gesture(check,0,.68,1.96,2.52);
    const pull=gesture(check,.68,1.12,1.28,1.88);
    // Lean sideways from the hips to keep the hat clear of the wheel.
    // Reach back in with the outer hand so the palm stays on the ball.
    soldier.rotation.y=cradle.rotation.y*bend;
    soldier.rotation.x=THREE.MathUtils.lerp(soldier.rotation.x,1.125,bend)-.175*pull;
    soldier.rotation.z=-side*.37*bend;
    soldier.position.y=.382-.031*bend+.037*pull+.049*pull*(1-pull);
    soldier.position.z=.065*bend-.03*pull;
    hand.rotation.x=-.68*bend+.4*pull;
    hand.rotation.y=-side*.44*bend;
    brace.rotation.x=.84*bend;
    ball.position.z=.564-.204*pull;
    ball.rotation.x=-.204*pull/radius;
    return bend;
  };
}

export function createDefender(kind, seed = 0, side = -1) {
  const archer = kind === 'archer', gunner = kind === 'cannon';
  const grip=.128, nock=.157;
  const accent = archer ? 0x149586 : gunner ? 0xe7a138 : 0xad2633;
  const coat = archer ? 0x195149 : gunner ? 0x6a4832 : 0x4a3036;
  const root = group();
  const balcony = kind === 'rifle';
  part(root,balcony ? 'rifle-legs' : 'defender-legs',[0,0,0], p => {
    for (const s of [-1,1]) {
      // The rifleman's shoulders lean over the rail while both feet stay
      // on the narrow walkway, including at a corner of the balcony.
      const knee=balcony ? -.023-s*.019 : -s*.107;
      const heel=balcony ? -.103-s*.012 : -s*.097;
      const foot=balcony ? .094 : .129;
      p.link(ink,[s*.072,.398,0],[s*.121,.175,knee],.091,.055);
      p.link(boot,[s*.12,.216,balcony?knee:-s*.082],[s*(foot-.003),.048,heel],.067,.048);
      p.taper(leather,[s*.12,.193,balcony?knee:-s*.095],.065,.071,.031,1.08);
      shoe(p,[s*foot,.032,heel],s*.24);
    }
  });
  const soldier = part(root, kind+'-defender',[0,.382,0],p => {
    p.profile(coat,[0,0,0],[[-.151,.202,.16],[.056,.129,.104],
      [.233,.181,.132],[.271,.183,.126],[.306,.118,.089]],12);
    p.profile(accent,[0,0,0],[[-.151,.207,.164],[-.133,.201,.16]],12);
    p.profile(boot,[0,0,0],[[-.127,.199,.158],[-.118,.196,.155]],12);
    p.taper(accent,[0,.313,0],.117,.106,.066,.91);
    p.profile(accent,[0,0,0],[[.014,.151,.124],[.086,.146,.118]],12);
    p.profile(boot,[0,0,0],[[.031,.154,.126],[.064,.15,.123]],12);
    p.box(gold,[0,.048,.125],[.05,.035,.012]);
    p.box(boot,[0,.048,.133],[.027,.017,.007]);
    p.link(ink,[-.068,.085,.112],[-.182,-.164,.131],.027,.013,5);
    p.link(ivory,[-.067,.096,.112],[-.084,.055,.116],.016);
    for (const s of [-1,1]) {
      p.link(accent,[0,.075,.115],[s*.063,.297,.119],.017);
      p.link(accent,[0,.025,.106],[s*.061,-.136,.16],.01,.012,4);
      p.box(boot,[s*.096,.215,.11],[.097,.087,.031],[0,s*.36,0]);
      for (let i=0; i<5; i++) {
        const x = s*(.052+i*.018), z = .146 - i*.007;
        p.link(ivory,[x,.183,z-.009],[x,.25,z],.007);
        p.link(gold,[x,.246,z],[x,.262,z],.011,.009,5);
      }
    }
    if (archer) {
      p.link(leather,[-.127,.053,-.129],[.211,.368,-.106],.063,.078);
      p.link(0xb6753b,[.174,.334,-.109],[.204,.364,-.106],.081);
      p.link(gold,[.2,.362,-.106],[.212,.372,-.106],.081);
      for (let i=0;i<4;i++) {
        const x = .327+.019*i, y = .538-.032*i;
        p.link(wood,[.184,.338,-.105],[x,y,-.106],.009);
        p.oval(ivory,[x,y,-.108],[.023,.056,.013],[0,0,-.737]);
      }
    } else if (kind === 'rifle') {
      p.box(leather,[.172,.043,.048],[.085,.105,.099]);
      p.box(0x894122,[.172,.064,.099],[.092,.056,.021]);
      p.box(gold,[.177,.049,.113],[.031,.02,.014]);
    } else {
      p.link(leather,[-.143,.281,.076],[.131,.041,.111],.023,.022,4);
      p.box(leather,[.096,-.021,.119],[.089,.117,.052],[0,.54,0]);
      p.box(gold,[.112,-.013,.146],[.022,.017,.009],[0,.54,0]);
    }
  });
  const cap = part(soldier,kind+'-head',[0,.321,.023],p => head(p,kind));
  const arms = gunner ? group(soldier,0,.276) : part(soldier,kind+'-arms',[0,.276,0],p => {
    p.link(coat,[-.15,0,0],[-.092,.028,.231],.064,.047);
    const x=archer ? grip : .066;
    p.link(accent,[-.092,.028,.231],[x,.093,.438],.053,.039);
    p.oval(skin,[x,.093,.439],[.046,.048,.051]);
    if (archer) {
      for (const s of [-1,1]) {
        p.link(wood,[grip,.122,.486],[grip,.122+s*.299,.435],.02,.016);
        p.link(wood,[grip,.122+s*.299,.435],[nock,.122+s*.515,.245],.016,.009);
        p.link(gold,[nock-.007,.122+s*.458,.296],[nock,.122+s*.515,.245],.013,.011);
      }
    } else {
      p.link(wood,[.155,.077,.022],[.107,.11,.527],.049,.021);
      p.link(0x65311b,[.161,.059,-.079],[.147,.082,.107],.061,.038,7);
      p.link(gold,[.161,.059,-.085],[.16,.06,-.068],.063,.062,7);
      p.link(ink,[.111,.131,.224],[.105,.122,.91],.026,.018);
      p.box(steel,[.121,.122,.266],[.061,.037,.103]);
      p.link(gold,[.109,.121,.484],[.109,.121,.517],.031);
      p.link(wood,[.107,.109,.508],[.105,.107,.812],.021,.014);
      p.link(gold,[.105,.117,.76],[.105,.117,.783],.023);
      p.link(steel,[.105,.122,.87],[.105,.122,.906],.021);
      p.link(ink,[.105,.122,.906],[.105,.122,.91],.013);
      p.link(gold,[.137,.128,.26],[.151,.172,.229],.013,.009);
    }
  });
  const draw = archer && bow(arms,coat,accent,nock);
  const load = kind === 'rifle' && rifleReload(arms,coat,accent);
  const roll = gunner && gunnerArms(root,soldier,arms,coat,accent,side);
  const muzzle = group(arms,archer ? nock : .105,.122,archer ? .006+arrowLength : .91);
  let pitch = 0, heading, previous = 0;
  function animate(time, recoil = 0, target, elevation = 0, reload = 1, check = -1) {
    const breath = Math.sin(time*2.7 + seed*4);
    if (kind === 'rifle') {
      // Pick up the target before the shot. Each barrel converges on
      // the same mark from a different spot on the balcony.
      const dt = Math.max(0,time-previous);
      previous = time;
      if (target) {
        const dx = target.x-root.position.x, dz = target.z-root.position.z;
        const drop = soldier.position.y+arms.position.y+muzzle.position.y-target.y;
        // Limit the downward angle at the rail. The two barrels must
        // still converge below the balcony, never on a corner post.
        const reach = Math.max(dz,drop/Math.tan(.87));
        const yaw = Math.atan2(dx-muzzle.position.x,reach);
        const tilt = Math.atan2(drop,Math.hypot(dx,reach));
        heading ??= root.rotation.y;
        const turn = yaw-heading;
        const step = Math.atan2(Math.sin(turn),Math.cos(turn));
        heading = recoil===1 ? yaw : heading+THREE.MathUtils.clamp(step,-6*dt,6*dt);
        pitch = recoil===1 ? tilt : pitch+THREE.MathUtils.clamp(tilt-pitch,-3*dt,3*dt);
      } else if (reload>=.25) pitch = Math.max(0,pitch-3*dt);
      if (heading!==undefined) root.rotation.y = heading;
      const kick = recoil>.5 ? Math.sin(tau*(1-recoil)) : 0;
      // Lower the lock below the chin and turn outwards on a shared balcony.
      // Follow the hand down the stock, then bring the barrel back to the road.
      const inspect = gesture(check,0,.57,1.72,2.37);
      const stroke = gesture(check,.57,1.06,1.21,1.68);
      const lower = load(reload,stroke);
      const lean = THREE.MathUtils.lerp(.39*THREE.MathUtils.smoothstep(pitch,.54,1.05),.13,lower);
      // Lean over the corner post while aiming and keep the lock clear
      // of the parapet as the second hand reaches for a fresh charge.
      soldier.position.z = .37*lean+.077*lower;
      soldier.rotation.x = lean+.015*breath-.06*kick;
      soldier.rotation.y = side*.37*inspect;
      cap.rotation.x = THREE.MathUtils.lerp(.35*pitch,.52,lower)-lean+.58*inspect-.13*stroke;
      cap.rotation.y = (.29+.35*side)*inspect-.1*stroke;
      arms.rotation.x = THREE.MathUtils.lerp(pitch,.96,lower)-lean-.12*kick+.48*inspect;
      arms.rotation.y = -.2*lower+side*.44*inspect;
      arms.rotation.z = -.1*inspect+.12*stroke;
      return;
    }
    const kick = Math.min(1,(1-recoil)*9)*recoil*recoil;
    soldier.rotation.x = .015*breath - (gunner ? .28*recoil : .13*kick);
    cap.rotation.y = .036*breath + (archer ? .151 : 0);
    arms.rotation.x = gunner ? -1.11*recoil : -.06*kick-elevation-.015*breath;
    if (archer) {
      const inspect=gesture(check,0,.49,1.8,2.31);
      cap.rotation.x=.34*inspect;
      cap.rotation.y+=.21*inspect;
      arms.rotation.x+=.22*inspect;
      arms.rotation.z=-.42*inspect;
      const tip=draw(recoil,check,inspect);
      muzzle.position.z=inspect ? tip : .006+arrowLength;
    } else {
      const bend=roll(check);
      cap.rotation.x=.23*bend;
      cap.rotation.y+=side*.26*bend;
      cap.rotation.z=-side*.23*bend;
    }
  }
  animate(0);
  return {root, animate, muzzle, arms};
}
