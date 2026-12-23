import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

const FINGER_CONFIG = {
  Thumb: { offset: [0.032, -0.014, 0.044], dir: [0.68, -0.22, 0.70], lens: [0.034, 0.028, 0.022], r: 0.0105 },
  Index: { offset: [0.076, -0.004, 0.030], dir: [1.0, 0.0, 0.08], lens: [0.038, 0.026, 0.020], r: 0.0092 },
  Middle: { offset: [0.080, -0.002, 0.008], dir: [1.0, 0.0, 0.0], lens: [0.042, 0.028, 0.021], r: 0.0095 },
  Ring: { offset: [0.076, -0.004, -0.014], dir: [1.0, 0.0, -0.06], lens: [0.038, 0.026, 0.019], r: 0.0088 },
  Pinky: { offset: [0.068, -0.007, -0.034], dir: [0.98, 0.0, -0.14], lens: [0.031, 0.022, 0.017], r: 0.0078 },
};

function createBoneNode(name, parent, pos) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(pos[0], pos[1], pos[2]);
  if (parent) parent.add(b);
  return b;
}

/**
 * Create a clean standard Humanoid/Mixamo-compatible skeleton (Y-up, facing +Z).
 */
export function buildHumanoidBones() {
  const bones = [];
  const boneMap = {};
  const idxMap = {};

  const reg = (name, parent, pos) => {
    const b = createBoneNode(name, parent, pos);
    idxMap[name] = bones.length;
    bones.push(b);
    boneMap[name] = b;
    return b;
  };

  const root = reg('Root', null, [0, 0, 0]);
  const hips = reg('Hips', root, [0, 0.96, 0]);
  const spine = reg('Spine', hips, [0, 0.12, 0]);
  const spine1 = reg('Spine1', spine, [0, 0.15, 0]);
  const spine2 = reg('Spine2', spine1, [0, 0.15, 0]);
  const neck = reg('Neck', spine2, [0, 0.15, 0]);
  reg('Head', neck, [0, 0.10, 0]);

  for (const side of ['Left', 'Right']) {
    const s = side === 'Left' ? 1 : -1;
    const sh = reg(`${side}Shoulder`, spine2, [s * 0.06, 0.11, 0]);
    const arm = reg(`${side}Arm`, sh, [s * 0.13, 0, 0]);
    const fore = reg(`${side}ForeArm`, arm, [s * 0.27, 0, 0]);
    const hand = reg(`${side}Hand`, fore, [s * 0.25, 0, 0]);

    for (const fname of FINGER_NAMES) {
      const fc = FINGER_CONFIG[fname];
      const dir = new THREE.Vector3(s * fc.dir[0], fc.dir[1], fc.dir[2]).normalize();
      let parentBone = hand;
      for (let seg = 1; seg <= 3; seg++) {
        const offset =
          seg === 1
            ? [s * fc.offset[0], fc.offset[1], fc.offset[2]]
            : [dir.x * fc.lens[seg - 2], dir.y * fc.lens[seg - 2], dir.z * fc.lens[seg - 2]];
        parentBone = reg(`${side}Hand${fname}${seg}`, parentBone, offset);
      }
    }

    const upLeg = reg(`${side}UpLeg`, hips, [s * 0.10, -0.04, 0]);
    const leg = reg(`${side}Leg`, upLeg, [0, -0.42, 0]);
    const foot = reg(`${side}Foot`, leg, [0, -0.41, 0]);
    reg(`${side}ToeBase`, foot, [0, -0.06, 0.11]);
  }

  root.updateMatrixWorld(true);
  const restWorldPos = {};
  for (const b of bones) {
    restWorldPos[b.name] = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  }

  return { root, bones, boneMap, idxMap, restWorldPos };
}

/**
 * Helper to tag a BufferGeometry with vertex colors + 4-bone skinIndex/skinWeight.
 * Computes smooth vertex normals BEFORE converting to non-indexed so curved mannequin shells shade smoothly!
 */
