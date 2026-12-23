import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Load Ch36_Character.glb (converted from Ch36_nonPBR.fbx) and extract a normalized character descriptor
 * compatible with our procedural IK animation baker and GLTFExporter.
 */
export async function loadCh36Character(url = './assets/Ch36_Character.glb') {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const rootGroup = gltf.scene;
  rootGroup.name = 'Ch36_Mage';

  let skeleton = null;
  let skinnedMesh = null;
  rootGroup.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        obj.material.roughness = 0.62;
        obj.material.metalness = 0.08;
      }
    }
    if (obj.isSkinnedMesh && !skinnedMesh) {
      skinnedMesh = obj;
      skeleton = obj.skeleton;
    }
  });

  if (!skeleton) {
    throw new Error('Ch36_Character.glb does not contain a Skeleton.');
  }

  // GLTFLoader already initializes bones in their exact bind/rest pose.
  // Do NOT call skeleton.pose() here because Armature parent (+90deg X) is not in skeleton.bones
  // and skeleton.pose() would overwrite Hips local transform with world-space boneInverse^-1.
  rootGroup.updateMatrixWorld(true);

  // Measure ground offset so lowest mesh vertex rests cleanly at Y = 0
  const box = new THREE.Box3().setFromObject(rootGroup);
  if (Math.abs(box.min.y) > 0.002) {
    const hipsBone = skeleton.bones.find((b) => b.name === 'Hips');
    if (hipsBone && hipsBone.parent) {
      const parentWorldQ = hipsBone.parent.getWorldQuaternion(new THREE.Quaternion());
      const worldShift = new THREE.Vector3(0, -box.min.y, 0);
      hipsBone.position.add(worldShift.applyQuaternion(parentWorldQ.clone().invert()));
      rootGroup.updateMatrixWorld(true);
    }
  }

  const boneMap = {};
  const restLocalPos = {};
  const restLocalQ = {};
  const restWorldQ = {};
  const restWorldPos = {};

  for (const b of skeleton.bones) {
    boneMap[b.name] = b;
    restLocalPos[b.name] = b.position.clone();
    restLocalQ[b.name] = b.quaternion.clone();
    restWorldQ[b.name] = new THREE.Quaternion();
    b.getWorldQuaternion(restWorldQ[b.name]);
    restWorldPos[b.name] = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  }

  const dist = (a, b) => restWorldPos[a].distanceTo(restWorldPos[b]);

  return {
    name: 'Ch36',
    group: rootGroup,
    mesh: skinnedMesh,
    skeleton,
    bones: skeleton.bones,
    boneMap,
    restLocalPos,
    restLocalQ,
    restWorldQ,
    restWorldPos,
    hipsRestPos: boneMap.Hips.position.clone(),
    armLengths: {
      leftUpper: dist('LeftArm', 'LeftForeArm'),
      leftLower: dist('LeftForeArm', 'LeftHand'),
      rightUpper: dist('RightArm', 'RightForeArm'),
      rightLower: dist('RightForeArm', 'RightHand'),
    },
    legLengths: {
      leftUpper: dist('LeftUpLeg', 'LeftLeg'),
      leftLower: dist('LeftLeg', 'LeftFoot'),
      rightUpper: dist('RightUpLeg', 'RightLeg'),
      rightLower: dist('RightLeg', 'RightFoot'),
      ankleHeight: (restWorldPos.LeftFoot.y + restWorldPos.RightFoot.y) * 0.5,
    },
  };
}

/**
 * Also enrich procedural createStylizedCharacter() with the exact same rest-pose descriptor fields.
 */
export function enrichCharacterDescriptor(ch) {
  ch.skeleton.pose();
  ch.group.updateMatrixWorld(true);

  const restLocalPos = {};
  const restLocalQ = {};
  const restWorldQ = {};
  const restWorldPos = {};

  for (const b of ch.bones) {
    restLocalPos[b.name] = b.position.clone();
    restLocalQ[b.name] = b.quaternion.clone();
    restWorldQ[b.name] = new THREE.Quaternion();
    b.getWorldQuaternion(restWorldQ[b.name]);
    restWorldPos[b.name] = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  }

  const dist = (a, b) => restWorldPos[a].distanceTo(restWorldPos[b]);

  return {
    ...ch,
    name: 'Mannequin',
    restLocalPos,
    restLocalQ,
    restWorldQ,
    restWorldPos,
    hipsRestPos: ch.boneMap.Hips.position.clone(),
    armLengths: {
      leftUpper: dist('LeftArm', 'LeftForeArm'),
      leftLower: dist('LeftForeArm', 'LeftHand'),
      rightUpper: dist('RightArm', 'RightForeArm'),
      rightLower: dist('RightForeArm', 'RightHand'),
    },
    legLengths: {
      leftUpper: dist('LeftUpLeg', 'LeftLeg'),
      leftLower: dist('LeftLeg', 'LeftFoot'),
      rightUpper: dist('RightUpLeg', 'RightLeg'),
      rightLower: dist('RightLeg', 'RightFoot'),
      ankleHeight: (restWorldPos.LeftFoot.y + restWorldPos.RightFoot.y) * 0.5,
    },
  };
}

