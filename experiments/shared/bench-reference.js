import {project} from './stage.js';

export function referenceCamera(renderer, currentView) {
 return {
  hit(id, action, turns) {
   const point = renderer.controlPoint(id, currentView());
   if (!point) throw Error('Reference control is occluded: ' + id);
   return action === 'turn' ? {action, ...point, turns} : {action, ...point};
  },
  lookAt(point, horizontal, vertical, zoom) {
   const current = currentView();
   const {x, y} = project(current, point);
   if (x < 0 || x > 1 || y < 0 || y > 1) throw Error('Reference focus is outside the image');
   return {action: 'look', focus_x: x, focus_y: y,
    horizontal: ((horizontal - current.horizontal + 540) % 360) - 180, vertical: vertical - current.vertical,
    zoom: Math.min(10, zoom / current.zoom)};
  },
 };
}
