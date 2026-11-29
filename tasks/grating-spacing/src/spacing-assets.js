import {THREE} from '../shared/stage.js';

// Asset geometry drafted with gpt-6-astra and fitted to the existing rig.

export function addGratingSpacingAssets({
  stage,
  hardware,
  plate,
  root,
  wavelength,
}) {
  const metal = new THREE.MeshStandardMaterial({
    color: 0xaaa99f,
    metalness: 0.65,
    roughness: 0.48,
  });
  const field = new THREE.MeshStandardMaterial({
    color: 0xe3dfce,
    metalness: 0.15,
    roughness: 0.72,
  });
  const recess = new THREE.MeshStandardMaterial({
    color: 0x343630,
    metalness: 0.25,
    roughness: 0.8,
  });

  const gratingLabel = new THREE.Group();
  gratingLabel.name = 'grating-spacing-blank-specimen-plate';
  plate.add(gratingLabel);

  const sourceLabel = new THREE.Group();
  sourceLabel.name = 'grating-spacing-calibrated-source-plate';
  root.add(sourceLabel);

  function inlay(parent, size, center, material) {
    const mesh = stage.box(parent, size, center, material);
    // Sub-millimetre face layers are below the shadow map's resolution.
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  }

  function fastener(parent, x, y, z) {
    // Flush square heads and dark slots: no projecting bolt shafts.
    inlay(parent, [1.5, 0.06, 1.5], [x, y, z], metal);
    inlay(parent, [0.85, 0.02, 0.16], [x, y - 0.04, z], recess);
  }

  // Entire assembly stays inside the former local [32,5,13] envelope.
  // The inset border suggests an engraved identifier field, deliberately blank.
  stage.box(gratingLabel, [32, 4.8, 13], [0, -21.9, 13], metal);
  inlay(gratingLabel, [27, 0.10, 10], [0, -24.35, 13], recess);
  inlay(gratingLabel, [26.5, 0.06, 9.5], [0, -24.43, 13], field);
  fastener(gratingLabel, -14.5, -24.40, 13);
  fastener(gratingLabel, 14.5, -24.40, 13);

  // A collar mount connects the plate to the cylindrical source post.
  // The plate and bracket remain clear of the power switch below.
  stage.ring(sourceLabel, 10.04, 11.6, 8, [-380, 0, 65], metal, 'z');
  stage.box(sourceLabel, [7, 15, 6], [-380, -17.5, 65], metal);
  stage.box(sourceLabel, [55, 1.8, 13], [-380, -25.9, 65], metal);
  inlay(sourceLabel, [48, 0.08, 10.5], [-380, -26.84, 65], recess);
  inlay(sourceLabel, [47.5, 0.06, 10], [-380, -26.91, 65], field);
  fastener(sourceLabel, -405.5, -26.94, 65);
  fastener(sourceLabel, -354.5, -26.94, 65);

  // Existing print helper supplies the Y-facing lettering; slight face clearance
  // prevents z-fighting without covering hardware or changing optical geometry.
  hardware.print(
    sourceLabel,
    `${wavelength.toFixed(1)} nm`,
    [43, 7.5],
    [-380, -27.1, 65],
    '#20251f',
    'y',
  );
}