/**
 * Create a stylized Arcane Wizard Staff mesh that attaches cleanly to LeftHand or RightHand.
 */
export function createArcaneStaff() {
  const staff = new THREE.Group();
  staff.name = 'ArcaneStaff';

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.65, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b84d, roughness: 0.35, metalness: 0.75 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x38d9ff,
    emissive: 0x1aa8e8,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.1,
  });

  // Shaft length 1.68m centered around grip (grip at local 0,0,0 -> shaft from -0.82 to +0.86)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 1.62, 12), woodMat);
  shaft.position.y = 0.02;
  shaft.castShadow = true;
  staff.add(shaft);

  // Bottom ferrule cap
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 10), goldMat);
  cap.rotation.x = Math.PI;
  cap.position.y = -0.83;
  staff.add(cap);

  // Grip wrap
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.20, 12), goldMat);
  grip.position.y = 0.0;
  staff.add(grip);

  // Ornate top cradle + floating arcane crystal
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 10, 20), goldMat);
  collar.position.y = 0.85;
  staff.add(collar);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.008, 8, 24), goldMat);
  ring.position.y = 0.96;
  ring.rotation.y = Math.PI * 0.25;
  staff.add(ring);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), crystalMat);
  crystal.scale.set(0.85, 1.45, 0.85);
  crystal.position.y = 0.96;
  staff.add(crystal);

  return staff;
}

/**
 * Create a stylized open Arcane Spellbook (Grimoire) that rests cleanly on an open upward-facing palm.
 * Local orientation: +Y = open pages facing UP toward eyes, +Z = spine direction (top-to-bottom).
 */
export function createArcaneBook() {
  const book = new THREE.Group();
  book.name = 'ArcaneSpellbook';

  const coverMat = new THREE.MeshStandardMaterial({ color: 0x4c1d3d, roughness: 0.58, metalness: 0.14 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8bc52, roughness: 0.32, metalness: 0.78 });
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd6, roughness: 0.82, metalness: 0.02 });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0x4be8ff,
    emissive: 0x22c8f0,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Rounded central spine resting on palm
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.245, 12), coverMat);
  spine.rotation.x = Math.PI * 0.5;
  spine.position.set(0, 0.008, 0);
  spine.castShadow = true;
  book.add(spine);

  // Spine gold trim ribs
  for (const rz of [-0.09, 0.0, 0.09]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0035, 8, 14, Math.PI), goldMat);
    band.rotation.x = Math.PI;
    band.position.set(0, 0.008, rz);
    book.add(band);
  }

  // Left & Right hinged open covers + parchment page blocks + glowing rune lines
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(side * 0.012, 0.012, 0);
    wing.rotation.z = side * 0.26; // crisp open ~150° V-angle!

    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.012, 0.245), coverMat);
    cover.position.set(side * 0.072, 0, 0);
    cover.castShadow = true;
    cover.receiveShadow = true;
    wing.add(cover);

    // Gold brass corner clasps
    for (const cz of [-0.112, 0.112]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.015, 0.022), goldMat);
      corner.position.set(side * 0.136, 0.001, cz);
      wing.add(corner);
    }

    // Layered parchment page block
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.022, 0.228), pageMat);
    pages.position.set(side * 0.068, 0.016, 0);
    pages.castShadow = true;
    wing.add(pages);

    // Glowing arcane rune circle / text lines on open page
    if (side === 1) {
      const sigil = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0028, 6, 20), runeMat);
      sigil.rotation.x = Math.PI * 0.5;
      sigil.position.set(0.068, 0.029, -0.015);
      wing.add(sigil);
    }
    for (let li = 0; li < 4; li++) {
      const lineLen = side === -1 ? 0.088 - (li % 2) * 0.018 : 0.072;
      const line = new THREE.Mesh(new THREE.BoxGeometry(lineLen, 0.002, 0.006), runeMat);
      const lz = side === -1 ? -0.065 + li * 0.040 : 0.045 + li * 0.018;
      if (side === 1 && li > 2) continue;
      line.position.set(side * 0.068, 0.029, lz);
      wing.add(line);
    }

    book.add(wing);
  }

  // Hanging gold-tipped crimson bookmark ribbon at front edge
  const ribbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.002, 0.075),
    new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.7 })
  );
  ribbon.position.set(0.005, 0.016, 0.132);
  ribbon.rotation.x = 0.45;
  book.add(ribbon);

  return book;
}