function prepareSkinnedPart(geo, colorHex, weightFn) {
  geo.computeVertexNormals();
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;

  const pos = nonIndexed.getAttribute('position');
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const col = new THREE.Color(colorHex);
  const v = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;

    const w = weightFn(v);
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      skinIndices[i * 4 + k] = w[k] ? w[k][0] : 0;
      const wt = w[k] ? w[k][1] : 0;
      skinWeights[i * 4 + k] = wt;
      sum += wt;
    }
    if (sum > 0) {
      for (let k = 0; k < 4; k++) skinWeights[i * 4 + k] /= sum;
    } else {
      skinWeights[i * 4] = 1;
    }
  }

  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIndexed.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  nonIndexed.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  if (nonIndexed.hasAttribute('uv')) nonIndexed.deleteAttribute('uv');
  return nonIndexed;
}

/**
 * Smooth LatheGeometry limb segment oriented cleanly from p0 -> p1 with anatomical profile radii.
 * profile: array of [t (0..1), radius]
 */
function makeSculptedLimb(p0, p1, profile, radialSegs = 22, colorHex = 0xd6dce4, b0Idx = 0, b1Idx = 0, blendRange = 0.22) {
  const start = new THREE.Vector3(...p0);
  const end = new THREE.Vector3(...p1);
  const axis = new THREE.Vector3().subVectors(end, start);
  const len = Math.max(1e-4, axis.length());
  const dir = axis.clone().normalize();

  const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(0.001, r), t * len));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const mat = new THREE.Matrix4().compose(start, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);

  // Pure rigid bone skinning when blendRange === 0 (zero spikes/flanges on ball-jointed mannequin shells!)
  return prepareSkinnedPart(geo, colorHex, () => [[b0Idx, 1]]);
}

function makeCapsuleSegment(p0, p1, r0, r1, radialSegs = 12, colorHex = 0xd6dce4, b0Idx = 0, b1Idx = 0, blendRange = 0.22) {
  return makeSculptedLimb(
    p0,
    p1,
    [
      [0.0, r0 * 0.65],
      [0.08, r0],
      [0.5, (r0 + r1) * 0.5],
      [0.92, r1],
      [1.0, r1 * 0.65],
    ],
    radialSegs,
    colorHex,
    b0Idx,
    b1Idx,
    blendRange
  );
}

/**
 * Smooth vertical LatheGeometry shell (for sculpted head, torso, chest, pelvis) with optional X/Z oval scaling.
 */
function makeLatheShell(center, profile, scaleXZ, radialSegs, colorHex, weightFn) {
  const pts = profile.map(([y, r]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.scale(scaleXZ[0], 1, scaleXZ[1]);
  geo.translate(center[0], center[1], center[2]);
  return prepareSkinnedPart(geo, colorHex, weightFn);
}

function makeSpherePart(center, scale, colorHex, boneIdx, segs = 20, rotEuler = [0, 0, 0]) {
  const geo = new THREE.SphereGeometry(1, segs, Math.max(12, Math.floor(segs * 0.75)));
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...center),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotEuler)),
    new THREE.Vector3(scale[0], scale[1], scale[2])
  );
  geo.applyMatrix4(m);
  return prepareSkinnedPart(geo, colorHex, () => [[boneIdx, 1]]);
}

function makeRoundedFootPart(center, scale, colorHex, boneIdx, flatBottomY = 0.0) {
  const geo = new THREE.SphereGeometry(1, 22, 16);
  geo.scale(scale[0], scale[1], scale[2]);
  geo.translate(center[0], center[1], center[2]);
  // Flatten sole cleanly so the foot rests flush on Y = flatBottomY
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < flatBottomY) pos.setY(i, flatBottomY);
  }
  pos.needsUpdate = true;
  return prepareSkinnedPart(geo, colorHex, () => [[boneIdx, 1]]);
}

