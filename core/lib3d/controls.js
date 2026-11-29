import {clone, clamp, createRng, handDelta, finite, rad} from './core.js';
import {THREE, box, label, material} from './scene.js';

// Physical widgets, with a pointer/lever/button travel and native status lamp.
export function createControlVisual(parent, {kind='knob',position=[0,0,0],radius=7,values=['0','1'],title=''} = {}) {
  const group=new THREE.Group(); group.position.set(...position); parent.add(group);
  const moving=new THREE.Group(); group.add(moving);
  if (kind==='knob'||kind==='band') {
    const disc=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,4,48),material('#425960',true)); disc.rotation.x=Math.PI/2;moving.add(disc);
    box(moving,[1,radius*.7,.3],[0,-radius*.5,2.2],'#fff2be',false);
    for(let i=0;i<values.length;i++) {
      const a=rad(-135+270*i/Math.max(1,values.length-1)),r=radius+3;
      box(group,[.7,1,.2],[Math.sin(a)*r,-Math.cos(a)*r,0],'#17272c',false);
      if(typeof document!=='undefined') label(group,String(values[i]),[Math.sin(a)*(r+3),-Math.cos(a)*(r+3),.1],{width:5,height:2.8});
    }
  } else {
    box(group,[radius*1.6,radius*2,2],[0,0,-1],'#273e46');
    if(kind==='toggle') { box(moving,[3,radius*1.3,3],[0,0,2],'#edede3');box(moving,[4,4,3],[0,-radius*.45,3],'#f1bf58'); }
    else box(moving,[radius*1.2,radius*1.25,3],[0,0,1],'#718b99');
  }
  const lamp=box(group,[2,2,.5],[radius+2,0,1],'#482c23',false);
  if(title && typeof document!=='undefined') label(group,title,[0,-radius-10,0],{width:25,height:3});
  return {group,set({fraction=0,active=false,pressed=false}={}) {
    if(kind==='knob'||kind==='band') moving.rotation.z=rad(-135+270*fraction);
    else if(kind==='toggle') moving.rotation.x=rad(active?-28:28);
    else moving.position.z=pressed||active?-1:0;
    lamp.material.color.set(active?'#78dc7a':'#482c23');
  }};
}

// Mechanical play: total backlash width is preserved through every reversal.
export function createControls({seed=1,stage}={}) {
  const rng=createRng(seed),defs=new Map(); let state={};
  function register(def) {
    const {id,kind='knob',object,visual}=def;
    if(defs.has(id)||!['knob','band','toggle','button'].includes(kind))throw new Error('Invalid/duplicate control');
    const d={min:0,max:1,unitsPerTurn:1,values:[false,true],...def,kind};
    if(kind==='band') { d.min=0;d.max=d.values.length-1;d.unitsPerTurn=def.unitsPerTurn??d.values.length; }
    const value=kind==='toggle'?d.values.indexOf(def.value??d.values[0]):clamp(def.value??0,d.min,d.max);
    state[id]={shaft:value,value,turns:0,count:0,total_seconds:0,remaining:0,active:false};defs.set(id,d);
    if(stage)stage.registerTarget({id,object:object??visual?.group,actions:[kind==='knob'||kind==='band'?'turn':'press'],hitScale:def.hitScale??1.12});
    return id;
  }
  return {register,
    // target is supplied only by the action layer's observed-image ray cast.
    apply(a,target) {
      const d=defs.get(target),s=state[target];if(!d)return;
      if(a.action==='turn'&&(d.kind==='knob'||d.kind==='band')) {
        const amount=handDelta(rng,finite(a.turns),d.noise)*d.unitsPerTurn,half=(d.backlash??0)/2;
        s.shaft=clamp(s.shaft+amount,d.min-half,d.max+half);
        s.value=clamp(clamp(s.value,s.shaft-half,s.shaft+half),d.min,d.max);s.turns+=amount/d.unitsPerTurn;
      } else if(a.action==='press'&&(d.kind==='toggle'||d.kind==='button')) {
        const duration=clamp(a.duration??.1,0,d.maxDuration??60);
        if(d.kind==='toggle')s.value=(s.value+1)%d.values.length;
        else {s.count++;s.total_seconds+=duration;s.remaining=duration;if(d.latching)s.active=!s.active;}
        return duration; // Internal simulation time, never an observation.
      }
    },
    value(id) {const d=defs.get(id),s=state[id];return d.kind==='toggle'?d.values[s.value]:d.kind==='band'?d.values[Math.round(s.value)]:d.kind==='button'?(s.active||s.remaining>0):s.value;},
    advance(seconds){for(const s of Object.values(state))s.remaining=Math.max(0,s.remaining-seconds);},
    render(){for(const [id,d] of defs){const s=state[id];d.visual?.set({fraction:(d.kind==='band'?Math.round(s.value):s.value)/(d.max-d.min)-(d.min/(d.max-d.min)),active:d.kind==='toggle'?s.value>0:s.active,pressed:s.remaining>0});}},
    snapshot:()=>({state:clone(state),rng:rng.snapshot()}),
    restore(s){state=clone(s.state);rng.restore(s.rng);},
  };
}
