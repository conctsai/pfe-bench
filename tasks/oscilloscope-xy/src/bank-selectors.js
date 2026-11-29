import {THREE} from '../shared/stage.js';

// Selector geometry drafted with gpt-6-astra and fitted to the existing panel.

/**
 * Adds fixed-wired, electrically cycled source selectors.
 * Callers handle registered "press" actions and redraw each returned canvas
 * with the active number (1–3), then set texture.needsUpdate = true.
 * No mechanical animation is applied.
 */
export function addBankSelectors(stage, hardware) {
  const { black, metal, ink } = stage.materials;

  function build(key, x, z, label, labelZ) {
    const root = new THREE.Group();
    stage.root.add(root);

    // All dimensions are millimeters; the camera views from negative Y.
    // The 15 mm bezel keeps B clear of its neighboring counter.
    stage.box(root, [15, 4, 21], [x, -102, z], metal);
    stage.box(root, [11, 4, 10], [x, -106, z + 4], black);

    const writable=stage.texture(128,128,()=>{});
    stage.panel(root,[9,8],[x,-108.1,z+4],writable,'y');

    // Only the lower pushbutton registers presses. The upper window is a readout.
    const button=new THREE.Group();
    root.add(button);
    stage.box(button,[9,4,6],[x,-106,z-6],black);
    stage.box(button,[7,6,4],[x,-107,z-6],ink);
    stage.register(key,button,['press']);

    hardware.print(
      root,
      label,
      [label === 'OUTPUT' ? 24 : 14, 2],
      [x, -101, labelZ],
      '#deded8',
      'y'
    );

    return writable;
  }

  return {
    sourceA: build('sourceA', -106, 28, 'OUTPUT', 42),
    sourceB: build('sourceB', -1, 52, 'BAND', 40)
  };
}