/**
 * Create a clean, sculpted studio animation Mannequin (UE5 Manny / Blender Dummy aesthetic) grounded at Y = 0.
 */
export function createStylizedCharacter() {
  const { root, bones, boneMap, idxMap, restWorldPos } = buildHumanoidBones();
  const parts = [];

  // Neutral high-readability matte-ceramic mannequin palette
  const C_SHELL = 0xd7dde5;      // primary smooth body shell
  const C_SHELL_SOFT = 0xc2cbd6; // secondary subtle contour shell (abdomen/back/palms)
  const C_JOINT = 0x2a313b;      // satin graphite articulated ball joints & seam rings
  const C_MARKER = 0x38bdf8;     // subtle minimal orientation marker (+Z front)

  // === PELVIS / HIPS (sculpted rounded athletic cup + waist ring) ===
  parts.push(
    makeLatheShell(
      [0, 0.87, 0],
      [
        [0.0, 0.01],
        [0.02, 0.072],
        [0.06, 0.118],
        [0.12, 0.132],
        [0.17, 0.122],
        [0.195, 0.095],
      ],
      [1.12, 0.80],
      26,
      C_SHELL,
      () => [[idxMap.Hips, 1]]
    )
  );
  // Subtle waist articulation ring (100% Spine so zero tearing!)
  parts.push(
    makeLatheShell(
      [0, 1.045, 0],
      [
        [0.0, 0.088],
        [0.015, 0.104],
        [0.032, 0.104],
        [0.045, 0.088],
      ],
      [1.08, 0.78],
      26,
      C_JOINT,
      () => [[idxMap.Spine, 1]]
    )
  );
  parts.push(makeSpherePart([0, 0.99, 0.104], [0.015, 0.015, 0.008], C_MARKER, idxMap.Hips, 12));

  // === ABDOMEN / MID-SPINE (smooth closed rounded athletic midsection, 100% Spine1) ===
  parts.push(
    makeLatheShell(
      [0, 1.055, 0],
      [
        [0.0, 0.001],
        [0.02, 0.092],
        [0.06, 0.112],
        [0.12, 0.118],
        [0.18, 0.126],
        [0.215, 0.118],
        [0.23, 0.001],
      ],
      [1.10, 0.78],
      28,
      C_SHELL_SOFT,
      () => [[idxMap.Spine1, 1]]
    )
  );

  // === RIBCAGE / CHEST (clean smooth heroic V-taper mannequin torso, NO bulbous button domes!) ===
  parts.push(
    makeLatheShell(
      [0, 1.24, 0.006],
      [
        [0.0, 0.001],
        [0.015, 0.108],
        [0.045, 0.130],
        [0.11, 0.156],
        [0.17, 0.168],
        [0.215, 0.160],
        [0.252, 0.128],
        [0.275, 0.078],
        [0.285, 0.001],
      ],
      [1.14, 0.76],
      32,
      C_SHELL,
      () => [[idxMap.Spine2, 1]]
    )
  );
  // Thin dark collar ring + tiny sternum orientation marker (+Z)
  parts.push(
    makeLatheShell(
      [0, 1.505, 0],
      [
        [0.0, 0.056],
        [0.015, 0.062],
        [0.03, 0.052],
      ],
      [1.0, 0.96],
      24,
      C_JOINT,
      () => [[idxMap.Spine2, 1]]
    )
  );
  parts.push(makeSpherePart([0, 1.40, 0.130], [0.014, 0.014, 0.008], C_MARKER, idxMap.Spine2, 12));

  // === NECK & SCULPTED MANNEQUIN HEAD (UE5-style smooth contoured egg head) ===
  parts.push(
    makeSculptedLimb(
      [0, 1.515, 0],
      [0, 1.635, 0.005],
      [
        [0.0, 0.054],
        [0.25, 0.050],
        [0.65, 0.047],
        [1.0, 0.049],
      ],
      20,
      C_SHELL_SOFT,
      idxMap.Neck,
      idxMap.Head,
      0.30
    )
  );
  // Neck joint sphere tucked under jaw
  parts.push(makeSpherePart([0, 1.622, 0.006], [0.046, 0.038, 0.046], C_JOINT, idxMap.Head, 16));
  // Smooth sculpted head (tapered chin -> rounded cranium)
  parts.push(
    makeLatheShell(
      [0, 1.605, 0.012],
      [
        [0.0, 0.001],
        [0.018, 0.042],
        [0.048, 0.072],
        [0.095, 0.088],
        [0.145, 0.096],
        [0.195, 0.092],
        [0.232, 0.072],
        [0.252, 0.038],
        [0.260, 0.001],
      ],
      [0.92, 1.12],
      30,
      C_SHELL,
      () => [[idxMap.Head, 1]]
    )
  );
  // Subtle recessed mannequin facial band/brow line (gives crisp facing readability without robotic visor box!)
  parts.push(makeSpherePart([0, 1.725, 0.088], [0.052, 0.006, 0.018], C_JOINT, idxMap.Head, 14));
  parts.push(makeSpherePart([0, 1.725, 0.098], [0.009, 0.022, 0.009], C_MARKER, idxMap.Head, 12));

  // === ARMS, JOINTS, SCULPTED HANDS & ARTICULATED FINGERS ===
  for (const side of ['Left', 'Right']) {
    const s = side === 'Left' ? 1 : -1;
    const bSh = idxMap[`${side}Shoulder`];
    const bArm = idxMap[`${side}Arm`];
    const bFore = idxMap[`${side}ForeArm`];
    const bHand = idxMap[`${side}Hand`];

    // Sleek clavicle bridge
    parts.push(
      makeSculptedLimb(
        [s * 0.055, 1.48, 0.0],
        [s * 0.175, 1.485, 0.0],
        [
          [0.0, 0.052],
          [0.5, 0.048],
          [1.0, 0.044],
        ],
        18,
        C_SHELL_SOFT,
        bSh,
        bArm,
        0.28
      )
    );
    // Dark graphite shoulder socket ball (reads rotation cleanly!)
    parts.push(makeSpherePart([s * 0.19, 1.49, 0.0], [0.058, 0.058, 0.058], C_JOINT, bArm, 22));
    // Smooth sculpted deltoid cap
    parts.push(makeSpherePart([s * 0.215, 1.496, 0.0], [0.068, 0.056, 0.060], C_SHELL, bArm, 22));

    // Upper Arm (sculpted closed bicep/tricep taper, 100% Arm)
    parts.push(
      makeSculptedLimb(
        [s * 0.215, 1.49, 0],
        [s * 0.445, 1.49, 0],
        [
          [0.0, 0.001],
          [0.06, 0.044],
          [0.28, 0.052],
          [0.64, 0.046],
          [0.92, 0.038],
          [1.0, 0.001],
        ],
        24,
        C_SHELL,
        bArm,
        bArm,
        0
      )
    );
    // Dark graphite elbow hinge sphere
    parts.push(makeSpherePart([s * 0.46, 1.49, 0], [0.041, 0.041, 0.041], C_JOINT, bFore, 20));

    // Forearm (sculpted closed fuller near elbow, slender smooth wrist, 100% ForeArm)
    parts.push(
      makeSculptedLimb(
        [s * 0.475, 1.49, 0],
        [s * 0.695, 1.49, 0],
        [
          [0.0, 0.001],
          [0.06, 0.036],
          [0.26, 0.044],
          [0.60, 0.038],
          [0.92, 0.029],
          [1.0, 0.001],
        ],
        24,
        C_SHELL,
        bFore,
        bFore,
        0
      )
    );
    // Dark graphite wrist ball joint
    parts.push(makeSpherePart([s * 0.71, 1.49, 0], [0.028, 0.026, 0.032], C_JOINT, bHand, 18));

    // Rounded ergonomic palm pad (sculpted oval, NOT a box!)
    parts.push(makeSpherePart([s * 0.752, 1.488, 0.005], [0.046, 0.017, 0.040], C_SHELL, bHand, 20));
    parts.push(makeSpherePart([s * 0.735, 1.483, 0.028], [0.026, 0.016, 0.022], C_SHELL_SOFT, bHand, 14));

    // 5 Smooth Articulated 3-segment Fingers per hand
    for (const fname of FINGER_NAMES) {
      const fc = FINGER_CONFIG[fname];
      const f1 = idxMap[`${side}Hand${fname}1`];
      const f2 = idxMap[`${side}Hand${fname}2`];
      const f3 = idxMap[`${side}Hand${fname}3`];
      const dir = new THREE.Vector3(s * fc.dir[0], fc.dir[1], fc.dir[2]).normalize();

      const p1 = restWorldPos[`${side}Hand${fname}1`];
      const p2 = restWorldPos[`${side}Hand${fname}2`];
      const p3 = restWorldPos[`${side}Hand${fname}3`];
      const p4 = p3.clone().addScaledVector(dir, fc.lens[2]);

      parts.push(makeCapsuleSegment([p1.x, p1.y, p1.z], [p2.x, p2.y, p2.z], fc.r * 0.96, fc.r * 0.88, 12, C_SHELL, f1, f1, 0));
      parts.push(makeCapsuleSegment([p2.x, p2.y, p2.z], [p3.x, p3.y, p3.z], fc.r * 0.86, fc.r * 0.76, 12, C_SHELL, f2, f2, 0));
      parts.push(makeCapsuleSegment([p3.x, p3.y, p3.z], [p4.x, p4.y, p4.z], fc.r * 0.74, fc.r * 0.56, 12, C_SHELL, f3, f3, 0));
      parts.push(makeSpherePart([p1.x, p1.y, p1.z], [fc.r * 1.0, fc.r * 1.0, fc.r * 1.0], C_JOINT, f1, 10));
      parts.push(makeSpherePart([p2.x, p2.y, p2.z], [fc.r * 0.88, fc.r * 0.88, fc.r * 0.88], C_JOINT, f2, 10));
      parts.push(makeSpherePart([p3.x, p3.y, p3.z], [fc.r * 0.76, fc.r * 0.76, fc.r * 0.76], C_JOINT, f3, 10));
    }

    // === LEGS & SCULPTED MANNEQUIN FEET (exact flat sole at Y = 0.000!) ===
    const bUp = idxMap[`${side}UpLeg`];
    const bLeg = idxMap[`${side}Leg`];
    const bFoot = idxMap[`${side}Foot`];
    const bToe = idxMap[`${side}ToeBase`];

    // Dark graphite hip socket sphere
    parts.push(makeSpherePart([s * 0.10, 0.915, 0], [0.068, 0.068, 0.068], C_JOINT, bUp, 22));
    // Sculpted Thigh (closed rounded ends, subtle quad swell, 100% UpLeg)
    parts.push(
      makeSculptedLimb(
        [s * 0.10, 0.895, 0],
        [s * 0.10, 0.515, 0],
        [
          [0.0, 0.001],
          [0.05, 0.066],
          [0.24, 0.078],
          [0.56, 0.072],
          [0.88, 0.056],
          [0.96, 0.048],
          [1.0, 0.001],
        ],
        24,
        C_SHELL,
        bUp,
        bUp,
        0
      )
    );
    // Dark graphite knee joint sphere + subtle front patella oval shell
    parts.push(makeSpherePart([s * 0.10, 0.50, 0], [0.053, 0.053, 0.053], C_JOINT, bLeg, 22));
    parts.push(makeSpherePart([s * 0.10, 0.505, 0.044], [0.036, 0.042, 0.022], C_SHELL, bLeg, 16));

    // Sculpted Calf (closed rounded ends, gastrocnemius swell, 100% Leg)
    parts.push(
      makeSculptedLimb(
        [s * 0.10, 0.485, 0],
        [s * 0.10, 0.105, 0],
        [
          [0.0, 0.001],
          [0.05, 0.044],
          [0.22, 0.058],
          [0.45, 0.056],
          [0.76, 0.042],
          [0.94, 0.033],
          [1.0, 0.001],
        ],
        24,
        C_SHELL,
        bLeg,
        bLeg,
        0
      )
    );
    // Dark graphite ankle ball joint
    parts.push(makeSpherePart([s * 0.10, 0.09, 0], [0.039, 0.039, 0.039], C_JOINT, bFoot, 20));

    // Sleek sculpted mannequin foot (rounded heel + arched midfoot + tapered toe box, flat sole at Y = 0.000!)
    parts.push(makeRoundedFootPart([s * 0.10, 0.034, 0.015], [0.048, 0.052, 0.078], C_SHELL, bFoot, 0.0));
    parts.push(makeRoundedFootPart([s * 0.10, 0.025, 0.095], [0.046, 0.040, 0.068], C_SHELL_SOFT, bFoot, 0.0));
    parts.push(makeRoundedFootPart([s * 0.10, 0.019, 0.148], [0.044, 0.032, 0.052], C_SHELL, bToe, 0.0));
  }

  const mergedGeo = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.08,
  });

  const mesh = new THREE.SkinnedMesh(mergedGeo, material);
  mesh.name = 'MannequinMesh';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(root);

  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);

  const group = new THREE.Group();
  group.name = 'Mannequin';
  group.add(mesh);

  return { group, mesh, skeleton, root, bones, boneMap, idxMap, restWorldPos };
}

