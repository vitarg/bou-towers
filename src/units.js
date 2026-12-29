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
    if (stretch) g.scale(...stretch);
    if (tilt?.isQuaternion) g.applyQuaternion(tilt);
    else if (tilt) g.rotateX(tilt[0]).rotateY(tilt[1]).rotateZ(tilt[2]);
    g.translate(...position);
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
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

  link(c, a, b, r, end = r, sides = 6) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const g = new THREE.CylinderGeometry(end, r, axis.length(), sides);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, axis.normalize());
    this.add(g, c, a.map((v, i) => (v + b[i]) / 2), rotation);
  }

  bake() {
    const g = mergeGeometries(this.shapes);
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  }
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
  p.taper(skin, [0,.084,.013], .087,.111,.168,.96);
  p.oval(hair, [0,.091,-.05], [.11,.106,.08]);
  for (const s of [-1,1]) p.oval(skin, [s*.103,.069,.004], [.019,.031,.023]);
  if (beard) p.taper(hair, [0,.011,.04], .066,.102,.099,.89);
  if (local) {
    const fur = kind === 'cannon' ? 0xc6ae83 : kind === 'archer' ? 0x43332a : ink;
    p.taper(fur,[0,.212,-.008],.131,.139,.141,1,11);
    p.taper(fur,[0,.291,-.008],.139,.105,.031,1,11);
    for (let i = 0; i < 10; i++) {
      p.oval(fur,[.113*Math.sin(i*tau/10),.178,.113*Math.cos(i*tau/10)-.008],[.033,.048,.033]);
    }
    return;
  }
  p.taper(ink,[0,.14,.08],.107,.11,.016,.79,10,[.12,0,0]);
  p.taper(ink,[0,.222,0],.122,.15,.181,.94,10);
  p.taper(officer ? gold : red,[0,.3,0],.15,.152,.025,.94,10);
  p.taper(kind === 'cavalry' ? red : ink,[0,.315,0],.146,.146,.008,.94,10);
  p.box(gold,[0,.214,.131],[.06,.062,.015],[.15,0,Math.PI/4]);
  p.link(gold,[-.11,.217,.063],[0,.163,.126],.009);
  p.link(gold,[.11,.217,.063],[0,.163,.126],.009);
  if (guard || officer) {
    const plume = guard ? red : ivory;
    p.link(plume,[0,.304,.101],[0,.452,.03],.031,.057);
    p.oval(plume,[0,.456,.012],[.064,.075,.078]);
  } else p.oval(red,[0,.341,.085],[.044,.045,.044]);
}

