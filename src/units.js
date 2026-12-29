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
      stride(thigh,calf,.187,.173,y-.032-.054*swing,z,1);
      foot.rotation.x = .27*swing - thigh.rotation.x - calf.rotation.x;
      // The forward foot touches down as its half-cycle of lift ends.
      const since = (phase/tau + (s>0 ? .75 : .25) + 1e-8) % 1;
      if (since < advance && !death) contact?.(.178*movement,thigh.position.x,since);
    }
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
