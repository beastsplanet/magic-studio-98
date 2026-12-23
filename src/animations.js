import * as THREE from 'three';
import { casts } from './casting.js';

const FPS = 30;
const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

export const UPPER_BODY_BONES = new Set([
  'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  ...['Left', 'Right'].flatMap((s) =>
    FINGER_NAMES.flatMap((f) => [1, 2, 3].map((seg) => `${s}Hand${f}${seg}`))
  ),
]);

export const LOWER_BODY_BONES = new Set([
  'Root', 'Hips',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
]);

const EASINGS = {
  linear: t=>t, inQuad: t=>t*t,
};

function lerpValue(a, b, u) {
  if (typeof a === 'number') return a + (b - a) * u;
  return a.map((v, idx) => v + (b[idx] - v) * u);
}

function evalKeys(keys, tNorm) {
  if (tNorm <= keys[0].t) return keys[0].v;
  if (tNorm >= keys[keys.length - 1].t) return keys[keys.length - 1].v;
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i];
    const k1 = keys[i + 1];
    if (tNorm >= k0.t && tNorm <= k1.t) {
      const span = Math.max(1e-6, k1.t - k0.t);
      const rawU = (tNorm - k0.t) / span;
      const fn = EASINGS[k1.ease] || (t=>t*t*(3-2*t));
      return lerpValue(k0.v, k1.v, fn(rawU));
    }
  }
  return keys[keys.length - 1].v;
}

/**
 * Analytical 2-bone Leg IK returning WORLD DELTA quaternions relative to bind T-pose (bone pointing -Y).
 */