function tunic(p, kind) {
  const guard = kind === 'guard', officer = kind === 'officer';
  const riding = kind === 'cavalry' || officer;
  const coat = riding ? 0x22447b : 0x194336;
  p.taper(coat,[0,.142,0],.121,.173,.284,.7);
  p.taper(coat,[0,-.013,0],.173,.133,.154,.83);
  p.taper(red,[0,.298,0],.114,.1,.047,.89);
  p.taper(riding ? red : ivory,[0,.061,0],.14,.14,.042,.82);
  p.box(gold,[0,.06,.113],[.065,.044,.019]);
  for (const s of [-1,1]) {
    p.oval(guard || riding ? gold : red, [s*.152,.278,0],[.082,.04,.092]);
    if (riding) {
      for (let i = 0; i < 4; i++) {
        p.link(gold,[0,.112+i*.04,.113],[s*(.083+i*.01),.132+i*.04,.082],.008);
      }
    } else {
      p.link(ivory, [s*.126,.293,.074],[-s*.089,.075,.1], .026,.026,4);
    }
  }
  if (!riding) {
    p.box(leather, [0,.179,-.147],[.286,.239,.107]);
    p.link(guard ? 0xd0b790 : 0x938678,[-.177,.306,-.153],[.177,.306,-.153],.072,.072,9);
    for (const s of [-1,1]) p.box(boot, [s*.095,.221,-.173],[.03,.286,.104]);
    p.box(boot, [-.134,.024,.044],[.1,.084,.09]);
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
    p.taper(cloth,[0,.099,0],.083,.112,.215,.78);
    p.taper(cloth,[0,-.025,0],.118,.085,.133,.82);
    p.taper(sash,[0,.029,0],.092,.096,.033,.82);
  });
  const head = part(body,'villager-head',[0,.202,0],p => {
    p.taper(skin,[0,.065,.008],.059,.075,.126,.94);
    p.oval(hair,[0,.076,-.039],[.077,.083,.051]);
    p.taper(ivory,[0,.143,0],.094,.09,.063);
    p.oval(ivory,[0,.171,0],[.091,.039,.09]);
  });
  const arms = part(body,outfit+'-arms',[0,.186,0],p => {
    for (const s of [-1,1]) {
      p.link(cloth,[s*.089,0,0],[s*.121,-.128,.034],.044,.037);
      p.link(cloth,[s*.121,-.128,.034],[s*.083,-.155,.18],.037,.029);
      p.oval(skin,[s*.083,-.155,.18],[.031,.037,.036]);
    }
  });
  const jug = part(arms,'water-jug',[0,-.155,.18],p => {
    p.taper(0xb55227,[0,-.037,0],.055,.084,.093);
    p.taper(0xd77435,[0,.035,0],.084,.049,.058);
    p.taper(0xffcb71,[0,.067,0],.057,.059,.02);
    p.taper(0x502719,[0,.078,0],.044,.044,.004);
  });
  const water = part(jug,'jug-water',[0,.081,0],p => p.taper(0x55bdb9,[0,0,0],.042,.042,.004));
  const legs = [-1,1].map(s => {
    const thigh = part(root,outfit+'-thigh',[s*.048,.25,0],p => p.taper(cloth,[0,-.06,0],.034,.046,.128));
    const calf = part(thigh,'villager-calf',[0,-.119,0],p => {
      p.taper(boot,[0,-.055,0],.027,.04,.119);
      p.box(boot,[0,-.106,.013],[.065,.047,.096]);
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
  disk(0x234046,.025,.038,.227,.157);
  disk(0x305559,.038,.042,.157,.112);
  disk(0xc69b54,.042,.052,.09,.078);
  disk(0x596573,.052,.082,.073,.055);
  disk(steel,.082,.093,.055,.03);
  for(let i=0;i<8;i++){
    const a=i*tau/8, x=Math.sin(a), y=Math.cos(a);
    if(i%2===0) p.link(0xefbd65,[x*.077,y*.077,.046],[x*.187,y*.187,.04],.029,.001,4);
    p.oval(0xf7cb7f,[x*.211,y*.211,.03],[.012,.012,.008]);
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
    p.link(wood,[.214,-.068,.235],[.2,.594,.031],.045,.019);
    p.link(ink,[.201,.127,.148],[.196,.738,-.032],.019,.015);
    p.link(steel,[.196,.723,-.029],[.196,.917,-.083],.018,.001,4);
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
      p.taper(ivory,[0,-.088,0],.059,.078,.231,1.07);
    });
    const calf = part(thigh,'infantry-calf',[0,-.187,0],p => {
      p.taper(boot,[0,-.086,0],.046,.066,.192,1.16);
      p.taper(ink,[0,-.025,0],.067,.069,.035,1.15);
    });
    const foot = part(calf,'infantry-foot',[0,-.173,0],p => {
      p.box(ink,[0,0,.028],[.101,.064,.173]);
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
    p.oval(coat,[0,.02,0],[.277,.296,.711]);
    p.oval(coat,[0,.018,-.376],[.279,.316,.329]);
    p.oval(coat,[0,0,.371],[.256,.309,.32]);
    p.taper(leather,[0,.01,0],.299,.291,.082,.97,10,[Math.PI/2,0,0]);
    p.oval(red,[0,.231,-.059],[.299,.107,.391]);
    p.oval(boot,[0,.281,-.045],[.244,.094,.324]);
    for (const s of [-1,1]) {
      p.box(red,[s*.25,.135,-.061],[.046,.316,.422],[0,0,s*.188]);
      p.box(gold,[s*.279,-.009,-.061],[.047,.042,.422],[0,0,s*.188]);
      p.link(leather,[s*.185,.269,.347],[s*.199,-.07,.536],.026);
      p.link(leather,[s*.199,-.07,.536],[0,-.076,.646],.027);
    }
    p.oval(gold,[0,-.076,.65],[.061,.063,.029]);
    p.link(leather,[-.216,.304,-.325],[.216,.304,-.325],.086);
  });
  const neck = part(horse,kind+'-neck',[0,.071,.392],p => {
    p.link(coat,[0,-.068,0],[0,.474,.235],.223,.127,10);
    p.link(mane,[0,.081,-.171],[0,.534,.159],.083,.059);
    p.oval(coat,[0,.468,.316],[.155,.167,.196],[-.26,0,0]);
    p.link(coat,[0,.511,.333],[0,.269,.641],.132,.089,8);
    p.link(mane,[0,.606,.217],[0,.582,.416],.059,.024);
    // Keep the reins behind the jaw so no stud or broken strap reads
    // as a facial feature in the low views along the bridge.
    for (const s of [-1,1]) {
      p.link(coat,[s*.075,.558,.295],[s*.102,.726,.321],.057,.008,5);
      const strap=[s*.181,.254,.199];
      p.link(boot,[s*.137,.482,.149],strap,.017);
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
      p.box(ink,[s*.306,-.409,.093],[.103,.066,.162]);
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
    p.taper(coat,[0,(hem+.06)/2,0],.217,.124,.06-hem,.85,12);
    p.taper(trim,[0,hem+.01,0],.221,.215,.022,.86,12);
    p.taper(coat,[0,.175,0],.121,.189,.272,.7,10);
    p.taper(gold,[0,.058,0],.147,.14,.044,.85);
    p.box(ink,[0,.058,.123],[.049,.037,.014]);
    p.taper(trim,[0,.313,0],.12,.105,.054,.92);
    for (const s of [-1,1]) {
      p.link(trim,[0,.083,.101],[s*.077,.301,.114],.012);
      p.link(gold,[s*.058,.033,.116],[s*.107,hem,.166],.009);
    }
    p.link(leather,[-.162,.303,.08],[.137,.038,.138],.028,.028,5);
    p.box(leather,[.162,.029,.08],[.117,.109,.114]);
    p.box(gold,[.162,.039,.14],[.04,.034,.01]);
    p.taper(0x75261a,[0,.295,0],.171,.202,.065,.84,10,[0,0,.19]);
  });
  const cap = part(body,kind+'-head',[0,.326,.022],p => {
    head(p,'cannon');
    p.taper(coat,[0,.272,-.008],.143,.144,.045,.99,11);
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
      p.box(ink,[0,0,.031],[.105,.072,.177]);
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
    p.link(accent,[s*.052,-.148,.057],[s*.01,-.135,.24],.056,.042);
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
      p.box(ink,[s*foot,.038,.03+heel],[.105,.075,.174],[0,s*.24,0]);
    }
  });
  const soldier = part(root, kind+'-defender',[0,.382,0],p => {
    p.taper(coat,[0,-.041,0],.204,.126,.214,.79,10);
    p.taper(coat,[0,.173,0],.118,.179,.261,.675);
    p.taper(accent,[0,.313,0],.117,.106,.066,.91);
    p.taper(accent,[0,.05,0],.145,.136,.071,.824);
    p.taper(boot,[0,.048,0],.149,.141,.032,.842);
    p.box(gold,[0,.048,.125],[.046,.029,.012]);
    p.link(ink,[-.068,.085,.112],[-.182,-.164,.131],.027,.013,5);
    p.link(ivory,[-.067,.096,.112],[-.084,.055,.116],.016);
    for (const s of [-1,1]) {
      p.link(accent,[0,.084,.111],[s*.063,.297,.107],.013);
      for (let i=0; i<5; i++) {
        const x = s*(.052+i*.018), z = .122 - i*.009;
        p.link(ivory,[x,.183,z-.009],[x,.25,z],.007);
        p.oval(gold,[x,.25,z],[.009,.013,.01]);
      }
    }
    if (archer) {
      p.link(leather,[-.127,.053,-.129],[.211,.368,-.106],.063,.078);
      for (let i=0;i<4;i++) {
        const x = .327+.019*i, y = .538-.032*i;
        p.link(wood,[.184,.338,-.105],[x,y,-.106],.009);
        p.oval(ivory,[x,y,-.108],[.023,.056,.013],[0,0,-.737]);
      }
    } else if (kind === 'rifle') {
      p.box(leather,[.172,.043,.048],[.085,.105,.099]);
      p.box(gold,[.177,.049,.097],[.031,.02,.014]);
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
      p.link(ink,[.111,.131,.224],[.105,.122,.91],.026,.018);
      p.box(steel,[.121,.122,.266],[.061,.037,.103]);
      p.link(gold,[.109,.121,.484],[.109,.121,.517],.031);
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
        const reach = Math.max(dz,drop/Math.tan(1.05));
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
      soldier.position.z = .24*lean;
      soldier.rotation.x = lean+.015*breath-.06*kick;
      soldier.rotation.y = side*.37*inspect;
      cap.rotation.x = THREE.MathUtils.lerp(.35*pitch,.52,lower)-lean+.58*inspect-.13*stroke;
      cap.rotation.y = (.29+.35*side)*inspect-.1*stroke;
      arms.rotation.x = THREE.MathUtils.lerp(pitch,1,lower)-lean-.12*kick+.48*inspect;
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
