import {THREE} from './stage.js';
export function hardware(stage){
 const {box,cylinder,mesh,materials:m,texture,panel,bolt,knob}=stage;
 function housing(parent,size,pos,color=m.black,r=4){
  const [w,h,d]=size,shape=new THREE.Shape();shape.moveTo(-w/2+r,-h/2);shape.lineTo(w/2-r,-h/2);shape.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);shape.lineTo(w/2,h/2-r);shape.quadraticCurveTo(w/2,h/2,w/2-r,h/2);shape.lineTo(-w/2+r,h/2);shape.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);shape.lineTo(-w/2,-h/2+r);shape.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
  const g=new THREE.ExtrudeGeometry(shape,{depth:d-2,bevelEnabled:true,bevelSize:1,bevelThickness:1,bevelSegments:3,curveSegments:8});g.translate(0,0,-d/2+1);const body=mesh(parent,g,color,pos);
  for(const x of [-w/2+12,w/2-12])for(const y of [-h/2+12,h/2-12]){cylinder(parent,7,6,[pos[0]+x,pos[1]+y,pos[2]-d/2-3],m.rubber);bolt(parent,[pos[0]+x,pos[1]+y,pos[2]+d/2+1],2.4);}
  return body;
 }
 function print(parent,text,size,pos,color='#27343d',axis='z'){
  const tex=texture(Math.min(2048,Math.max(128,Math.round(size[0]/size[1]*100))),128,c=>{c.clearRect(0,0,c.canvas.width,128);c.fillStyle=color;c.font='80px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,c.canvas.width/2,64,c.canvas.width-8);});const p=panel(parent,size,pos,tex,axis);if(p){p.material.transparent=true;p.material.depthWrite=false;p.castShadow=false;p.userData.ignoreRay=true;}return p;
 }
 function terminal(parent,pos,color=m.black){cylinder(parent,7,3,pos,m.metal);cylinder(parent,5,10,[pos[0],pos[1],pos[2]+6],color);for(let j=0;j<4;j++)cylinder(parent,5.4,.55,[pos[0],pos[1],pos[2]+3+j*2],color);cylinder(parent,2,1,[pos[0],pos[1],pos[2]+11.5],m.ink);return [pos[0],pos[1],pos[2]+12];}
 function cable(parent,points,color=m.rubber,r=2){return mesh(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v))),64,r,12,false),color);}
 function dialKnob(parent,pos,r=25){const k=knob(parent,pos,r,'z'),pointer=k.children.at(-1);pointer.position.x=r*.55;pointer.scale.x=.42;return k;}
 function spin(k,angle){k.quaternion.copy(k.userData.baseQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),angle));}
 function toggle(parent,pos){const base=new THREE.Group();base.position.set(...pos);parent.add(base);cylinder(base,10,3,[0,0,0],m.metal);const lever=new THREE.Group();base.add(lever);cylinder(lever,3,18,[0,0,10],m.steel);cylinder(lever,5,10,[0,0,21],m.rubber);return {base,lever};}
 return {housing,print,terminal,cable,dialKnob,spin,toggle};
}
