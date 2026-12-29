import * as THREE from 'three';
import { arrowGeometry, arrowLength, arrowMaterial } from '../arrow.js';
import { group, part, tau, up } from './rig.js';

function piece(parent, key, position) {
  return part(parent, key, position, 'gar-' + key);
}

// Both a drawing bow and a loading rifle need the hand to follow the
// weapon. Solve the elbow around it without stretching either sleeve.
function loadingArm(arms, kind) {
  const a=.205, b=.224;
  const sleeve = piece(arms,kind+'-elbow',[.166,0,0]);
  const draw = piece(arms,kind+'-draw',[0,0,0]);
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

function bow(arms, x) {
  const string = piece(arms,'bowstring',[x,.122,.245]);
  const draw=loadingArm(arms,'archer');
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
    // Carry the next shaft from the quiver by its nock, tip forward.
    const grip=.006-.113*reach+(nock-.006)*load;
    shaft.visible=u>=.34;
    shaft.rotation.set(-.64*reach,.24*reach,0);
    shaft.position.set(0,0,arrowLength).applyQuaternion(shaft.quaternion);
    shaft.position.x+=x+.151*reach;
    shaft.position.y+=.122+.129*reach;
    shaft.position.z+=shaft.visible?grip:nock;
    draw(x+.021+.151*reach,.122+.129*reach,grip);
    return shaft.position.z;
  };
}

function rifleReload(arms) {
  const draw=loadingArm(arms,'rifle');
  const charge=piece(arms,'rifle-charge',[0,0,0]);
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
function gunnerArms(root, soldier, arms, side) {
  const cradle=group(root);
  // The spare follows the narrow strip between the wheel and the low rim.
  cradle.rotation.y=side*.065;
  const radius=.131;
  const ball=piece(cradle,'cannonball',[side*.17,radius,.564]);
  const [hand,brace]=[side,-side].map(s =>
    piece(arms,s<0 ? 'cannon-left-arm' : 'cannon-right-arm',[s*.16,0,0]));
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
  const nock=.157;
  const root = group();
  piece(root,kind === 'rifle' ? 'rifle-legs' : 'defender-legs',[0,0,0]);
  const soldier = piece(root,kind+'-defender',[0,.382,0]);
  const cap = piece(soldier,kind+'-head',[0,.321,.023]);
  const arms = gunner ? group(soldier,0,.276) : piece(soldier,kind+'-arms',[0,.276,0]);
  const draw = archer && bow(arms,nock);
  const load = kind === 'rifle' && rifleReload(arms);
  const roll = gunner && gunnerArms(root,soldier,arms,side);
  const muzzle = group(arms,archer ? nock : .105,.122,archer ? .006+arrowLength : .91);
  let pitch = 0, heading, previous = 0;
  function animate(time, recoil = 0, target, elevation = 0, reload = 1, check = -1) {
    const breath = Math.sin(time*2.7 + seed*4);
    if (!gunner) soldier.rotation.z = 0;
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
    // The crew reacts after ignition. Stagger the two men by one frame.
    const age=1-recoil;
    const kick=gunner ? gesture(age,side<0?.03:.07,.26,.29,.93)
      : Math.min(1,age*9)*recoil*recoil;
    soldier.rotation.x = .015*breath - (gunner ? .24 : .13)*kick;
    cap.rotation.y = .036*breath + (archer ? .151 : 0);
    arms.rotation.x = gunner ? -.76*kick : -.06*kick-elevation-.015*breath;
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
      cap.rotation.x=.23*bend+.36*kick;
      cap.rotation.y+=side*.26*bend;
      cap.rotation.z=-side*.23*bend;
    }
  }
  animate(0);
  return {root, animate, muzzle, arms, soldier};
}
