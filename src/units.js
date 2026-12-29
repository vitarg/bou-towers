import {MathUtils} from 'three';
import {model} from './models.js';
import {part, group, stride, tau, unitMaterials} from './units/rig.js';
import {cavalry} from './units/mounted.js';

export {unitMaterials};
export {createHero, createVillager} from './units/people.js';
export {createDefender} from './units/garrison.js';

export const guardShieldGeometry = () => model('buckler');

function infantry(parent, kind) {
  const guard = kind === 'guard';
  if (guard) parent.scale.set(1.13,1.055,1.13);
  const body = part(parent,kind,[0,.41,0]);
  const cap = part(body,kind+'-head',[0,.311,.007]);
  const arm = part(body,kind+'-arm',[-.17,.239,0]);
  const shield = guard && part(body,'buckler',[-.268,.181,.216]);
  if (shield) shield.rotation.order = 'YXZ';
  const legs = [-1,1].map(s => {
    const thigh = part(parent,'infantry-thigh',[s*.079,.4,0]);
    const calf = part(thigh,'infantry-calf',[0,-.187,0]);
    const foot = part(calf,'infantry-foot',[0,-.173,0]);
    return {s, thigh, calf, foot};
  });
  return (phase, movement, hit, kneel, advance, contact, strideDistance, floor, idle) => {
    const wave = Math.sin(phase)*movement;
    const sway = Math.cos(phase)*movement;
    const breath = Math.sin(idle)*(1-movement)*(1-kneel);
    const distance = strideDistance/parent.scale.z;
    let y = .384 - .046*wave*wave + .005*breath - .024*hit - .177*kneel;
    body.rotation.set(.105*movement + .021*breath - hit*.29 + .62*kneel,
      wave*.13 - .058*kneel, sway*.045 + hit*.093);
    cap.rotation.set(-.065*movement + .034*wave*sway - .12*hit + .26*kneel,
      -.102*wave + .07*Math.sin(idle*.47)*(1-kneel), -.026*sway);
    if (shield) {
      arm.rotation.x = .18*hit - .08*wave;
      shield.rotation.set(-.46-.042*wave+.15*hit+.46*kneel,-.87+.09*wave-.64*kneel,-.14*wave);
      shield.position.set(-.268+.064*kneel,.181,.216-.027*hit);
    } else arm.rotation.x = -.68*wave + .21*hit - .8*kneel;
    for (const leg of legs) {
      const {s,thigh} = leg;
      const t = (phase/tau + (s>0 ? .75 : .25)) % 1;
      // The planted boot travels back one half-stride at road speed.
      // Its return arc has the same velocity at toe-off and at landing.
      const swing = Math.max(0,2*t-1);
      const curl = Math.sin(Math.PI*swing)**2;
      const z = distance*(.25-t+swing*swing*(3-2*swing)) - .084*kneel;
      const x = thigh.position.x*parent.scale.x;
      const ground = floor ? floor(z*parent.scale.z,x)/parent.scale.y : 0;
      leg.z = z;
      leg.ankle = .032 + ground + .089*curl*movement + .052*kneel;
      leg.pitch = .52*curl*Math.cos(Math.PI*swing)*movement + .54*kneel;
      // Lower the hips on a slope instead of stretching the downhill leg.
      y = Math.min(y,leg.ankle+Math.sqrt(.359**2-z*z));
      const since = (t+1e-8)%1;
      if (since < advance) contact?.(strideDistance*.25,x,since);
    }
    body.position.y = y;
    for (const {thigh, calf, foot, ankle, z, pitch} of legs) {
      thigh.position.y = y;
      stride(thigh,calf,.187,.173,y-ankle,z,1);
      foot.rotation.x = pitch - thigh.rotation.x - calf.rotation.x;
    }
  };
}

export function createUnit(kind, seed = 0, colors = unitMaterials) {
  const mounted = kind === 'officer' || kind === 'cavalry';
  const root = group(), body = group(root);
  const move = mounted ? cavalry(body, kind) : infantry(body, kind);
  const meshes = [];
  root.traverse(m => { if (m.isMesh) meshes.push(m); });
  const start = (seed * 2.4) % tau, strideLength = mounted ? 2.39 : .782;
  let phase = start, lastTime, lastColor = -1, movement = 0, span = 0;
  function animate(time, speed, hit = 0, death = 0, contact, floor) {
    if (time < lastTime) {
      phase = start;
      movement = span = 0;
      lastTime = undefined;
    }
    const dt = time-(lastTime ?? time);
    // At a halt finish lowering the raised feet without pulling the planted
    // ones together. At a slow pace shorten the stride, not its ground speed.
    const walking = speed>0 && !death;
    const pace = Math.min(1,speed/(mounted ? 1.25 : .69));
    if (walking) {
      const startUp = lastTime===undefined ? 1 : dt*7;
      movement = Math.min(pace,movement+startUp);
      span = Math.min(pace,span+startUp);
    } else if (!death) movement = Math.max(0,movement-dt*5);
    lastTime = time;
    const advance = walking ? dt*speed/(strideLength*pace) : 0;
    phase = (phase + advance*tau) % (2*tau);
    const kneel = MathUtils.smoothstep(death,0,.62);
    const recoil = hit*(.52+.66*Math.sin(Math.PI*hit));
    const landing = move(phase, movement*(1-kneel), recoil, kneel, advance,
      contact && ((along,across,t) => contact(along,across,t*strideLength*pace/speed)),
      strideLength*span*(1-kneel)/root.scale.z,floor,time*2.7+start);
    // The knees give way first. Roll onto the shoulder and settle after contact.
    const roll = MathUtils.smoothstep(death,.23,.87);
    const rebound = Math.sin(Math.PI*MathUtils.smoothstep(death,.82,1));
    const tilt = 1.54*roll-.055*rebound;
    body.rotation.z = (seed % 2 ? 1 : -1)*tilt;
    const width = mounted ? .37 : kind==='guard' ? .328 : .246;
    body.position.y = Math.max((mounted ? .2 : .14)*Math.sin(tilt),
      width*Math.sin(tilt) - (mounted ? .23 : .084)*Math.cos(tilt)) + .019*rebound;
    const color = Math.round(hit * 6);
    if (color !== lastColor) {
      for (const mesh of meshes) mesh.material = colors[color];
      lastColor = color;
    }
    return landing;
  }
  animate(0,0);
  lastTime = undefined;
  const shield = kind === 'guard' ? meshes.find(m=>m.name==='buckler') : null;
  return {root, meshes, animate, shield};
}
