// Visibility-equivalent readback for flat printed native surfaces. Internal
// projection is used only to VERIFY a rendered inscription, never returned as
// a specimen pose, camera target, or precision measurement to the policy.
import {THREE,cameraFor} from '../shared/stage.js';
export function panelProjection(panel,view){
 if(!panel?.visible||!panel.material?.map?.image)throw Error('Missing displayed native panel');
 const camera=cameraFor(view),w=panel.geometry.parameters.width,h=panel.geometry.parameters.height;
 panel.updateWorldMatrix(true,false);
 return (u,v)=>{const p=panel.localToWorld(new THREE.Vector3((u-.5)*w,(.5-v)*h,0)).project(camera);return {x:(p.x+1)*640,y:(1-p.y)*360};};
}
export function verifyNativePanel(stage,panel,view,image,{rect=[0,0,1,1],minWidth=300,minHeight=80}={}){
 if(!image||image.width!==1280||image.height!==720)throw Error('Native panel verification requires real RGBA');
 if(Math.abs(view.horizontal)>1||Math.abs(view.vertical)>1)throw Error('Native readback requires a frontal measuring view');
 const source=panel?.material?.map?.image;if(!source?.getContext)throw Error('Native printed texture is unavailable');
 const map=panelProjection(panel,view),[u0,v0,u1,v1]=rect,corners=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]].map(p=>map(...p));
 if(corners.some(p=>p.x<2||p.x>1277||p.y<2||p.y>717))throw Error('Required native indication is cropped');
 const width=Math.hypot(corners[1].x-corners[0].x,corners[1].y-corners[0].y),height=Math.hypot(corners[3].x-corners[0].x,corners[3].y-corners[0].y);
 if(width<minWidth||height<minHeight)throw Error('Native inscription has insufficient pixel resolution');
 const tex=source.getContext('2d',{willReadFrequently:true}).getImageData(0,0,source.width,source.height),camera=cameraFor(view),ray=new THREE.Raycaster();
 const at=(a,x,y)=>{const k=(Math.max(0,Math.min(a.height-1,Math.round(y)))*a.width+Math.max(0,Math.min(a.width-1,Math.round(x))))*4;return [a.data[k],a.data[k+1],a.data[k+2]];};
 const bg=at(tex,4,4),contrast=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
 const nx=Math.ceil(width),ny=Math.ceil(height);let checked=0,changed=0,ink=0,stableMismatch=0;
 const dx=(u1-u0)*tex.width/nx*.8,dy=(v1-v0)*tex.height/ny*.8;
 for(let j=1;j<ny;j+=2)for(let i=1;i<nx;i+=2){
  const u=u0+(u1-u0)*i/nx,v=v0+(v1-v0)*j/ny,p=map(u,v),expected=at(tex,u*(tex.width-1),v*(tex.height-1)),actual=at(image,p.x,p.y);
  // Texture filtering and framebuffer centres may displace an antialiased
  // edge by one pixel. Require a colour match within that native one-pixel
  // footprint, not exact equality to an unfiltered source texel.
  const pixelError=Math.min(...[-1,0,1].flatMap(y=>[-1,0,1].map(x=>contrast(expected,at(image,p.x+x,p.y+y)))));
  checked++;const mismatch=pixelError>45;if(mismatch){
   changed++;const tx=u*(tex.width-1),ty=v*(tex.height-1);
   if([[dx,0],[-dx,0],[0,dy],[0,-dy]].every(([x,y])=>contrast(expected,at(tex,tx+x,ty+y))<12))stableMismatch++;
  }
  // All sampled native ink and every disagreeing background sample must be
  // physically visible. This catches tiny foreground occluders over one digit,
  // even when their area is negligible compared with the full nameplate.
  if(contrast(expected,bg)>45||mismatch){
   ink++;ray.setFromCamera(new THREE.Vector2(p.x/640-1,1-p.y/360),camera);
   const hit=ray.intersectObject(stage.root,true).find(h=>{for(let o=h.object;o;o=o.parent)if(!o.visible||o.userData.ignoreRay)return false;const m=h.object.material;return !(m?.transparent&&m.opacity<.3);});
   if(hit?.object!==panel)throw Error('Native indication is occluded');
  }
 }
 if(ink<12||!checked||changed/checked>.12||stableMismatch>3)throw Error('Rendered native surface does not match its displayed inscription '+JSON.stringify({changed,checked,ink,stableMismatch}));
 return {width:Math.round(width),height:Math.round(height),verified_samples:checked,visible_ink_samples:ink};
}