/**
 * Analytical 2-Bone Leg IK Solver (Y-up, knee bends forward along poleDir).
 * Returns world quaternions { upLegQ, legQ } for exact foot placement.
 */
export function solveLegIK(hipWorldPos, footTargetPos, upperLen = 0.42, lowerLen = 0.41, poleDir = new THREE.Vector3(0, 0.15, 1)) {
  const toFoot = new THREE.Vector3().subVectors(footTargetPos, hipWorldPos);
  const rawDist = toFoot.length();
  const minDist = Math.abs(upperLen - lowerLen) + 0.02;
  const maxDist = (upperLen + lowerLen) * 0.996;
  const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

  const dir = toFoot.clone().normalize();
  // Project pole orthogonal to hip->foot axis
  const poleOrtho = poleDir.clone().addScaledVector(dir, -poleDir.dot(dir));
  if (poleOrtho.lengthSq() < 1e-6) poleOrtho.set(0, 0, 1);
  poleOrtho.normalize();

  // Law of cosines for upper leg angle
  const cosA = THREE.MathUtils.clamp((upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const kneePos = hipWorldPos
    .clone()
    .addScaledVector(dir, upperLen * cosA)
    .addScaledVector(poleOrtho, upperLen * sinA);

  const upDir = new THREE.Vector3().subVectors(kneePos, hipWorldPos).normalize();
  const lowDir = new THREE.Vector3().subVectors(footTargetPos, kneePos).normalize();

  // Consistent side X axis for knee hinge
  const sideX = new THREE.Vector3().crossVectors(poleOrtho, dir).normalize();

  const quatFromDownAndSide = (downVec, sideVec) => {
    const yAxis = downVec.clone().negate().normalize(); // bone +Y points up
    const zAxis = new THREE.Vector3().crossVectors(sideVec, yAxis).normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    return new THREE.Quaternion().setFromRotationMatrix(m);
  };

  return {
    upLegWorldQ: quatFromDownAndSide(upDir, sideX),
    legWorldQ: quatFromDownAndSide(lowDir, sideX),
    kneePos,
  };
}
