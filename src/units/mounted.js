import { Vector3 } from 'three';
import { part, stride, up, tau } from './rig.js';

// Each successive section trails the shoulders by a little more.
function ridingCape(rider) {
  const collar = part(rider,'commander-cape',[0,.269,-.095]);
  const fold = part(collar,'commander-fold',[0,-.225,0]);
  const hem = part(fold,'commander-hem',[0,-.225,0]);
  // Sway the cloth together so the pleats stay joined across their width.
  collar.rotation.order = 'YXZ';
  return (phase,wind,breath) => {
    collar.rotation.x = .99 + wind*(.1+.125*Math.sin(phase)) - .78*rider.rotation.x;
    collar.rotation.y = .076*wind*Math.sin(phase*.5-.25) + .043*breath;
    fold.rotation.x = .28+.26*wind*Math.sin(phase-1.1);
    hem.rotation.x = .05+.35*wind*Math.sin(phase-2.25);
  };
}

function bridle(horse,neck,rider) {
  const reins = [-1,1].map(side => ({
    side, strap: part(horse,'rein',[0,0,0],'mount-rein')
  }));
  const hand = new Vector3(), axis = new Vector3();
  return () => {
    hand.set(-.123,.133,.274).applyQuaternion(rider.quaternion).add(rider.position);
    for (const {strap,side} of reins) {
      strap.position.set(side*.16,.295,-.036).applyQuaternion(neck.quaternion).add(neck.position);
      strap.scale.y = axis.subVectors(hand,strap.position).length();
      strap.quaternion.setFromUnitVectors(up,axis.normalize());
    }
  };
}

export function cavalry(parent, kind) {
  const horse = part(parent,kind+'-horse',[0,.72,0]);
  const neck = part(horse,kind+'-neck',[0,.071,.392]);
  const tail = part(horse,kind+'-tail',[0,.149,-.615]);
  const tuft = part(tail,kind+'-tail-end',[0,-.215,-.346]);
  const legs = [];
  for (const front of [true,false]) {
    for (const side of [-1,1]) {
      const upper = part(parent,kind+(front ? '-shoulder' : '-haunch'),[side*.136,.701,front ? .39 : -.39]);
      const lower = part(upper,kind+'-shin',[0,-.332,0]);
      const hoof = part(lower,'hoof',[0,-.321,0],'mount-hoof');
      legs.push({front,side,upper,lower,hoof});
    }
  }
  const rider = part(horse,kind+'-rider',[0,.321,-.044]);
  const cap = part(rider,kind+'-head',[0,.313,0]);
  const sword = part(rider,'sabre-arm',[.164,.242,0],'mount-sabre-arm');
  const cape = kind === 'officer' && ridingCape(rider);
  const reins = bridle(horse,neck,rider);
  return (phase, movement, hit, kneel, advance, contact, strideDistance, floor, idle) => {
    const rest = 1-movement-kneel;
    const breath = Math.sin(idle)*rest;
    const nod = -Math.sin(phase)*movement, rise = Math.cos(phase)*movement;
    const bounce = .048*nod + .009*breath - .038*hit - .296*kneel;
    horse.position.y = .72 + bounce;
    horse.rotation.x = .064*rise + .24*kneel;
    neck.rotation.set(.106*nod + .064*breath - .26*hit + .51*kneel,
      .082*Math.sin(idle*.47)*rest,0);
    // At rest let the tail switch independently of the frozen hoof cycle.
    // Delay the tip so the sweep travels down the length of the hair.
    const swish = Math.sin(idle*.86);
    const follow = Math.sin(idle*.86-.55);
    tail.rotation.set(-.3+.16*nod+.058*breath,
      .24*Math.cos(phase*.5)*movement + .33*swish**3*rest,0);
    tuft.rotation.set(.08-.23*Math.sin(phase-1.08)*movement+.083*follow*rest,
      .31*Math.cos(phase*.5-.83)*movement + .41*follow**3*rest,0);
    rider.position.y = .328 + .031*rise;
    rider.rotation.set(.16*movement-.127*nod+.023*breath-hit*.35+kneel*.72,
      .063*rise-.058*kneel, .12*hit);
    cap.rotation.x = .046*nod-.17*hit+.21*kneel;
    sword.rotation.x = .46 + .25*Math.sin(phase+.85)*movement + .043*breath + .43*hit + .74*kneel;
    if (cape) cape(phase,movement,breath);
    reins();
    let landing;
    // Hind pair, fore pair, suspension. During the planted quarter of
    // a stride, move the hoof back exactly as far as the body advances.
    // Ease the return at both ends and fold the legs early enough for
    // the two hooves on the same side to clear each other in midair.
    const stance = .25;
    const distance = Math.min(2.39,strideDistance);
    for (const {front,side,upper,lower,hoof} of legs) {
      const t = (phase/tau + (front ? .615 : 0) + (side < 0 ? .127 : 0)) % 1;
      const swing = Math.max(0,(t-stance)/(1-stance));
      const arc = swing*(1-swing);
      const fold = swing*swing*(3-2*swing) + 2*arc*arc*(1-2*swing);
      const reach = distance*(stance*.5-t+fold) + (front ? -.14 : .12)*kneel;
      const curl = Math.sin(Math.PI*swing)**2*movement;
      const lift = .224*curl;
      const {x,z} = upper.position;
      const sole = .0335 + (floor ? floor(z+reach,x) : 0);
      // The shoulder and hip slide within the torso. Keep the two links
      // within reach and the sole flat all the way through push-off.
      const high = sole+lift+Math.sqrt(.65*.65-reach*reach);
      upper.position.y = Math.min(high,.661+bounce-z*horse.rotation.x);
      stride(upper,lower,.332,.321,upper.position.y-sole-lift,reach,front ? 1 : -1);
      hoof.rotation.x = .68*curl*Math.cos(Math.PI*swing) - upper.rotation.x - lower.rotation.x;
      // A slow frame can span several contacts. Keep each timestamp.
      if ((t+1e-8)%1 < advance) {
        landing = z+distance*stance*.5;
        contact?.(landing,x,(t+1e-8)%1);
      }
    }
    return landing;
  };
}
