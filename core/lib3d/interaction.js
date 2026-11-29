import * as THREE from './vendor/three.module.js';
import {CANVAS} from './camera.js';
import {clone} from './core.js';

// Immutable ray scene captured AFTER display updates, at the observation boundary.
// Mutating live poses/camera/visibility before a click cannot change its evidence.
export function createInteraction(root) {
  const targets = new Map(); let observed = null, log = [];
  function register({id, object, actions = ['pick'], hitScale = 1.12}) {
    if (targets.has(id) || !object || hitScale < 1 || hitScale > 1.3) throw new Error('Invalid/duplicate target');
    targets.set(id, {id, object, actions, hitScale}); return id;
  }
  function clear() { for (const m of observed?.meshes ?? []) {m.geometry.dispose();for(const material of (Array.isArray(m.material)?m.material:[m.material]))material.dispose();} }
  function capture(camera) {
    clear(); root.updateWorldMatrix(true, true);
    const meshes = [], proxies = [], bounds = new Map(), owners = new Map([...targets.values()].map(t => [t.object, t]));
    root.traverse(o => {
      if (!o.isMesh) return;
      let target = null;
      for (let p = o; p; p = p.parent) {
        if (!p.visible || p.userData.raycastIgnore) return;
        target ??= owners.get(p);
      }
      // Geometry is copied too: even a live scale/vertex update cannot rewrite history.
      const materials=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();
      const m = new THREE.Mesh(o.geometry.clone(), materials); m.matrixAutoUpdate = false;
      m.matrixWorld.copy(o.matrixWorld); m.userData.target = target?.id ?? null; meshes.push(m);
      if (target) {
        m.geometry.computeBoundingBox();
        const center = m.geometry.boundingBox.getCenter(new THREE.Vector3());
        const proxy = new THREE.Mesh(m.geometry, m.material); proxy.matrixAutoUpdate = false;
        proxy.matrixWorld.copy(m.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(...center.toArray()))
          .multiply(new THREE.Matrix4().makeScale(target.hitScale,target.hitScale,target.hitScale))
          .multiply(new THREE.Matrix4().makeTranslation(...center.clone().negate().toArray()));
        proxy.userData.target = target.id;
        proxy.userData.unpad = m.matrixWorld.clone().multiply(proxy.matrixWorld.clone().invert());
        proxies.push(proxy);
        const b = bounds.get(target.id) ?? {box: new THREE.Box3(), pixels: [Infinity, Infinity, -Infinity, -Infinity], clipped: false};
        const pos = m.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          b.box.expandByPoint(p); p.project(camera);
          b.clipped ||= p.z < -1 || p.z > 1;
          const x = (p.x + 1) * CANVAS[0] / 2, y = (1 - p.y) * CANVAS[1] / 2;
          b.pixels[0] = Math.min(b.pixels[0], x); b.pixels[1] = Math.min(b.pixels[1], y);
          b.pixels[2] = Math.max(b.pixels[2], x); b.pixels[3] = Math.max(b.pixels[3], y);
        }
        bounds.set(target.id, b);
      }
    });
    observed = {camera: camera.clone(), meshes, proxies, targets: [...targets.values()].map(t => ({...t, actions:[...t.actions], bound: bounds.get(t.id)}))};
  }
  function rayAt(x, y) {
    if (!observed) throw new Error('Render an observation before interacting');
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(2*x-1, 1-2*y), observed.camera); return ray;
  }
  function intersections(ray, meshes) {
    return ray.intersectObjects(meshes,false).filter(h=>{
      const m=Array.isArray(h.object.material)?h.object.material[h.face.materialIndex]:h.object.material;
      return m.visible && !(m.transparent && m.opacity===0);
    });
  }
  function inspect(action, x, y) {
    const ray = rayAt(x,y), hits = intersections(ray,observed.meshes), first = hits[0];
    const paddedHits = intersections(ray,observed.proxies), candidates = [];
    for (const t of observed.targets) {
      if (!t.actions.includes(action) || !t.bound) continue;
      const physical = hits.find(h => h.object.userData.target === t.id);
      const padded = paddedHits.find(h => h.object.userData.target === t.id);
      if (!physical && !padded) continue;
      // Undo proxy padding to compare occlusion at the real surface depth.
      // Expanding separate meshes preserves holes and gaps in compound objects.
      const surface = padded?.point.clone().applyMatrix4(padded.object.userData.unpad);
      const distance = physical?.distance ?? surface.sub(ray.ray.origin).dot(ray.ray.direction);
      candidates.push({t, distance});
    }
    candidates.sort((a,b) => a.distance-b.distance);
    const c = candidates[0];
    if (!c) return {hit:false,target:null,in_frame:false,visible:false,target_px:0};
    const [x0,y0,x1,y1] = c.t.bound.pixels;
    const visible = !first || first.object.userData.target === c.t.id || first.distance >= c.distance - 1e-6;
    const in_frame = !c.t.bound.clipped && x0 >= 0 && y0 >= 0 && x1 <= CANVAS[0] && y1 <= CANVAS[1];
    return {hit: visible && x>=0 && x<=1 && y>=0 && y<=1, target:c.t.id, in_frame, visible, target_px:Math.max(0,Math.min(x1-x0,y1-y0))};
  }
  return {register, capture, inspect,
    click(a, step) { const e = {step,action:a.action,x:a.x,y:a.y,...inspect(a.action,a.x,a.y)}; log.push(e); return e.hit ? e.target : null; },
    focusPoint(x,y) { const h=intersections(rayAt(x,y),observed.meshes)[0]; return h ? [h.point.x,-h.point.y,h.point.z] : null; },
    snapshot:()=>clone(log), restore(s){log=clone(s);}, destroy:clear,
  };
}
