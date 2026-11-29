import * as THREE from './vendor/three.module.js';
import {cameraFor, CANVAS} from './camera.js';
import {createInteraction} from './interaction.js';
export {THREE};
export function createStage(canvas, {background = '#dce0dc'} = {}) {
  const renderer = canvas ? new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true}) : null;
  if (renderer) { renderer.setPixelRatio(1); renderer.setSize(...CANVAS, false); renderer.outputColorSpace = THREE.SRGBColorSpace; }
  const scene = new THREE.Scene(); scene.background = new THREE.Color(background);
  scene.add(new THREE.HemisphereLight('#ffffff', '#677780', 2.2));
  const light = new THREE.DirectionalLight('#ffffff', 2); light.position.set(-100, 200, 400); scene.add(light);
  const root = new THREE.Group(); root.scale.y = -1; scene.add(root);
  const updates = new Set(), interaction = createInteraction(root);
  return {renderer, scene, root, updates, interaction,
    registerTarget: def => interaction.register(def),
    render(view) {
      const camera = cameraFor(view); scene.updateMatrixWorld(true);
      for (const f of updates) f(camera);
      scene.updateMatrixWorld(true); renderer?.render(scene, camera); interaction.capture(camera);
    },
    pick(x, y) { const e = interaction.inspect('pick', x, y); return e.hit ? e.target : null; },
    destroy() {
      const resources = new Set();
      root.traverse(o => { if (o.geometry) resources.add(o.geometry); for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m) { resources.add(m); for (const v of Object.values(m)) if (v?.isTexture) resources.add(v); } });
      for (const r of resources) r.dispose(); updates.clear(); interaction.destroy(); renderer?.dispose();
    },
  };
}
export function material(color, lit = false) {
  return lit ? new THREE.MeshStandardMaterial({color, roughness: 1, flatShading: true}) : new THREE.MeshBasicMaterial({color, side: THREE.DoubleSide});
}
export function box(parent, size, position = [0, 0, 0], color = '#bac5c8', lit = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), typeof color === 'string' ? material(color, lit) : color);
  mesh.position.set(...position); parent.add(mesh); return mesh;
}
export function label(parent, text, position, {width = 12, height = 4, color = '#17272c'} = {}) {
  const canvas = document.createElement('canvas'); canvas.width = Math.round(256 * width / height); canvas.height = 256;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = color; ctx.font = '160px DejaVu Sans, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, canvas.width / 2, 128, canvas.width - 16);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide}));
  mesh.userData.raycastIgnore = true; mesh.scale.y = -1; mesh.position.set(...position); parent.add(mesh); return mesh;
}
// Native marks maintain an output width, while their world positions remain exact.
export function tick(stage, parent, x, y, length, z = .01, color = '#142229', widthPx = 1.8) {
  const mesh = box(parent, [1, length, .002], [x, y + length / 2, z], color, false);
  stage.updates.add(camera => {
    const a = parent.localToWorld(new THREE.Vector3(mesh.position.x, mesh.position.y, z));
    const b = parent.localToWorld(new THREE.Vector3(mesh.position.x + 1, mesh.position.y, z));
    a.project(camera); b.project(camera);
    mesh.scale.x = widthPx / Math.max(.001, Math.hypot((b.x - a.x) * 640, (b.y - a.y) * 360));
  });
  return mesh;
}
