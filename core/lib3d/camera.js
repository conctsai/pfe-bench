import * as THREE from './vendor/three.module.js';
import {clone, clamp, rad, finite} from './core.js';
export const CANVAS = [1280, 720];
export const DEFAULT_VIEW = {horizontal: 0, vertical: 0, zoom: 3.2, target: [0, 0, 0]};
// World convention: X right, Y down, Z toward the viewer; stage.root reflects Y.
export function cameraFor(view, {fov = .4, depth = 4000} = {}) {
  const camera = new THREE.PerspectiveCamera(fov, 1280 / 720, .01, 1000000);
  const d = 720 / (2 * Math.tan(rad(fov / 2)) * view.zoom), [x, y, z] = view.target;
  const h = rad(view.horizontal), v = rad(view.vertical);
  camera.near = Math.max(.01, d / 8); camera.far = d + depth;
  camera.position.set(x + d * Math.sin(h) * Math.cos(v), -y + d * Math.sin(v), z + d * Math.cos(h) * Math.cos(v));
  camera.lookAt(x, -y, z); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  return camera;
}
// focusPoint is a ray hit in the last observation, in library coordinates.
// Empty background focuses the previous target plane; no automatic target search.
export function createCamera({front = DEFAULT_VIEW, minZoom = .5, maxZoom = 1000, extent = 2000,
  minHorizontal = -180, maxHorizontal = 180, minVertical = -85, maxVertical = 85} = {}) {
  const initial = clone(front); let view = clone(initial);
  return {
    apply(a, focusPoint = null) {
      if (a.action === 'front') view = clone(initial);
      else if (a.action === 'look') {
        if (a.focus_x !== undefined || a.focus_y !== undefined) {
          const ray = new THREE.Raycaster(), cam = cameraFor(view);
          ray.setFromCamera(new THREE.Vector2(2 * (a.focus_x ?? .5) - 1, 1 - 2 * (a.focus_y ?? .5)), cam);
          const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()), new THREE.Vector3(view.target[0], -view.target[1], view.target[2]));
          const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
          if (focusPoint || p) view.target = (focusPoint ?? [p.x, -p.y, p.z]).map(v => clamp(v, -extent, extent));
        }
        view.horizontal = clamp(view.horizontal + finite(a.horizontal ?? 0), minHorizontal, maxHorizontal);
        view.vertical = clamp(view.vertical + finite(a.vertical ?? 0), minVertical, maxVertical);
        if (a.zoom !== undefined) {
          if (!(finite(a.zoom) > 0)) throw new RangeError('zoom must be positive');
          view.zoom = clamp(view.zoom * a.zoom, minZoom, maxZoom);
        }
      } else throw new Error('Unknown camera action');
    },
    snapshot: () => clone(view), restore(saved) { view = clone(saved); }, camera: () => cameraFor(view),
  };
}
export function project(view, point) {
  const p = new THREE.Vector3(point[0], -point[1], point[2]).project(cameraFor(view));
  return [640 * (p.x + 1), 360 * (1 - p.y), p.z];
}
// Actual projection, including tilt/depth. Caller supplies two marks separated
// by HALF the smallest physical division, both within the requested close view.
export function resolutionAt(view, a, b) {
  const p = project(view, a), q = project(view, b);
  const visible = [p, q].every(([x, y, z]) => x >= 0 && x <= 1280 && y >= 0 && y <= 720 && z >= -1 && z <= 1);
  const pixels = Math.hypot(p[0] - q[0], p[1] - q[1]);
  return {pixels, visible, ok: visible && pixels >= 8};
}

// Author/reference-only helper: normalized image coordinates, no environment access.
export function imagePoint(view, point) {
  const [x, y] = project(view, point); return {x: x / CANVAS[0], y: y / CANVAS[1]};
}