function solveLegDeltaIK(hipWorldPos, footTargetPos, upperLen, lowerLen, poleDir) {
  const toFoot = new THREE.Vector3().subVectors(footTargetPos, hipWorldPos);
  const minDist = Math.abs(upperLen - lowerLen) + 0.02;
  const maxDist = (upperLen + lowerLen) * 0.996;
  const dist = THREE.MathUtils.clamp(toFoot.length(), minDist, maxDist);

  const dir = toFoot.clone().normalize();
  const poleOrtho = poleDir.clone().addScaledVector(dir, -poleDir.dot(dir));
  if (poleOrtho.lengthSq() < 1e-6) poleOrtho.set(0, 0, 1);
  poleOrtho.normalize();

  const cosA = THREE.MathUtils.clamp((upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const kneePos = hipWorldPos
    .clone()
    .addScaledVector(dir, upperLen * cosA)
    .addScaledVector(poleOrtho, upperLen * sinA);

  const upDir = new THREE.Vector3().subVectors(kneePos, hipWorldPos).normalize();
  const lowDir = hipWorldPos.clone().addScaledVector(dir,dist).sub(kneePos).normalize();
  const sideX = new THREE.Vector3().crossVectors(poleOrtho, dir).normalize();

  const deltaFromDownAndSide = (downVec, sideVec) => {
    const yAxis = downVec.clone().negate().normalize();
    const zAxis = new THREE.Vector3().crossVectors(sideVec, yAxis).normalize();
    const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  };

  return {
    upLegDeltaQ: deltaFromDownAndSide(upDir, sideX),
    legDeltaQ: deltaFromDownAndSide(lowDir, sideX),
  };
}

/**
 * Extract twist rotation around a unit axis from a quaternion (swing * twist = q).
 */
function extractTwistAngle(qDelta, axisUnit) {
  const proj = axisUnit.clone().multiplyScalar(qDelta.x * axisUnit.x + qDelta.y * axisUnit.y + qDelta.z * axisUnit.z);
  const tq = new THREE.Quaternion(proj.x, proj.y, proj.z, qDelta.w);
  const len = Math.hypot(tq.x, tq.y, tq.z, tq.w);
  if (len < 1e-6) return 0;
  tq.x /= len; tq.y /= len; tq.z /= len; tq.w /= len;
  if (tq.w < 0) { tq.x = -tq.x; tq.y = -tq.y; tq.z = -tq.z; tq.w = -tq.w; }
  const sinHalf = tq.x * axisUnit.x + tq.y * axisUnit.y + tq.z * axisUnit.z;
  return 2 * Math.atan2(sinHalf, tq.w);
}

/**
 * Minimum-twist Analytical 2-bone Arm IK returning WORLD DELTA quaternions relative to bind T-pose (arm pointing s*+X).
 * Uses shortest-arc swing transport (setFromUnitVectors) so upper arm & forearm NEVER flip 180° around their bone axis!
 */
function solveArmDeltaIK(shoulderPos, handTargetPos, sideSign, upperLen, lowerLen, poleDir) {
  const toHand = new THREE.Vector3().subVectors(handTargetPos, shoulderPos);
  const minDist = Math.abs(upperLen - lowerLen) + 0.04;
  const maxDist = (upperLen + lowerLen) * 0.994;
  const raw = Math.max(toHand.length(),minDist);
  const soft = .067;
  const dist = raw < maxDist-soft ? raw : maxDist-soft*Math.exp(-(raw-maxDist+soft)/soft);

  const dir = toHand.clone().normalize();
  const poleOrtho = poleDir.clone().addScaledVector(dir, -poleDir.dot(dir));
  if (poleOrtho.lengthSq() < 1e-6) poleOrtho.set(0, -1, 0);
  poleOrtho.normalize();

  const cosA = THREE.MathUtils.clamp((upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  const elbowPos = shoulderPos
    .clone()
    .addScaledVector(dir, upperLen * cosA)
    .addScaledVector(poleOrtho, upperLen * sinA);

  const upDir = new THREE.Vector3().subVectors(elbowPos, shoulderPos).normalize();
  const lowDir = shoulderPos.clone().addScaledVector(dir,dist).sub(elbowPos).normalize();

  // Pure shortest-arc swing from T-pose (sideSign, 0, 0) -> upDir -> lowDir (guaranteed minimum axial twist!)
  const restArmDir = new THREE.Vector3(sideSign, 0, 0);
  const armDeltaQ = new THREE.Quaternion().setFromUnitVectors(restArmDir, upDir);
  const elbowBendQ = new THREE.Quaternion().setFromUnitVectors(upDir, lowDir);
  const foreArmDeltaQ = elbowBendQ.multiply(armDeltaQ.clone());

  return { armDeltaQ, foreArmDeltaQ, lowDir };
}

/**
 * Shoulder-driven FK pendulum arm solver for fluid, alive locomotion (Walk / Sprint / Off-arm).
 * Transforms upper arm, elbow hinge, and palm by the FULL chest orientation (pitch + yaw + roll)
 * so arms naturally belong to the leaning, twisting ribcage instead of hanging like wooden puppets!
 */
function solveArmPendulumFK(sideSign, fk, chestEuler = [0, 0, 0], off = {}) {
  const outAngle = THREE.MathUtils.clamp((fk.outAngle ?? 0.13) + (off.handSpreadX || 0) * 1.4, 0.04, 0.90);
  const swing = (fk.swing ?? 0) + (off.handReachZ || 0) * 2.2;
  const elbowFlex = THREE.MathUtils.clamp((fk.elbowFlex ?? 0.42) + (off.handHeightY || 0) * 2.0, 0.08, 2.25);
  const inwardCross = fk.inwardCross ?? 0.14;
  const wristLag = fk.wristLag ?? 0;

  // Build damped chest frame (follow pitch 65%, yaw 55%, roll 50% for organic shoulder lag!)
  const chestFrameQ = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(chestEuler[0] * 0.65, chestEuler[1] * 0.55, chestEuler[2] * 0.50, 'YXZ')
  );

  // Upper arm direction inside chest frame (hangs gently down, swings smoothly in sagittal arc)
  const upDir = new THREE.Vector3(
    sideSign * Math.sin(outAngle) - sideSign * Math.max(0, swing) * inwardCross,
    -Math.cos(outAngle) * Math.cos(swing),
    Math.sin(swing)
  )
    .normalize()
    .applyQuaternion(chestFrameQ)
    .normalize();

  // Anatomical elbow hinge rotates naturally inside chest frame
  const hingeAxis = new THREE.Vector3(1, 0, sideSign * (fk.hingeTilt ?? 0.18))
    .normalize()
    .applyQuaternion(chestFrameQ)
    .normalize();
  const lowDir = upDir.clone().applyAxisAngle(hingeAxis, -elbowFlex).normalize();

  // Shortest-arc transport -> GUARANTEED minimum twist (zero candy-wrapper!)
  const restArmDir = new THREE.Vector3(sideSign, 0, 0);
  const armDeltaQ = new THREE.Quaternion().setFromUnitVectors(restArmDir, upDir);
  const elbowBendQ = new THREE.Quaternion().setFromUnitVectors(upDir, lowDir);
  const foreArmDeltaQ = elbowBendQ.multiply(armDeltaQ.clone());

  // Hand follows forearm with natural palm orientation + secondary wrist lag!
  const handFingerDir = lowDir.clone().applyAxisAngle(hingeAxis, wristLag).normalize();
  const palmBase = fk.palmNormal
    ? new THREE.Vector3(fk.palmNormal[0], fk.palmNormal[1], fk.palmNormal[2])
    : new THREE.Vector3(-sideSign * 0.92, -0.18, 0.34);
  const palmNormal = palmBase
    .applyQuaternion(chestFrameQ)
    .normalize();
  const hDeltaQ = handDeltaQuat(handFingerDir, palmNormal, sideSign);

  return { armDeltaQ, foreArmDeltaQ, lowDir, hDeltaQ };
}

/**
 * World delta quaternion for Hand bone given finger extension direction and palm normal.
 */
function handDeltaQuat(fingerDirVec, palmNormalVec, sideSign) {
  const xAxis = fingerDirVec.clone().normalize().multiplyScalar(sideSign);
  const yAxisRaw = palmNormalVec.clone().normalize().negate();
  let zAxis = new THREE.Vector3().crossVectors(xAxis, yAxisRaw);
  if (zAxis.lengthSq() < 1e-6) zAxis.set(0, 0, 1);
  zAxis.normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
}

/**
 * Roll-agnostic anatomical finger curl & splay using each bone's restWorldQ.
 */
function setFingerCurlUniversal(character, side, curlFactor, splayFactor) {
  const { boneMap, restLocalQ, restWorldQ } = character;
  const s = side === 'Left' ? 1 : -1;
  const cascade = { Thumb: 0.58, Index: 0.85, Middle: 1.0, Ring: 1.12, Pinky: 1.24 };
  const splayDeg = { Thumb: 12, Index: 9, Middle: 1.5, Ring: -6, Pinky: -13 };

  const worldCurlAxis = new THREE.Vector3(0, 0, -s); // curls (s,0,0) toward -Y palm
  const worldSplayAxis = new THREE.Vector3(0, 1, 0);
  const worldThumbOppAxis = new THREE.Vector3(0, -s, 0);

  for (const fname of FINGER_NAMES) {
    const c = THREE.MathUtils.clamp(curlFactor * cascade[fname], 0.05, 1.15);
    const sp = THREE.MathUtils.degToRad(splayDeg[fname] * splayFactor);

    for (let seg = 1; seg <= 3; seg++) {
      const name = `${side}Hand${fname}${seg}`;
      const b = boneMap[name];
      if (!b || !restWorldQ[name]) continue;

      const invRestW = restWorldQ[name].clone().invert();
      const curlAxisLoc = worldCurlAxis.clone().applyQuaternion(invRestW).normalize();
      const qDelta = new THREE.Quaternion();

      if (fname === 'Thumb') {
        const oppAxisLoc = worldThumbOppAxis.clone().applyQuaternion(invRestW).normalize();
        const bendAng = THREE.MathUtils.degToRad((seg === 1 ? 16 : seg === 2 ? 24 : 18) * c);
        const oppAng = seg === 1 ? THREE.MathUtils.degToRad(22 + 18 * c) : 0;
        qDelta.setFromAxisAngle(oppAxisLoc, oppAng).multiply(new THREE.Quaternion().setFromAxisAngle(curlAxisLoc, bendAng));
      } else {
        const segScale = seg === 1 ? 0.78 : seg === 2 ? 1.0 : 0.72;
        const bendAng = THREE.MathUtils.degToRad(60 * c * segScale);
        qDelta.setFromAxisAngle(curlAxisLoc, bendAng);
        if (seg === 1 && Math.abs(sp) > 1e-4) {
          const splayAxisLoc = worldSplayAxis.clone().applyQuaternion(invRestW).normalize();
          qDelta.premultiply(new THREE.Quaternion().setFromAxisAngle(splayAxisLoc, -s * sp));
        }
      }

      b.quaternion.copy(restLocalQ[name]).multiply(qDelta).normalize();
    }
  }
}

const READY = {
  hipsOffset: [0.01, -0.075, 0],
  hipsRot: [0.08, -0.28, -0.03],
  spineRot: [0.09, 0.12, 0.02],
  spine1Rot: [0.06, 0.10, 0.02],
  spine2Rot: [0.03, 0.08, 0.01],
  neckRot: [-0.06, 0.0, 0],
  headRot: [-0.08, 0.06, -0.02],
  lHandPos: [0.28, 1.26, 0.36],
  lHandDir: [-0.28, 0.42, 0.86],
  lPalmNorm: [-0.68, -0.32, 0.66],
  lCurl: 0.42,
  lSplay: 0.48,
  rHandPos: [-0.28, 1.18, 0.24],
  rHandDir: [0.22, 0.28, 0.93],
  rPalmNorm: [0.72, -0.30, 0.62],
  rCurl: 0.52,
  rSplay: 0.32,
  lFootOff: [0.015, 0.0, 0.12],
  lFootPitch: 0,
  lFootYaw: 0.12,
  rFootOff: [-0.015, 0.0, -0.12],
  rFootPitch: 0,
  rFootYaw: -0.18,
};

/**
 * Build fluid, alive StaffWalk for Right or Left hand (expressive S-curve spine + FK pendulum off-arm).
 */
function buildStaffWalkSpec(staffHand = 'Right') {
  const isRight = staffHand === 'Right';
  const s = isRight ? -1 : 1; // X sign of staff hand
  const strideLen = 1.20;
  const halfStride = strideLen * 0.25;

  const evalWalkFrame = (tNorm, rootMotion) => {
    const ph = tNorm * Math.PI * 2;
    const pL = tNorm;
    const pR = (tNorm + 0.5) % 1.0;

    const liftArc = (phase01) => {
      if (phase01 < 0.5) return 0;
      const u = (phase01 - 0.5) / 0.5;
      return Math.pow(Math.sin(u * Math.PI), 1.25) * 0.095;
    };
    const footPitch = (phase01) => {
      if (phase01 < 0.12) return -0.28 * (1 - 0.5 * (1 - Math.cos((phase01 / 0.12) * Math.PI)));
      if (phase01 < 0.34) return 0.0;
      if (phase01 < 0.54) return 0.44 * (0.5 - 0.5 * Math.cos(((phase01 - 0.34) / 0.20) * Math.PI));
      if (phase01 < 0.72) return THREE.MathUtils.lerp(0.44, -0.12, 0.5 - 0.5 * Math.cos(((phase01 - 0.54) / 0.18) * Math.PI));
      return THREE.MathUtils.lerp(-0.12, -0.28, 0.5 - 0.5 * Math.cos(((phase01 - 0.72) / 0.28) * Math.PI));
    };

    const hipsZ = rootMotion ? strideLen * tNorm : 0;
    // TRUE human walk biomechanics: LOWEST at Down/Absorption (t≈0.12), HIGHEST at Passing/Up (t≈0.32)!
    const hipsYBob = -0.026 - Math.cos(ph * 2 - 0.78) * 0.026;
    const hipsX = Math.sin(ph - 0.22) * 0.042;
    const hipsYaw = Math.sin(ph) * 0.17;
    const hipsRoll = Math.cos(ph - 0.18) * 0.082;
    const hipsPitch = 0.06 + Math.cos(ph * 2) * 0.024;

    // Expressive cascading S-curve spine
    const spYaw = -0.08 * Math.sin(ph - 0.30);
    const sp1Yaw = -0.11 * Math.sin(ph - 0.55);
    const sp2Yaw = -0.14 * Math.sin(ph - 0.80);
    const spRoll = -0.042 * Math.cos(ph - 0.30);
    const sp1Roll = -0.038 * Math.cos(ph - 0.55);
    const sp2Roll = -0.028 * Math.cos(ph - 0.80);

    // Staff arm (IK so staff stays proudly upright-forward with natural subtle bounce)
    const staffSwing = Math.sin(ph + (isRight ? Math.PI * 0.5 : -Math.PI * 0.5) - 0.35);
    const staffHandPos = [
      s * (0.29 + Math.max(0, staffSwing) * 0.02),
      1.04 + Math.max(0, staffSwing) * 0.045 + Math.cos(ph * 2 - 0.7) * 0.022,
      hipsZ + 0.23 + staffSwing * 0.08,
    ];
    const staffHandDir = [s * 0.05, 0.12 + Math.cos(ph) * 0.05, 0.98];
    const staffPalmNorm = [-s * 0.96, 0.05, 0.22];

    // Off-arm uses silky shoulder-driven FK pendulum!
    const offPhase = ph + (isRight ? -Math.PI * 0.5 : Math.PI * 0.5);
    const offSwing = Math.sin(offPhase - 0.35);
    const offFK = {
      outAngle: 0.12 + 0.03 * Math.abs(offSwing),
      swing: offSwing * 0.50,
      elbowFlex: 0.36 + Math.max(0, offSwing) * 0.38 - Math.max(0, -offSwing) * 0.14,
      wristLag: -Math.cos(offPhase - 0.65) * 0.22,
      inwardCross: 0.14,
    };

    const offCurl = 0.40 + 0.10 * Math.sin(offPhase - 0.8);
    const offSplay = 0.28 + 0.08 * Math.cos(offPhase - 0.8);

    const lFootZ = hipsZ + smoothFootRelZ(pL, halfStride, 0.5);
    const rFootZ = hipsZ + smoothFootRelZ(pR, halfStride, 0.5);

    const lClavYaw = isRight ? -offSwing * 0.14 : staffSwing * 0.10;
    const rClavYaw = isRight ? staffSwing * 0.10 : -offSwing * 0.14;

    return {
      hipsOffset: [hipsX, hipsYBob, hipsZ],
      hipsRot: [hipsPitch, hipsYaw, hipsRoll],
      spineRot: [0.08 + Math.cos(ph * 2 - 0.3) * 0.02, spYaw, spRoll],
      spine1Rot: [0.10 + Math.cos(ph * 2 - 0.6) * 0.022, sp1Yaw, sp1Roll],
      spine2Rot: [0.11 + Math.cos(ph * 2 - 0.85) * 0.022, sp2Yaw, sp2Roll],
      neckRot: [0.04 + Math.cos(ph * 2 - 1.1) * 0.02, hipsYaw * 0.28, -hipsRoll * 0.30],
      headRot: [0.00 + Math.cos(ph * 2 - 1.3) * 0.022, hipsYaw * 0.20, -hipsRoll * 0.20],
      lClavicle: [0, lClavYaw, -sp2Roll * 0.5],
      rClavicle: [0, -rClavYaw, sp2Roll * 0.5],
      lArmFK: isRight ? offFK : null,
      rArmFK: isRight ? null : offFK,
      lHandPos: isRight ? [0.25, 0.96, hipsZ + 0.06] : staffHandPos,
      lHandDir: staffHandDir,
      lPalmNorm: staffPalmNorm,
      lCurl: isRight ? offCurl : 0.92,
      lSplay: isRight ? offSplay : 0.05,
      rHandPos: isRight ? staffHandPos : [-0.25, 0.96, hipsZ + 0.06],
      rHandDir: staffHandDir,
      rPalmNorm: staffPalmNorm,
      rCurl: isRight ? 0.92 : offCurl,
      rSplay: isRight ? 0.05 : offSplay,
      lFootOff: [-0.025 + Math.min(0,Math.sin(pL * Math.PI * 2))**2 * 0.010, liftArc(pL), lFootZ],
      lFootPitch: footPitch(pL),
      lFootYaw: 0.05 + Math.sin(ph) * 0.02,
      rFootOff: [0.025 - Math.min(0,Math.sin(pR * Math.PI * 2))**2 * 0.010, liftArc(pR), rFootZ],
      rFootPitch: footPitch(pR),
      rFootYaw: -0.05 + Math.sin(ph) * 0.02,
    };
  };

  return {
    id: `Magic_04_StaffWalk_${staffHand}`,
    label: `04 · Staff Walk (${staffHand})`,
    subtitle: 'Stylized heroic walk with staff',
    duration: 1.0,
    vfxColor: '#4be8b0',
    vfxPeakWindow: [0.0, 1.0],
    vfxHands: [staffHand],
    isWalk: true,
    hasStaff: true,
    staffHand,
    evalWalkFrame,
  };
}

/**
 * Exact C1 cubic Hermite stride curve:
 * - Stance [0..stanceDuty]: constant world-locked anchor (relVel = -2*halfStride/stanceDuty => worldVel = 0.00 m/s!)
 * - Swing  [stanceDuty..1]: matches BOTH position AND exact tangent velocity at liftoff (u=0) and touchdown (u=1)
 *   so world foot velocity starts smoothly at 0.00 m/s, arcs forward, and settles gently to 0.00 m/s!
 */
function smoothFootRelZ(phase01, halfStride, stanceDuty = 0.5) {
  if (phase01 < stanceDuty) {
    return THREE.MathUtils.lerp(halfStride, -halfStride, phase01 / stanceDuty);
  }
  const swingDuty = 1 - stanceDuty;
  const u = (phase01 - stanceDuty) / swingDuty;
  const u2 = u * u;
  const u3 = u2 * u;
  const p0 = -halfStride;
  const p1 = halfStride;
  // Clamp extreme swing tangents (e.g. Sprint duty < 0.4) to avoid overshoot past IK reach.
  const mRaw = (-2 * halfStride / stanceDuty) * swingDuty;
  const m = Math.max(mRaw, -1.95 * halfStride);
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m;
}

/**
 * 05 · Stylized Walk — Fluid, expressive Disney/Fortnite walk (FK pendulum arms, S-curve spine, clavicle sway).
 */
function buildStylizedWalkSpec() {
  const strideLen = 1.28;
  const halfStride = strideLen * 0.25;

  const evalWalkFrame = (tNorm, rootMotion) => {
    const ph = tNorm * Math.PI * 2;
    const pL = tNorm;
    const pR = (tNorm + 0.5) % 1.0;

    const liftArc = (phase01) => {
      if (phase01 < 0.5) return 0;
      const u = (phase01 - 0.5) / 0.5;
      return Math.pow(Math.sin(u * Math.PI), 1.25) * 0.102;
    };

    const footPitch = (phase01) => {
      if (phase01 < 0.12) return -0.30 * (1 - 0.5 * (1 - Math.cos((phase01 / 0.12) * Math.PI)));
      if (phase01 < 0.34) return 0.0;
      if (phase01 < 0.54) return 0.48 * (0.5 - 0.5 * Math.cos(((phase01 - 0.34) / 0.20) * Math.PI));
      if (phase01 < 0.72) return THREE.MathUtils.lerp(0.48, -0.12, 0.5 - 0.5 * Math.cos(((phase01 - 0.54) / 0.18) * Math.PI));
      return THREE.MathUtils.lerp(-0.12, -0.30, 0.5 - 0.5 * Math.cos(((phase01 - 0.72) / 0.28) * Math.PI));
    };

    const hipsZ = rootMotion ? strideLen * tNorm : 0;
    // TRUE human walk biomechanics: LOWEST at Down/Absorption (t≈0.12), HIGHEST at Passing/Up (t≈0.32)!
    const hipsYBob = -0.028 - Math.cos(ph * 2 - 0.78) * 0.032;
    const hipsX = Math.sin(ph - 0.22) * 0.044;
    const hipsYaw = Math.sin(ph) * 0.19;
    const hipsRoll = Math.cos(ph - 0.18) * 0.090;
    const hipsPitch = 0.060 + Math.cos(ph * 2) * 0.026;

    // Expressive cascading S-curve spine (visible twist & counter-tilt!)
    const spYaw = -0.095 * Math.sin(ph - 0.28);
    const sp1Yaw = -0.135 * Math.sin(ph - 0.54);
    const sp2Yaw = -0.170 * Math.sin(ph - 0.78);
    const spRoll = -0.052 * Math.cos(ph - 0.28);
    const sp1Roll = -0.048 * Math.cos(ph - 0.54);
    const sp2Roll = -0.036 * Math.cos(ph - 0.78);

    // Relaxed natural FK pendulum arms (NOT flared out like carrying watermelons!)
    const makeWalkFK = (phaseOffset) => {
      const aPh = ph + phaseOffset;
      const sw = Math.sin(aPh - 0.36);
      return {
        outAngle: 0.11 + 0.03 * Math.abs(sw),
        swing: sw * 0.54,
        elbowFlex: 0.32 + Math.max(0, sw) * 0.42 - Math.max(0, -sw) * 0.16,
        wristLag: -Math.cos(aPh - 0.72) * 0.26,
        inwardCross: 0.16,
        hingeTilt: 0.18,
      };
    };

    const lArmFK = makeWalkFK(-Math.PI * 0.5);
    const rArmFK = makeWalkFK(Math.PI * 0.5);

    const lFootZ = hipsZ + smoothFootRelZ(pL, halfStride, 0.5);
    const rFootZ = hipsZ + smoothFootRelZ(pR, halfStride, 0.5);

    return {
      hipsOffset: [hipsX, hipsYBob, hipsZ],
      hipsRot: [hipsPitch, hipsYaw, hipsRoll],
      spineRot: [0.088 + Math.cos(ph * 2 - 0.3) * 0.022, spYaw, spRoll],
      spine1Rot: [0.108 + Math.cos(ph * 2 - 0.6) * 0.025, sp1Yaw, sp1Roll],
      spine2Rot: [0.122 + Math.cos(ph * 2 - 0.85) * 0.025, sp2Yaw, sp2Roll],
      neckRot: [0.045 + Math.cos(ph * 2 - 1.1) * 0.022, hipsYaw * 0.26, -hipsRoll * 0.32],
      headRot: [0.005 + Math.cos(ph * 2 - 1.3) * 0.024, hipsYaw * 0.18, -hipsRoll * 0.22],
      // Active clavicles swing forward/back with arms!
      lClavicle: [0, lArmFK.swing * 0.28, -sp2Roll * 0.55],
      rClavicle: [0, -rArmFK.swing * 0.28, sp2Roll * 0.55],
      lArmFK,
      rArmFK,
      lHandPos: [0.24, 0.96, hipsZ + 0.05],
      rHandPos: [-0.24, 0.96, hipsZ + 0.05],
      lCurl: 0.38 + 0.12 * Math.sin(ph - Math.PI * 0.5 - 0.8),
      lSplay: 0.30 + 0.10 * Math.cos(ph - Math.PI * 0.5 - 0.8),
      rCurl: 0.38 + 0.12 * Math.sin(ph + Math.PI * 0.5 - 0.8),
      rSplay: 0.30 + 0.10 * Math.cos(ph + Math.PI * 0.5 - 0.8),
      lFootOff: [-0.030 + Math.min(0,Math.sin(pL * Math.PI * 2))**2 * 0.012, liftArc(pL), lFootZ],
      lFootPitch: footPitch(pL),
      lFootYaw: 0.06 + Math.sin(ph) * 0.03,
      rFootOff: [0.030 - Math.min(0,Math.sin(pR * Math.PI * 2))**2 * 0.012, liftArc(pR), rFootZ],
      rFootPitch: footPitch(pR),
      rFootYaw: -0.06 + Math.sin(ph) * 0.03,
    };
  };

  return {
    id: 'Magic_05_StylizedWalk',
    label: '05 · Stylized Walk',
    subtitle: 'Fluid stylized walk (unarmed)',
    duration: 1.0,
    vfxColor: '#5eead4',
    vfxPeakWindow: [0.0, 0.0],
    vfxHands: ['Right'],
    isWalk: true,
    hasStaff: false,
    evalWalkFrame,
  };
}

/**
 * 06 · Stylized Sprint — Explosive Fortnite/Overwatch sprint (vigorous FK arm pump, surging spine, high heel-kick, flight!).
 */
function buildStylizedSprintSpec() {
  const strideLen = 2.18;
  const stanceDuty = 0.38;
  const halfStride = strideLen * stanceDuty / 2;

  const evalWalkFrame = (tNorm, rootMotion) => {
    const ph = tNorm * Math.PI * 2;
    const pL = tNorm;
    const pR = (tNorm + 0.5) % 1.0;

    // Explosive glute heel-kick & high front knee drive!
    const liftArc = (phase01) => {
      if (phase01 < stanceDuty) return 0;
      const u = (phase01 - stanceDuty) / (1 - stanceDuty);
      return Math.sin(u * Math.PI)**2 * 0.266;
    };

    const footPitch = (phase01) => {
      if (phase01 < 0.08) return THREE.MathUtils.lerp(-0.22, 0.04, 0.5 - 0.5 * Math.cos((phase01 / 0.08) * Math.PI));
      if (phase01 < 0.22) return THREE.MathUtils.lerp(0.04, 0.0, 0.5 - 0.5 * Math.cos(((phase01 - 0.08) / 0.14) * Math.PI));
      if (phase01 < stanceDuty + 0.06) {
        const u = (phase01 - 0.22) / (stanceDuty + 0.06 - 0.22);
        return 0.58 * (0.5 - 0.5 * Math.cos(u * Math.PI));
      }
      if (phase01 < 0.72) {
        const u = (phase01 - (stanceDuty + 0.06)) / (0.72 - (stanceDuty + 0.06));
        return THREE.MathUtils.lerp(0.58, 0.16, 0.5 - 0.5 * Math.cos(u * Math.PI));
      }
      const u = (phase01 - 0.72) / 0.28;
      return THREE.MathUtils.lerp(0.16, -0.22, 0.5 - 0.5 * Math.cos(u * Math.PI));
    };

    const hipsZ = rootMotion ? strideLen * tNorm : 0;
    // TRUE sprint bounce: LOWEST on mid-stance contact (t≈0.14), HIGHEST at aerial flight apex (t≈0.42)!
    const surge = -Math.cos(ph * 2 - 1.05);
    const hipsYBob = -0.082 + surge * 0.030;
    const hipsX = Math.sin(ph - 0.2) * 0.036;
    const hipsYaw = Math.sin(ph) * 0.26;
    const hipsRoll = Math.cos(ph - 0.15) * 0.075;
    const hipsPitch = 0.29 + surge * 0.055;

    // Surging chest counter-twist & dynamic forward arch
    const spYaw = -0.12 * Math.sin(ph - 0.22);
    const sp1Yaw = -0.16 * Math.sin(ph - 0.45);
    const sp2Yaw = -0.20 * Math.sin(ph - 0.68);

    // Vigorous shoulder-driven FK sprint pump (drives from behind ribs up to chin height!)
    const makeSprintFK = (phaseOffset) => {
      const aPh = ph + phaseOffset;
      const sw = Math.sin(aPh - 0.26);
      const fwd = Math.max(0, sw);
      return {
        outAngle: 0.24 + 0.06 * Math.abs(sw),
        swing: 0.16 + sw * 0.88, // -0.72 behind ribs -> +1.04 up front!
        elbowFlex: 1.25 + fwd * 0.68, // tight athletic ~72° -> 110° pump!
        wristLag: -Math.cos(aPh - 0.55) * 0.18,
        inwardCross: 0.24,
        hingeTilt: 0.32,
      };
    };

    const lArmFK = makeSprintFK(-Math.PI * 0.5);
    const rArmFK = makeSprintFK(Math.PI * 0.5);

    const lFootZ = hipsZ + smoothFootRelZ(pL, halfStride, stanceDuty);
    const rFootZ = hipsZ + smoothFootRelZ(pR, halfStride, stanceDuty);

    return {
      hipsOffset: [hipsX, hipsYBob, hipsZ],
      hipsRot: [hipsPitch, hipsYaw, hipsRoll],
      spineRot: [0.35 + surge * 0.05, spYaw, -hipsRoll * 0.40],
      spine1Rot: [0.42 + surge * 0.055, sp1Yaw, -hipsRoll * 0.30],
      spine2Rot: [0.47 + surge * 0.06, sp2Yaw, -hipsRoll * 0.20],
      neckRot: [0.16 + surge * 0.02, hipsYaw * 0.30, 0],
      headRot: [0.02, hipsYaw * 0.22, 0],
      // Active clavicle pump drives shoulders forward/back vigorously!
      lClavicle: [0, lArmFK.swing * 0.26, 0.04],
      rClavicle: [0, -rArmFK.swing * 0.26, -0.04],
      lArmFK,
      rArmFK,
      lHandPos: [0.22, 1.08, hipsZ + 0.20],
      rHandPos: [-0.22, 1.08, hipsZ + 0.20],
      lCurl: 0.78 + 0.08 * Math.max(0, lArmFK.swing),
      lSplay: 0.06,
      rCurl: 0.78 + 0.08 * Math.max(0, rArmFK.swing),
      rSplay: 0.06,
      // Tight athletic inline sprinter track (feet close together near centerline!)
      lFootOff: [-0.042, liftArc(pL), lFootZ],
      lFootPitch: footPitch(pL),
      lFootYaw: 0.02,
      rFootOff: [0.042, liftArc(pR), rFootZ],
      rFootPitch: footPitch(pR),
      rFootYaw: -0.02,
    };
  };

  return {
    id: 'Magic_06_StylizedSprint',
    label: '06 · Stylized Sprint',
    subtitle: 'Dynamic sprint with flight phase (unarmed)',
    duration: 0.6,
    vfxColor: '#facc15',
    vfxPeakWindow: [0.0, 0.0],
    vfxHands: ['Right'],
    isWalk: true,
    isSprint: true,
    hasStaff: false,
    evalWalkFrame,
  };
}



function buildDeathSpec() {
  const startY = -0.06;
  return {
    id: 'Magic_08_Death',
    label: '08 · Stylized Death',
    subtitle: 'Sharp impact → gravity fall → limp on floor',
    duration: 1.3, // crisp snappy 39 frames @ 30 FPS
    vfxColor: '#ef4444',
    vfxPeakWindow: [0.05, 0.20],
    vfxHands: ['Left', 'Right'],
    isDeath: true,
    hasStaff: false,
    hasBook: false,
    tracks: {
      // Standing -> snappy hit recoil (0.14) -> SINGLE continuous gravity fall to floor (0.50) -> micro bounce (0.62) -> limp settle (0.76) -> hold
      hipsOffset: [
        { t: 0.00, v: [0.0, startY, 0.0] },
        { t: 0.14, v: [-0.02, -0.09, -0.08], ease: 'smooth' },
        { t: 0.50, v: [0.01, -0.84, -0.22], ease: 'inQuad' },
        { t: 0.62, v: [0.01, -0.795, -0.23], ease: 'smooth' },
        { t: 0.76, v: [0.01, -0.845, -0.23], ease: 'smooth' },
        { t: 1.00, v: [0.01, -0.845, -0.23], ease: 'linear' },
      ],
      hipsRot: [
        { t: 0.00, v: [0.06, -0.08, 0.0] },
        { t: 0.14, v: [-0.28, 0.08, -0.05], ease: 'smooth' },
        { t: 0.50, v: [-1.46, 0.08, -0.05], ease: 'inQuad' },
        { t: 0.62, v: [-1.39, 0.08, -0.04], ease: 'smooth' },
        { t: 0.76, v: [-1.51, 0.08, -0.04], ease: 'smooth' },
        { t: 1.00, v: [-1.51, 0.08, -0.04], ease: 'linear' },
      ],
      spineRot: [
        { t: 0.00, v: [0.06, 0.03, 0.0] },
        { t: 0.15, v: [-0.36, 0.06, -0.03], ease: 'smooth' },
        { t: 0.51, v: [-1.49, 0.06, -0.03], ease: 'inQuad' },
        { t: 0.63, v: [-1.42, 0.06, -0.02], ease: 'smooth' },
        { t: 0.77, v: [-1.53, 0.06, -0.02], ease: 'smooth' },
        { t: 1.00, v: [-1.53, 0.06, -0.02], ease: 'linear' },
      ],
      spine1Rot: [
        { t: 0.00, v: [0.04, 0.03, 0.0] },
        { t: 0.16, v: [-0.42, 0.05, -0.02], ease: 'smooth' },
        { t: 0.52, v: [-1.51, 0.05, -0.02], ease: 'inQuad' },
        { t: 0.64, v: [-1.44, 0.05, -0.01], ease: 'smooth' },
        { t: 0.78, v: [-1.54, 0.05, -0.01], ease: 'smooth' },
        { t: 1.00, v: [-1.54, 0.05, -0.01], ease: 'linear' },
      ],
      spine2Rot: [
        { t: 0.00, v: [0.03, 0.03, 0.0] },
        { t: 0.17, v: [-0.48, 0.03, -0.01], ease: 'smooth' },
        { t: 0.53, v: [-1.53, 0.03, -0.01], ease: 'inQuad' },
        { t: 0.65, v: [-1.46, 0.03, -0.01], ease: 'smooth' },
        { t: 0.79, v: [-1.55, 0.03, -0.01], ease: 'smooth' },
        { t: 1.00, v: [-1.55, 0.03, -0.01], ease: 'linear' },
      ],
      neckRot: [
        { t: 0.00, v: [0.0, 0.0, 0.0] },
        { t: 0.17, v: [-0.56, 0.10, -0.04], ease: 'smooth' },
        { t: 0.54, v: [-1.46, 0.22, -0.08], ease: 'inQuad' },
        { t: 0.66, v: [-1.40, 0.30, -0.10], ease: 'smooth' },
        { t: 0.80, v: [-1.52, 0.36, -0.12], ease: 'smooth' },
        { t: 1.00, v: [-1.52, 0.36, -0.12], ease: 'linear' },
      ],
      headRot: [
        { t: 0.00, v: [-0.04, 0.0, 0.0] },
        { t: 0.18, v: [-0.64, 0.14, -0.06], ease: 'smooth' },
        { t: 0.55, v: [-1.42, 0.32, -0.10], ease: 'inQuad' },
        { t: 0.67, v: [-1.36, 0.44, -0.14], ease: 'smooth' },
        { t: 0.82, v: [-1.48, 0.50, -0.16], ease: 'smooth' },
        { t: 1.00, v: [-1.48, 0.50, -0.16], ease: 'linear' },
      ],
      // Left arm: jolts open on hit -> falls limply behind torso with slight lag -> slams flat palm-up
      lHandPos: [
        { t: 0.00, v: READY.lHandPos },
        { t: 0.14, v: [0.40, 1.36, 0.14], ease: 'smooth' },
        { t: 0.54, v: [0.58, 0.085, -0.52], ease: 'inQuad' },
        { t: 0.66, v: [0.60, 0.135, -0.54], ease: 'smooth' },
        { t: 0.78, v: [0.61, 0.08, -0.54], ease: 'smooth' },
        { t: 1.00, v: [0.61, 0.08, -0.54], ease: 'linear' },
      ],
      lHandDir: [
        { t: 0.00, v: READY.lHandDir },
        { t: 0.14, v: [0.55, 0.42, 0.72], ease: 'smooth' },
        { t: 0.54, v: [0.89, 0.0, -0.45], ease: 'inQuad' },
        { t: 0.78, v: [0.91, 0.0, -0.41], ease: 'smooth' },
        { t: 1.00, v: [0.91, 0.0, -0.41], ease: 'linear' },
      ],
      lPalmNorm: [
        { t: 0.00, v: READY.lPalmNorm },
        { t: 0.14, v: [-0.15, 0.45, 0.88], ease: 'smooth' },
        { t: 0.54, v: [0.0, 0.96, 0.25], ease: 'inQuad' },
        { t: 1.00, v: [0.0, 0.96, 0.25], ease: 'linear' },
      ],
      lCurl: [
        { t: 0.00, v: 0.38 }, { t: 0.14, v: 0.10, ease: 'smooth' },
        { t: 0.56, v: 0.26 }, { t: 0.78, v: 0.20 }, { t: 1.00, v: 0.20 },
      ],
      lSplay: [
        { t: 0.00, v: 0.32 }, { t: 0.14, v: 0.88 },
        { t: 0.58, v: 0.32 }, { t: 1.00, v: 0.30 },
      ],
      // Right arm: staggered slightly lower & more relaxed beside hip (natural asymmetric ragdoll, zero Z-claw!)
      rHandPos: [
        { t: 0.00, v: READY.rHandPos },
        { t: 0.14, v: [-0.30, 1.30, 0.18], ease: 'smooth' },
        { t: 0.56, v: [-0.55, 0.085, -0.34], ease: 'inQuad' },
        { t: 0.68, v: [-0.57, 0.135, -0.36], ease: 'smooth' },
        { t: 0.80, v: [-0.58, 0.08, -0.36], ease: 'smooth' },
        { t: 1.00, v: [-0.58, 0.08, -0.36], ease: 'linear' },
      ],
      rHandDir: [
        { t: 0.00, v: READY.rHandDir },
        { t: 0.14, v: [-0.30, 0.38, 0.87], ease: 'smooth' },
        { t: 0.56, v: [-0.90, 0.0, 0.43], ease: 'inQuad' },
        { t: 0.80, v: [-0.92, 0.0, 0.39], ease: 'smooth' },
        { t: 1.00, v: [-0.92, 0.0, 0.39], ease: 'linear' },
      ],
      rPalmNorm: [
        { t: 0.00, v: READY.rPalmNorm },
        { t: 0.14, v: [0.30, 0.25, -0.92], ease: 'smooth' },
        { t: 0.56, v: [0.0, 0.96, 0.25], ease: 'inQuad' },
        { t: 1.00, v: [0.0, 0.96, 0.25], ease: 'linear' },
      ],
      rCurl: [
        { t: 0.00, v: 0.42 }, { t: 0.14, v: 0.58 },
        { t: 0.58, v: 0.28 }, { t: 0.80, v: 0.22 }, { t: 1.00, v: 0.22 },
      ],
      rSplay: [
        { t: 0.00, v: 0.28 }, { t: 0.14, v: 0.22 },
        { t: 0.60, v: 0.30 }, { t: 1.00, v: 0.30 },
      ],
      // Legs sprawl long & relaxed along floor — negative foot pitch lifts toes comfortably UP & AWAY (+36..47°)!
      lFootOff: [
        { t: 0.00, v: READY.lFootOff },
        { t: 0.14, v: [0.02, 0.0, 0.16], ease: 'smooth' },
        { t: 0.50, v: [0.08, 0.0, 0.60], ease: 'inQuad' },
        { t: 0.62, v: [0.09, 0.02, 0.61], ease: 'smooth' },
        { t: 0.76, v: [0.09, 0.0, 0.62], ease: 'smooth' },
        { t: 1.00, v: [0.09, 0.0, 0.62], ease: 'linear' },
      ],
      lFootPitch: [
        { t: 0.00, v: 0.0 },
        { t: 0.14, v: -0.04, ease: 'smooth' },
        { t: 0.50, v: -1.16, ease: 'inQuad' },
        { t: 0.62, v: -1.06, ease: 'smooth' },
        { t: 0.76, v: -1.24, ease: 'smooth' },
        { t: 1.00, v: -1.24, ease: 'linear' },
      ],
      lFootYaw: [
        { t: 0.00, v: 0.12 },
        { t: 0.50, v: 0.32, ease: 'inQuad' },
        { t: 0.76, v: 0.38, ease: 'smooth' },
        { t: 1.00, v: 0.38, ease: 'linear' },
      ],
      rFootOff: [
        { t: 0.00, v: READY.rFootOff },
        { t: 0.14, v: [-0.03, 0.0, -0.04], ease: 'smooth' },
        { t: 0.50, v: [-0.12, 0.0, 0.54], ease: 'inQuad' },
        { t: 0.62, v: [-0.13, 0.02, 0.55], ease: 'smooth' },
        { t: 0.76, v: [-0.14, 0.0, 0.56], ease: 'smooth' },
        { t: 1.00, v: [-0.14, 0.0, 0.56], ease: 'linear' },
      ],
      rFootPitch: [
        { t: 0.00, v: 0.0 },
        { t: 0.14, v: -0.04, ease: 'smooth' },
        { t: 0.50, v: -1.22, ease: 'inQuad' },
        { t: 0.62, v: -1.12, ease: 'smooth' },
        { t: 0.76, v: -1.32, ease: 'smooth' },
        { t: 1.00, v: -1.32, ease: 'linear' },
      ],
      rFootYaw: [
        { t: 0.00, v: -0.18 },
        { t: 0.50, v: -0.38, ease: 'inQuad' },
        { t: 0.76, v: -0.46, ease: 'smooth' },
        { t: 1.00, v: -0.46, ease: 'linear' },
      ],
      rmHipsZ: [
        { t: 0.00, v: 0.0 },
        { t: 0.14, v: -0.10, ease: 'smooth' },
        { t: 0.50, v: -0.26, ease: 'inQuad' },
        { t: 0.76, v: -0.28, ease: 'smooth' },
        { t: 1.00, v: -0.28, ease: 'linear' },
      ],
      rmLFootZ: [
        { t: 0.00, v: 0.12 },
        { t: 0.50, v: 0.60, ease: 'inQuad' },
        { t: 0.76, v: 0.62, ease: 'smooth' },
        { t: 1.00, v: 0.62, ease: 'linear' },
      ],
      rmRFootZ: [
        { t: 0.00, v: -0.12 },
        { t: 0.50, v: 0.48, ease: 'inQuad' },
        { t: 0.76, v: 0.50, ease: 'smooth' },
        { t: 1.00, v: 0.50, ease: 'linear' },
      ],
    },
  };
}

// Shape-preserving Hermite curve helper for procedural clips (zero overshoot on holds).
function hermiteCurve(keys, t) {
  const end = keys.length - 1;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[end][0]) return keys[end].slice(1);
  const i = keys.findIndex((k) => k[0] >= t) - 1;
  const a = keys[i], b = keys[i + 1], span = b[0] - a[0], u = (t - a[0]) / span;
  return a.slice(1).map((v, c) => {
    const col = c + 1;
    const slope = (j) => (keys[j + 1][col] - keys[j][col]) / (keys[j + 1][0] - keys[j][0]);
    const tangent = (j) => {
      if (!j || j === end) return 0;
      const p = slope(j - 1), q = slope(j);
      return p * q > 0 ? (2 * p * q) / (p + q) : 0;
    };
    return v + (b[col] - v) * u * u * (3 - 2 * u) + span * u * (1 - u) * ((1 - u) * tangent(i) - u * tangent(i + 1));
  });
}

/**
 * 10 · Stylized Jump — Anticipation crouch, explosive leap, asymmetric mid-air tuck, and landing absorption.
 * 36 intervals (37 frames @ 30 FPS), exact cyclic start/end seam.
 */
function buildStylizedJumpSpec() {
  const frames = 36;
  // [frame, hipY, hipZ, hipPitch, hipYaw, hipRoll, chestPitch, chestYaw, chestRoll]
  const bodyKeys = [
    [0,   -0.075,  0.00,  0.08, -0.06,  0.00,  0.05,  0.06,  0.00],
    [5,   -0.200, -0.03,  0.23, -0.05,  0.01,  0.24,  0.05,  0.00],
    [8.5, -0.265, -0.04,  0.31, -0.04,  0.01,  0.36,  0.04,  0.00],
    [11,  -0.025,  0.01,  0.04, -0.04,  0.00,  0.02,  0.04,  0.00],
    [14,   0.220,  0.04, -0.07, -0.09, -0.02, -0.08,  0.09, -0.02],
    [18,   0.420,  0.05,  0.05, -0.13, -0.04,  0.04,  0.14, -0.03],
    [22,   0.205,  0.04,  0.10, -0.08, -0.02,  0.09,  0.08, -0.01],
    [25,  -0.045,  0.02,  0.13, -0.05,  0.00,  0.11,  0.05,  0.00],
    [28.5,-0.230,  0.00,  0.27, -0.04,  0.01,  0.27,  0.04,  0.00],
    [32,  -0.125,  0.00,  0.14, -0.05,  0.00,  0.11,  0.05,  0.00],
    [36,  -0.075,  0.00,  0.08, -0.06,  0.00,  0.05,  0.06,  0.00],
  ];
  // [frame, outAngle, swing, elbowFlex, wristLag]
  const lArmKeys = [
    [0,   0.20,  0.04, 0.34,  0.06],
    [8,   0.28, -0.64, 0.36,  0.24],
    [11.5,0.40,  0.28, 0.38, -0.32],
    [14.5,0.42,  0.96, 0.48,  0.02],
    [18.5,0.54,  0.68, 0.52,  0.16],
    [24.5,0.42,  0.26, 0.48, -0.14],
    [28.5,0.36,  0.34, 0.56, -0.08],
    [36,  0.20,  0.04, 0.34,  0.06],
  ];
  const rArmKeys = [
    [0,   0.20, -0.04, 0.36,  0.06],
    [8,   0.28, -0.60, 0.38,  0.24],
    [11.5,0.40,  0.22, 0.40, -0.30],
    [14.5,0.42,  0.84, 0.50,  0.02],
    [18.5,0.52,  0.52, 0.60,  0.16],
    [24.5,0.42,  0.22, 0.50, -0.14],
    [28.5,0.36,  0.30, 0.58, -0.08],
    [36,  0.20, -0.04, 0.36,  0.06],
  ];
  // [frame, lFootPitch, rFootPitch] — clear tiptoe peel at launch, graceful point in air, toe-first catch!
  const footPitchKeys = [
    [0,   0.00, 0.00],
    [8.5, 0.00, 0.00],
    [10,  0.34, 0.30],
    [11.5,0.72, 0.68],
    [14,  0.56, 0.62],
    [18,  0.38, 0.52],
    [23,  0.44, 0.48],
    [25,  0.42, 0.38],
    [27.5,0.00, 0.00],
    [36,  0.00, 0.00],
  ];
  // [frame, curl, splay] — soft, relaxed jump fingers (no stiff claw or rigid paddle!)
  const handKeys = [
    [0,  0.34, 0.12],
    [8,  0.44, 0.08],
    [12, 0.22, 0.16],
    [18, 0.18, 0.18],
    [27, 0.36, 0.14],
    [36, 0.34, 0.12],
  ];

  const evalJumpFrame = (tNorm, rootMotion) => {
    const f = tNorm * frames;
    const [hipY, hipZ, hipPitch, hipYaw, hipRoll, chPitch, chYaw, chRoll] = hermiteCurve(bodyKeys, f);
    const [lOut, lSwing, lFlex, lLag] = hermiteCurve(lArmKeys, f);
    const [rOut, rSwing, rFlex, rLag] = hermiteCurve(rArmKeys, f);
    const [airToeL, airToeR] = hermiteCurve(footPitchKeys, f);
    const [fingerCurl, fingerSplay] = hermiteCurve(handKeys, f);

    const ju = f > 11.5 && f < 24.5 ? (f - 11.5) / 13 : 0;
    const jump = ju ? Math.pow(Math.sin(Math.PI * ju), 1.45) : 0;
    const travel = rootMotion ? 1.15 * THREE.MathUtils.smoothstep(f, 11.5, 24.5) : 0;

    // Blend palms from relaxed down-inward on ground to open balancing downward in air/landing
    const airBlend = THREE.MathUtils.clamp(jump * 1.15, 0, 1);
    const lPalm = [THREE.MathUtils.lerp(-0.72, -0.58, airBlend), THREE.MathUtils.lerp(-0.58, -0.74, airBlend), 0.34];
    const rPalm = [THREE.MathUtils.lerp(0.72, 0.58, airBlend), THREE.MathUtils.lerp(-0.58, -0.74, airBlend), 0.34];

    return {
      hipsOffset: [0, hipY, hipZ + travel],
      hipsRot: [hipPitch, hipYaw, hipRoll],
      spineRot: [hipPitch * 0.65 + chPitch * 0.35, hipYaw * 0.45 + chYaw * 0.55, hipRoll * 0.5],
      spine1Rot: [hipPitch * 0.30 + chPitch * 0.70, chYaw * 0.80, chRoll * 0.6],
      spine2Rot: [chPitch, chYaw, chRoll],
      neckRot: [-chPitch * 0.35, -chYaw * 0.30, -chRoll * 0.4],
      headRot: [-chPitch * 0.32 - 0.04, -chYaw * 0.25, -chRoll * 0.3],
      lClavicle: [0, lSwing * 0.14, Math.max(0, lSwing) * 0.10],
      rClavicle: [0, -rSwing * 0.14, -Math.max(0, rSwing) * 0.10],
      lArmFK: { outAngle: lOut, swing: lSwing, elbowFlex: lFlex, wristLag: lLag, inwardCross: 0.06, hingeTilt: 0.22, palmNormal: lPalm },
      rArmFK: { outAngle: rOut, swing: rSwing, elbowFlex: rFlex, wristLag: rLag, inwardCross: 0.06, hingeTilt: 0.22, palmNormal: rPalm },
      lHandPos: [0.26, 1.15, hipZ + travel + 0.20],
      rHandPos: [-0.26, 1.15, hipZ + travel + 0.20],
      lCurl: fingerCurl,
      lSplay: fingerSplay,
      rCurl: fingerCurl + 0.02,
      rSplay: fingerSplay,
      lFootOff: [0.025, jump * 0.46, 0.06 + travel + jump * 0.16],
      lFootPitch: airToeL,
      lFootYaw: 0.08,
      rFootOff: [-0.025, jump * 0.34, -0.06 + travel - jump * 0.14],
      rFootPitch: airToeR,
      rFootYaw: -0.08,
    };
  };

  return {
    id: 'Magic_10_StylizedJump',
    label: '10 · Stylized Jump',
    subtitle: 'Anticipation crouch, explosive leap, mid-air tuck, and landing',
    duration: frames / FPS,
    vfxColor: '#38bdf8',
    vfxPeakWindow: [0.0, 0.0],
    vfxHands: ['Left', 'Right'],
    isJump: true,
    hasStaff: false,
    hasBook: false,
    evalJumpFrame,
  };
}

export function getAllSpecs(staffHand = 'Right', bookHand = 'Left') {
  const [bolt,fire,nova,tome,aegis]=casts(bookHand);
  return [
    bolt,fire,nova,
    buildStaffWalkSpec(staffHand),
    buildStylizedWalkSpec(),
    buildStylizedSprintSpec(),
    tome,
    buildDeathSpec(),
    aegis,
    buildStylizedJumpSpec(),
  ];
}

/**
 * Filter a clip strictly to upper body or lower body for game-engine layering.
 */
export function filterClipByBones(clip, allowedBoneSet, suffix) {
  const filteredTracks = clip.tracks.filter((tr) => {
    const boneName = tr.name.split('.')[0];
    return allowedBoneSet.has(boneName);
  });
  return new THREE.AnimationClip(`${clip.name}_${suffix}`, clip.duration, filteredTracks);
}

export const DEFAULT_OFFSETS = {
  footSpreadX: 0,
  footHeightY: 0,
  footOffsetZ: 0,
  handSpreadX: 0,
  handHeightY: 0,
  handReachZ: 0,
};

/**
 * Bake any spell or walk spec cleanly onto ANY character descriptor (Ch36 Mixamo OR Mannequin).
 */
function bakeClip(character, spec, rootMotion, offsets = DEFAULT_OFFSETS) {
  const off = { ...DEFAULT_OFFSETS, ...(offsets || {}) };
  const { bones, boneMap, restLocalQ, restWorldQ, restWorldPos, hipsRestPos, armLengths, legLengths } = character;
  const numFrames = Math.round(spec.duration * FPS) + 1;
  const times = new Float32Array(numFrames);

  // Animate all known humanoid/finger bones except static end-tips
  const trackedBones = bones.filter((b) => restWorldQ[b.name] && b.name !== 'Root');
  const quatSamples = {};
  for (const b of trackedBones) quatSamples[b.name] = new Float32Array(numFrames * 4);
  const hipsPosSamples = new Float32Array(numFrames * 3);

  const rootNode = boneMap.Root || boneMap.Hips.parent;
  const tmpQuat = new THREE.Quaternion();
  const parentWorldQ = new THREE.Quaternion();

  const resetToRest = () => {
    for (const b of bones) {
      if (restLocalQ[b.name]) b.quaternion.copy(restLocalQ[b.name]);
    }
    boneMap.Hips.position.copy(hipsRestPos);
  };

  // Convert the measured bind directions to the solver's canonical axes once per clip.
  // Multiply on the right so a non-vertical shin or an A-pose does not move the endpoint.
  const bind = {};
  for (const [prefix,sign] of [['Left',1],['Right',-1]]) {
    for(const [bone,end,axis] of [
      ['UpLeg','Leg',[0,-1,0]], ['Leg','Foot',[0,-1,0]],
      ['Arm','ForeArm',[sign,0,0]], ['ForeArm','Hand',[sign,0,0]]
    ]){
      const name=prefix+bone;
      const dir=restWorldPos[prefix+end].clone().sub(restWorldPos[name]).normalize();
      bind[name]=new THREE.Quaternion().setFromUnitVectors(dir,new THREE.Vector3(...axis)).multiply(restWorldQ[name]);
    }
  }
  const baseLFootX = 0.090;
  const baseRFootX = -0.090;
  const ankleY = legLengths.ankleHeight;
  const toeRestY = restWorldPos.LeftToeBase && restWorldPos.RightToeBase
    ? (restWorldPos.LeftToeBase.y + restWorldPos.RightToeBase.y) * 0.5
    : 0.008;
  const toeFromAnkleZ = restWorldPos.LeftToeBase
    ? Math.max(0.08, restWorldPos.LeftToeBase.z - restWorldPos.LeftFoot.z)
    : 0.12;
  const hipsParent = boneMap.Hips.parent;
  const hipsParentWorldQ = new THREE.Quaternion();
  if (hipsParent) {
    hipsParent.updateMatrixWorld(true);
    hipsParent.getWorldQuaternion(hipsParentWorldQ);
  }
  const hipsParentInvQ = hipsParentWorldQ.clone().invert();
  const worldHipsDelta = new THREE.Vector3();


  for (let f = 0; f < numFrames; f++) {
    const tNorm = numFrames > 1 ? f / (numFrames - 1) : 0;
    times[f] = f / FPS;
    resetToRest();

    let state;
    if (spec.evalCast) {
      state = spec.evalCast(tNorm, rootMotion);
    } else if (spec.evalJumpFrame) {
      state = spec.evalJumpFrame(tNorm, rootMotion);
    } else if (spec.isWalk) {
      state = spec.evalWalkFrame(tNorm, rootMotion);
    } else {
      const tr = spec.tracks;
      const hipsOff = evalKeys(tr.hipsOffset, tNorm);
      const rmZ = rootMotion ? evalKeys(tr.rmHipsZ, tNorm) : 0;
      const lOff = evalKeys(tr.lFootOff, tNorm);
      const rOff = evalKeys(tr.rFootOff, tNorm);
      state = {
        hipsOffset: [hipsOff[0], hipsOff[1], rootMotion ? rmZ : hipsOff[2]],
        hipsRot: evalKeys(tr.hipsRot, tNorm),
        spineRot: evalKeys(tr.spineRot, tNorm),
        spine1Rot: evalKeys(tr.spine1Rot, tNorm),
        spine2Rot: evalKeys(tr.spine2Rot, tNorm),
        neckRot: evalKeys(tr.neckRot, tNorm),
        headRot: evalKeys(tr.headRot, tNorm),
        lHandPos: evalKeys(tr.lHandPos, tNorm).map((v, i) => (i === 2 && rootMotion ? v + rmZ * 0.75 : v)),
        lHandDir: evalKeys(tr.lHandDir, tNorm),
        lPalmNorm: evalKeys(tr.lPalmNorm, tNorm),
        lCurl: evalKeys(tr.lCurl, tNorm),
        lSplay: evalKeys(tr.lSplay, tNorm),
        rHandPos: evalKeys(tr.rHandPos, tNorm).map((v, i) => (i === 2 && rootMotion ? v + rmZ * 0.75 : v)),
        rHandDir: evalKeys(tr.rHandDir, tNorm),
        rPalmNorm: evalKeys(tr.rPalmNorm, tNorm),
        rCurl: evalKeys(tr.rCurl, tNorm),
        rSplay: evalKeys(tr.rSplay, tNorm),
        lFootOff: [lOff[0], lOff[1], rootMotion ? evalKeys(tr.rmLFootZ, tNorm) : lOff[2]],
        lFootPitch: evalKeys(tr.lFootPitch, tNorm),
        lFootYaw: evalKeys(tr.lFootYaw, tNorm),
        rFootOff: [rOff[0], rOff[1], rootMotion ? evalKeys(tr.rmRFootZ, tNorm) : rOff[2]],
        rFootPitch: evalKeys(tr.rFootPitch, tNorm),
        rFootYaw: evalKeys(tr.rFootYaw, tNorm),
      };
    }

    // Position Hips relative to bind pose (convert world-space hipsOffset into Hips.parent local space)
    worldHipsDelta.set(state.hipsOffset[0], state.hipsOffset[1], state.hipsOffset[2]).applyQuaternion(hipsParentInvQ);
    boneMap.Hips.position.copy(hipsRestPos).add(worldHipsDelta);

    // Helper: set bone quaternion from world-space delta Euler relative to bind T-pose
    const applyWorldDeltaEuler = (bName, eulerArr) => {
      const b = boneMap[bName];
      if (!b || !b.parent) return;
      b.parent.updateMatrixWorld(true);
      b.parent.getWorldQuaternion(parentWorldQ);
      const qDelta = new THREE.Quaternion().setFromEuler(new THREE.Euler(eulerArr[0], eulerArr[1], eulerArr[2], 'YXZ'));
      const qTargetWorld = qDelta.multiply(restWorldQ[bName]);
      b.quaternion.copy(parentWorldQ.clone().invert().multiply(qTargetWorld)).normalize();
    };

    applyWorldDeltaEuler('Hips', state.hipsRot);
    applyWorldDeltaEuler('Spine', state.spineRot);
    applyWorldDeltaEuler('Spine1', state.spine1Rot);
    applyWorldDeltaEuler('Spine2', state.spine2Rot);
    applyWorldDeltaEuler('Neck', state.neckRot);
    applyWorldDeltaEuler('Head', state.headRot);

    // Active clavicles: protraction/retraction (yaw) + elevation (lift) — breaks the stiff plank chest!
    const lLift = THREE.MathUtils.clamp((state.lHandPos[1] - 1.28) * 0.48, -0.06, 0.18);
    const rLift = THREE.MathUtils.clamp((state.rHandPos[1] - 1.28) * 0.48, -0.06, 0.18);
    const lReach = THREE.MathUtils.clamp((state.lHandPos[2] - state.hipsOffset[2] - 0.12) * 0.42, -0.22, 0.24);
    const rReach = THREE.MathUtils.clamp((state.rHandPos[2] - state.hipsOffset[2] - 0.12) * 0.42, -0.22, 0.24);
    const [pitch,yaw,roll]=state.spine2Rot;
    const lClav = state.lClavicle || [pitch, yaw*.74-lReach, roll+lLift];
    const rClav = state.rClavicle || [pitch, yaw*.74+rReach, roll-rLift];
    applyWorldDeltaEuler('LeftShoulder', lClav);
    applyWorldDeltaEuler('RightShoulder', rClav);

    character.group.updateMatrixWorld(true);

    // Keep planted ankles reachable by lowering the pelvis before solving either leg.
    if(!spec.isDeath) {
      let drop=0;
      for(const [side,p,sg] of [['Left','l',1],['Right','r',-1]]){
        const hip=new THREE.Vector3().setFromMatrixPosition(boneMap[side+'UpLeg'].matrixWorld);
        const foot=state[p+'FootOff'], a=state[p+'FootPitch'];
        const dist=(legLengths[side.toLowerCase()+'Upper']+legLengths[side.toLowerCase()+'Lower'])*.994;
        const dx=sg*(.09+off.footSpreadX)+foot[0]-hip.x, dz=foot[2]+off.footOffsetZ-hip.z;
        const h=ankleY+off.footHeightY+foot[1]+(a>0?Math.sin(a)*toeFromAnkleZ:Math.sin(-a)*.056);
        const extra=hip.y-h-Math.sqrt(Math.max(0,dist*dist-dx*dx-dz*dz));
        drop=.5*(drop+extra+Math.hypot(extra-drop,.012));
      }
      boneMap.Hips.position.add(new THREE.Vector3(0,-drop,0).applyQuaternion(hipsParentInvQ));
      character.group.updateMatrixWorld(true);
    }

    // Solve Arms: Shoulder-driven FK Pendulum for fluid locomotion OR Minimum-Twist 2-Bone IK for spells/staff
    const chestEuler = state.spine2Rot || [0, 0, 0];
    for (const side of ['Left', 'Right']) {
      const s = side === 'Left' ? 1 : -1;
      const shBone = boneMap[`${side}Shoulder`];
      const armBone = boneMap[`${side}Arm`];
      const foreBone = boneMap[`${side}ForeArm`];
      const handBone = boneMap[`${side}Hand`];

      shBone.getWorldQuaternion(parentWorldQ);
      const armFK = side === 'Left' ? state.lArmFK : state.rArmFK;

      let armDeltaQ, foreArmDeltaQ, lowDir, hDeltaQ;
      if (armFK) {
        ({ armDeltaQ, foreArmDeltaQ, lowDir, hDeltaQ } = solveArmPendulumFK(s, armFK, chestEuler, off));
      } else {
        const targetArr = side === 'Left' ? state.lHandPos : state.rHandPos;
        const targetPos = new THREE.Vector3(
          targetArr[0] + s * off.handSpreadX,
          targetArr[1] + off.handHeightY,
          targetArr[2] + off.handReachZ
        );
        const shWorldPos = new THREE.Vector3().setFromMatrixPosition(armBone.matrixWorld);
        const uLen = side === 'Left' ? armLengths.leftUpper : armLengths.rightUpper;
        const lLen = side === 'Left' ? armLengths.leftLower : armLengths.rightLower;
        const deathFallBlend = spec.isDeath ? THREE.MathUtils.smoothstep(tNorm,.17,.50) : 0;
        const pole = spec.isDeath
          ? new THREE.Vector3(
            THREE.MathUtils.lerp(s * 0.55, s * 0.16, deathFallBlend),
            THREE.MathUtils.lerp(-0.78, -0.07, deathFallBlend),
            THREE.MathUtils.lerp(-0.32, -0.98, deathFallBlend)
          )
          : new THREE.Vector3(s * 0.55, -0.78, -0.32);
        ({ armDeltaQ, foreArmDeltaQ, lowDir } = solveArmDeltaIK(shWorldPos, targetPos, s, uLen, lLen, pole));
        const fDirArr = side === 'Left' ? state.lHandDir : state.rHandDir;
        const pNormArr = side === 'Left' ? state.lPalmNorm : state.rPalmNorm;
        hDeltaQ = handDeltaQuat(new THREE.Vector3(...fDirArr), new THREE.Vector3(...pNormArr), s);
      }

      const armWorldQ = armDeltaQ.clone().multiply(bind[armBone.name]);

      // Decompose swing and roll before limiting. Full-quaternion clamping flips
      // at 180 degrees. A swing-only limit preserves the intended finger line.
      const holding = (spec.hasBook && side===spec.bookHand) || (spec.hasStaff && side===spec.staffHand);
      const rel=hDeltaQ.clone().multiply(foreArmDeltaQ.clone().invert()).normalize();
      const finger=new THREE.Vector3(s,0,0).applyQuaternion(hDeltaQ);
      const swing=new THREE.Quaternion().setFromUnitVectors(lowDir,finger);
      const angle=swing.angleTo(new THREE.Quaternion());
      const swingLimit=side==='Right' ? state.rSwingLimit??.92 : .92;
      if(!holding && angle>swingLimit) swing.slerp(new THREE.Quaternion(),1-swingLimit/angle);
      const twist=extractTwistAngle(rel,lowDir);
      const total=spec.isDeath?s*(.45-1.6*THREE.MathUtils.smoothstep(tNorm,.05,.57)):
        holding?twist:Math.sin(twist*.5)*1.78;
      const foreDelta=new THREE.Quaternion().setFromAxisAngle(lowDir,total*(holding ? .72 : .69)).multiply(foreArmDeltaQ);
      const foreWorldQ=foreDelta.multiply(bind[foreBone.name]);
      const handWorldQ=swing.multiply(new THREE.Quaternion().setFromAxisAngle(lowDir,total))
        .multiply(foreArmDeltaQ).multiply(restWorldQ[handBone.name]);

      armBone.quaternion.copy(parentWorldQ.clone().invert().multiply(armWorldQ)).normalize();
      foreBone.quaternion.copy(armWorldQ.clone().invert().multiply(foreWorldQ)).normalize();
      handBone.quaternion.copy(foreWorldQ.clone().invert().multiply(handWorldQ)).normalize();

      const curlVal = side === 'Left' ? state.lCurl : state.rCurl;
      const splayVal = side === 'Left' ? state.lSplay : state.rSplay;
      setFingerCurlUniversal(character, side, curlVal, splayVal);
    }

    // Solve 2-bone Leg IK + Foot Pitch + ToeBase Counter-Bend
    boneMap.Hips.getWorldQuaternion(parentWorldQ);
    for (const side of ['Left', 'Right']) {
      const s = side === 'Left' ? 1 : -1;
      const upBone = boneMap[`${side}UpLeg`];
      const legBone = boneMap[`${side}Leg`];
      const footBone = boneMap[`${side}Foot`];
      const toeBone = boneMap[`${side}ToeBase`];

      const fOff = side === 'Left' ? state.lFootOff : state.rFootOff;
      const fPitch = side === 'Left' ? state.lFootPitch : state.rFootPitch;
      const fYaw = side === 'Left' ? state.lFootYaw : state.rFootYaw;

      const baseX = side === 'Left' ? baseLFootX : baseRFootX;

      // Lift ankle cleanly during standing push-off (+pitch); disable in Death so heels rest squarely on floor
      const toeCompensationY = spec.isDeath
        ? .038*Math.sin(-fPitch)
        : (fPitch > 0 ? Math.sin(fPitch) * toeFromAnkleZ : Math.sin(-fPitch) * 0.056);
      const footWorldPos = new THREE.Vector3(
        baseX + s * off.footSpreadX + fOff[0],
        ankleY + off.footHeightY + fOff[1] + toeCompensationY,
        fOff[2] + off.footOffsetZ
      );
      const hipWorldPos = new THREE.Vector3().setFromMatrixPosition(upBone.matrixWorld);

      const uLen = side === 'Left' ? legLengths.leftUpper : legLengths.rightUpper;
      const lLen = side === 'Left' ? legLengths.leftLower : legLengths.rightLower;
      const deathKneeBlend = spec.isDeath ? THREE.MathUtils.smoothstep(tNorm,.12,.48) : 0;
      const kneePole = spec.isDeath
        ? new THREE.Vector3(
          THREE.MathUtils.lerp(s * 0.08, s * 0.42, deathKneeBlend),
          THREE.MathUtils.lerp(0.08, 0.94, deathKneeBlend),
          THREE.MathUtils.lerp(0.98, 0.20, deathKneeBlend)
        )
        : new THREE.Vector3(Math.sin(fYaw) * 0.22 + s * 0.015, 0.06, Math.cos(fYaw));

      const { upLegDeltaQ, legDeltaQ } = solveLegDeltaIK(hipWorldPos, footWorldPos, uLen, lLen, kneePole);
      const upWorldQ = upLegDeltaQ.clone().multiply(bind[upBone.name]);
      const legWorldQ = legDeltaQ.clone().multiply(bind[legBone.name]);

      upBone.quaternion.copy(parentWorldQ.clone().invert().multiply(upWorldQ)).normalize();
      legBone.quaternion.copy(upWorldQ.clone().invert().multiply(legWorldQ)).normalize();

      const footDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(fPitch, fYaw, 0, 'YXZ'));
      const footWorldQ = footDeltaQ.clone().multiply(restWorldQ[footBone.name]);
      footBone.quaternion.copy(legWorldQ.clone().invert().multiply(footWorldQ)).normalize();

      // When heel lifts (+fPitch) standing, bend ToeBase backward (-fPitch) so toes remain flat on ground.
      // In supine Death, relax toes straight with the foot (0 counter-bend) so they never bend weirdly!
      if (toeBone && restWorldQ[toeBone.name]) {
        let toeCounterPitch;
        if (spec.isDeath) {
          toeCounterPitch = 0;
        } else if (spec.isJump && fPitch > 0) {
          const toeGround = 1 - THREE.MathUtils.smoothstep(fOff[1], 0.0, 0.16);
          toeCounterPitch = THREE.MathUtils.lerp(fPitch * 0.14, -fPitch * 0.96, toeGround);
        } else {
          toeCounterPitch = fPitch > 0 ? -fPitch * 0.96 : -fPitch * 0.25;
        }
        const toeDeltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(toeCounterPitch, 0, 0, 'YXZ'));
        const toeWorldQ = footDeltaQ.clone().multiply(toeDeltaQ).multiply(restWorldQ[toeBone.name]);
        toeBone.quaternion.copy(footWorldQ.clone().invert().multiply(toeWorldQ)).normalize();
      }
    }

    // === EXACT POST-IK FLOOR GROUNDING LOCK ===
    if (spec.isDeath) {
      // Full-body floor clamp so head, shoulders, hips, hands, and feet NEVER sink below Y=0 during collapse!
      character.group.updateMatrixWorld(true);
      const clearances = [
        boneMap.Hips.matrixWorld.elements[13] - 0.10,
        boneMap.Spine2 ? boneMap.Spine2.matrixWorld.elements[13] - 0.11 : 99,
        boneMap.Head ? boneMap.Head.matrixWorld.elements[13] - 0.10 : 99,
        boneMap.LeftHand ? boneMap.LeftHand.matrixWorld.elements[13] - 0.04 : 99,
        boneMap.RightHand ? boneMap.RightHand.matrixWorld.elements[13] - 0.04 : 99,
        boneMap.LeftForeArm ? boneMap.LeftForeArm.matrixWorld.elements[13] - 0.055 : 99,
        boneMap.RightForeArm ? boneMap.RightForeArm.matrixWorld.elements[13] - 0.055 : 99,
        boneMap.LeftFoot.matrixWorld.elements[13] - 0.08,
        boneMap.RightFoot.matrixWorld.elements[13] - 0.08,
        boneMap.LeftLeg ? boneMap.LeftLeg.matrixWorld.elements[13] - 0.065 : 99,
        boneMap.RightLeg ? boneMap.RightLeg.matrixWorld.elements[13] - 0.065 : 99,
      ];
      const minBodyY = Math.min(...clearances);
      if (minBodyY < 0) {
        const shiftLocal = new THREE.Vector3(0, -minBodyY, 0).applyQuaternion(hipsParentInvQ);
        boneMap.Hips.position.add(shiftLocal);
        character.group.updateMatrixWorld(true);
      }
    } else {
      // On every grounded standing frame, shift Hips vertically so feet touch Y=0.000m (NEVER floating or sinking!).
      const intendedLift = Math.min(state.lFootOff[1], state.rFootOff[1]);
      if (intendedLift < 0.015) {
        character.group.updateMatrixWorld(true);
        const lFy = boneMap.LeftFoot.matrixWorld.elements[13] - ankleY;
        const rFy = boneMap.RightFoot.matrixWorld.elements[13] - ankleY;
        const lTy = boneMap.LeftToeBase ? boneMap.LeftToeBase.matrixWorld.elements[13] - toeRestY : lFy;
        const rTy = boneMap.RightToeBase ? boneMap.RightToeBase.matrixWorld.elements[13] - toeRestY : rFy;
        const minContactY = Math.min(lFy, rFy, lTy, rTy);
        // Only correct IK / over-extension drift on grounded frames relative to user footHeightY offset
        const groundDrift = minContactY - off.footHeightY;
        if (Math.abs(groundDrift) < 0.22 && !spec.isWalk) {
          const shiftLocal = new THREE.Vector3(0, -groundDrift, 0).applyQuaternion(hipsParentInvQ);
          boneMap.Hips.position.add(shiftLocal);
          character.group.updateMatrixWorld(true);
        }
      }
    }

    hipsPosSamples[f * 3] = boneMap.Hips.position.x;
    hipsPosSamples[f * 3 + 1] = boneMap.Hips.position.y;
    hipsPosSamples[f * 3 + 2] = boneMap.Hips.position.z;

    for (const b of trackedBones) {
      tmpQuat.copy(b.quaternion).normalize();
      const arr = quatSamples[b.name];
      if (f > 0) {
        const dot =
          arr[(f - 1) * 4] * tmpQuat.x +
          arr[(f - 1) * 4 + 1] * tmpQuat.y +
          arr[(f - 1) * 4 + 2] * tmpQuat.z +
          arr[(f - 1) * 4 + 3] * tmpQuat.w;
        if (dot < 0) tmpQuat.set(-tmpQuat.x, -tmpQuat.y, -tmpQuat.z, -tmpQuat.w);
      }
      arr[f * 4] = tmpQuat.x;
      arr[f * 4 + 1] = tmpQuat.y;
      arr[f * 4 + 2] = tmpQuat.z;
      arr[f * 4 + 3] = tmpQuat.w;
    }
  }

  resetToRest();
  character.group.updateMatrixWorld(true);

  // Symmetric tangent filtering in quaternion space keeps the strike on its authored frame.
  for(const [name,data] of Object.entries(quatSamples)){
    if(!/Arm|Hand|Shoulder/.test(name) && !spec.isDeath)continue;
    const src=data.slice();
    const q=new THREE.Quaternion(), next=new THREE.Quaternion();
    const width = spec.isDeath ? 1.16 : spec.isWalk ? .75 : /Hand[A-Z]/.test(name) ? .58 :
      spec.id.includes('Bolt') && name.startsWith('Left') ? 1.35 : 1.04;
    for(let i=0;i<numFrames;i++){
      q.fromArray(src,i*4);
      const sum=[0,0,0,0];
      for(let j=-3;j<=3;j++){
        const idx=spec.isWalk?(i+j+numFrames-1)%(numFrames-1):Math.max(0,Math.min(numFrames-1,i+j));
        next.fromArray(src,idx*4);
        const w=Math.exp(-.5*(j/width)**2)*(next.dot(q)<0?-1:1);
        for(let k=0;k<4;k++)sum[k]+=src[4*idx+k]*w;
      }
      if(!spec.isWalk && (i===0||i===numFrames-1))continue;
      q.fromArray(sum).normalize().toArray(data,i*4);
    }
  }
  // The card poses are cyclic except for the fall. Match the exact neutral
  // key so there is no subframe pop even in players with no loop crossfade.
  for(const data of Object.values(quatSamples)){
    if(!spec.isDeath)data.set(data.subarray(0,4),data.length-4);
    for(let i=4;i<data.length;i+=4){
      if(data[i]*data[i-4]+data[i+1]*data[i-3]+data[i+2]*data[i-2]+data[i+3]*data[i-1]<0){
        for(let k=0;k<4;k++)data[i+k]*=-1;
      }
    }
  }
  if(spec.isDeath || spec.isWalk || spec.evalCast || spec.isJump){
    // After filtering, ground the entire skinned surface (heels, elbows, back).
    // Only the vertical row of each bone's skin matrix is needed.
    const {mesh}=character;
    const {position,skinWeight,skinIndex}=mesh.geometry.attributes;
    const indices=skinIndex.array, weights=skinWeight.array, xyz=position.array;
    const work=new THREE.Matrix4(), world=new THREE.Matrix4();
    const rows=new Float64Array(bones.length*4);
    for(let i=0;i<numFrames;i++){
      for(const b of trackedBones)b.quaternion.fromArray(quatSamples[b.name],4*i);
      boneMap.Hips.position.fromArray(hipsPosSamples,3*i);
      character.group.updateMatrixWorld(true);
      world.multiplyMatrices(mesh.matrixWorld,mesh.bindMatrixInverse);
      mesh.skeleton.bones.forEach((b,k)=>{
        const m=work.multiplyMatrices(world,b.matrixWorld).multiply(mesh.skeleton.boneInverses[k]).multiply(mesh.bindMatrix).elements;
        for(let c=0;c<4;c++) rows[k*4+c]=m[c*4+1];
      });
      let min=Infinity;
      for(let j=0;j<position.count;j++){
        let y=0;
        for(let n=4*j;n<4*j+4;n++){
          if(!weights[n])continue;
          const k=indices[n]*4;
          y+=weights[n]*(rows[k]*xyz[j*3]+rows[k+1]*xyz[j*3+1]+rows[k+2]*xyz[j*3+2]+rows[k+3]);
        }
        min=Math.min(min,y);
      }
      const delta=spec.isDeath ? (.001-min) : (min<((spec.isWalk||spec.isJump)?.0005:0) ? ((spec.isWalk||spec.isJump)?.0005:0)-min : 0);
      if(delta!==0){
        const lift=new THREE.Vector3(0,delta,0).applyQuaternion(hipsParentInvQ);
        boneMap.Hips.position.add(lift).toArray(hipsPosSamples,3*i);
      }
    }
    resetToRest();
    character.group.updateMatrixWorld(true);
  }
  if(spec.evalCast){
    // Sample the filtered strike once. Projectiles leave the hand in world
    // space, regardless of the following recoil or where the timeline is scrubbed.
    const f=spec.release;
    for(const b of trackedBones)b.quaternion.fromArray(quatSamples[b.name],4*f);
    boneMap.Hips.position.fromArray(hipsPosSamples,f*3);
    character.group.updateMatrixWorld(true);
    const anchor=new THREE.Vector3();
    for(const side of spec.vfxHands)anchor.add(new THREE.Vector3().setFromMatrixPosition(boneMap[side+'Hand'].matrixWorld));
    anchor.divideScalar(spec.vfxHands.length);
    spec.origin=character.group.worldToLocal(anchor).add(new THREE.Vector3(0,
      spec.id.includes('Nova') ? .007:spec.id.includes('Fireball') ? .045:.037,spec.id.includes('Fireball') ? .134:.145));
    resetToRest();
    character.group.updateMatrixWorld(true);
  }
  const tracks = [new THREE.VectorKeyframeTrack('Hips.position', times, hipsPosSamples)];
  for (const b of trackedBones) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, quatSamples[b.name]));
  }
  const clipName = rootMotion ? `${spec.id}_RootMotion` : spec.id;
  return new THREE.AnimationClip(clipName, spec.duration, tracks);
}

/**
 * Generate the cast, locomotion, and fall animations with InPlace, RootMotion, and UpperBody masks.
 */
export function buildAllAnimations(character, { rootMotion = false, staffHand = 'Right', bookHand = 'Left', offsets = DEFAULT_OFFSETS } = {}) {
  const specs = getAllSpecs(staffHand, bookHand);
  const previous = character.group.position.clone();
  character.group.position.set(0,0,0);
  character.group.updateMatrixWorld(true);
  try {
    return specs.map((spec) => {
      const full = bakeClip(character, spec, rootMotion, offsets);
      const upper = filterClipByBones(full, UPPER_BODY_BONES, 'UpperBody');
      const lower = filterClipByBones(full, LOWER_BODY_BONES, 'LowerBody');
      return { spec, full, upper, lower };
    });
  } finally {
    character.group.position.copy(previous);
    character.group.updateMatrixWorld(true);
  }
}
