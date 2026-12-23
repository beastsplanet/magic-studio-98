import * as THREE from 'three';
import { createMagicFX } from './arcaneFX.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createStylizedCharacter } from './skeleton.js';
import { loadCh36Character, enrichCharacterDescriptor, createArcaneStaff, createArcaneBook } from './characterLoader.js';
import { buildAllAnimations, DEFAULT_OFFSETS } from './animations.js';
import { ASSET_SPECS, ROCK_BIOMES, DEFAULT_ASSET_PARAMS, buildStylizedAsset, disposeAssetGroup, preloadArcaneTextures, isArcaneTextureLoaded } from './assets.js';

const STUDIO_VERSION = '1.2.1';
const canvas = document.getElementById('viewport');
const studioVersionEl = document.getElementById('studio-version');
if (studioVersionEl) studioVersionEl.textContent = `v${STUDIO_VERSION}`;
const menuHelp = document.getElementById('menu-help');
const helpModal = document.getElementById('help-modal');
const helpVersionEl = document.getElementById('help-version');
const btnHelpClose = document.getElementById('btn-help-close');
const btnHelpOk = document.getElementById('btn-help-ok');
const btnCopyEmail = document.getElementById('btn-copy-email');
if (helpVersionEl) helpVersionEl.textContent = `v${STUDIO_VERSION}`;

function openHelpModal() {
  if (!helpModal) return;
  helpModal.classList.remove('hidden');
  btnHelpOk?.focus();
}
function closeHelpModal() {
  if (!helpModal) return;
  helpModal.classList.add('hidden');
}
menuHelp?.addEventListener('click', openHelpModal);
btnHelpClose?.addEventListener('click', closeHelpModal);
btnHelpOk?.addEventListener('click', closeHelpModal);
helpModal?.addEventListener('click', (e) => {
  if (e.target === helpModal) closeHelpModal();
});
btnCopyEmail?.addEventListener('click', async () => {
  const email = 'zbynekbal97@gmail.com';
  try {
    await navigator.clipboard.writeText(email);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = email;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  btnCopyEmail.textContent = 'Copied!';
  setTimeout(() => { btnCopyEmail.textContent = 'Copy'; }, 1400);
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'F1') {
    e.preventDefault();
    openHelpModal();
  } else if (e.key === 'Escape' && helpModal && !helpModal.classList.contains('hidden')) {
    closeHelpModal();
  }
});
const viewportWrap = document.getElementById('viewport-wrap') || document.body;
const getViewSize = () => ({
  w: Math.max(1, viewportWrap.clientWidth || window.innerWidth),
  h: Math.max(1, viewportWrap.clientHeight || window.innerHeight),
});
const initSize = getViewSize();

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(initSize.w, initSize.h);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e17);
scene.fog = new THREE.FogExp2(0x0b0e17, 0.05);

const camera = new THREE.PerspectiveCamera(42, initSize.w / initSize.h, 0.05, 100);
camera.position.set(1.9, 1.45, 2.55);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 0.96, 0.08);
controls.update();

// Studio Lighting
scene.add(new THREE.HemisphereLight(0xb8d4ff, 0x182032, 0.85));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
keyLight.position.set(2.8, 4.2, 3.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 14;
keyLight.shadow.camera.left = -2.8;
keyLight.shadow.camera.right = 2.8;
keyLight.shadow.camera.top = 2.8;
keyLight.shadow.camera.bottom = -1.2;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x7ca6ff, 0.9);
fillLight.position.set(-3.0, 2.0, 1.8);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0x38d9ff, 1.35);
rimLight.position.set(-0.5, 2.8, -3.2);
scene.add(rimLight);

// Ground Plane + Grid
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(8, 64),
  new THREE.MeshStandardMaterial({ color: 0x121726, roughness: 0.86, metalness: 0.08 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const grid = new THREE.GridHelper(12, 36, 0x2f436e, 0x1c243a);
grid.position.y = 0.001;
scene.add(grid);

// Arcane Hand VFX Orbs (kept outside character group so GLB stays pure)
const vfxGroup = new THREE.Group();
scene.add(vfxGroup);

// Stylized Rocks & Cliffs Asset Container
const assetContainer = new THREE.Group();
assetContainer.name = 'StylizedAssetStage';
assetContainer.visible = false;
scene.add(assetContainer);
const updateSpells = createMagicFX(vfxGroup);

// State
const characters = { ch36: null, mage: null };
let activeCharKey = 'ch36';
let activeChar = null;
let skeletonHelper = null;
let staffMesh = createArcaneStaff();
let staffGripPivot = new THREE.Group();
staffGripPivot.add(staffMesh);
let bookMesh = createArcaneBook();
let bookGripPivot = new THREE.Group();
bookGripPivot.add(bookMesh);

let clipBundles = null; // { inPlaceRight, inPlaceLeft, rmRight, rmLeft }
let limbOffsets = { ...DEFAULT_OFFSETS };
let rebakeTimer = null;
let mixer = null;
let activeIndex = 0;
let maskMode = 'full'; // 'full' | 'upper' | 'combo'
let staffHand = 'Right'; // 'Right' | 'Left'
let bookHand = 'Left';   // 'Left' | 'Right'
let staffVisMode = 'auto'; // 'auto' | 'on' | 'off'
let useRootMotion = false;
let isPlaying = true;
let playbackSpeed = 1.0;
let loopEnabled = true;
let vfxEnabled = true;
let primaryAction = null;
let comboLowerAction = null;
let activeCamPreset = 'threeQuarter';
let manualOrbit=false;
controls.addEventListener('start',()=>{manualOrbit=true;});

// Mode & Stylized Assets State
let studioMode = 'anim'; // 'anim' | 'assets'
let activeAssetKey = 'kit';
let assetParams = { ...DEFAULT_ASSET_PARAMS };
let activeAssetResult = null; // { group, spec, stats }
let assetWireframe = false;
let assetSpin = false;
let savedSkeletonVisible = false;

// UI elements
const rigMetaEl = document.getElementById('rig-meta');
const spellListEl = document.getElementById('spell-list');
const scrubber = document.getElementById('scrubber');
const btnPlay = document.getElementById('btn-play');
const btnStaffHand = document.getElementById('btn-staff-hand');
const btnBookHand = document.getElementById('btn-book-hand');
const btnStaffVis = document.getElementById('btn-staff-vis');
const btnRootMotion = document.getElementById('btn-rootmotion');
const btnSkeleton = document.getElementById('btn-skeleton');
const btnVfx = document.getElementById('btn-vfx');
const btnLoop = document.getElementById('btn-loop');
const timeReadout = document.getElementById('time-readout');
const poseReadout = document.getElementById('pose-readout');
const exportStatus = document.getElementById('export-status');
const tabAnim = document.getElementById('tab-anim');
const tabAssets = document.getElementById('tab-assets');
const menuAnim = document.getElementById('menu-anim');
const menuAssets = document.getElementById('menu-assets');
const sectionAnim = document.getElementById('section-anim');
const sectionAssets = document.getElementById('section-assets');
const timelineBar = document.querySelector('.timeline-bar');
const btnCamExtra = document.getElementById('btn-cam-extra');
const assetListEl = document.getElementById('asset-list');
const biomeGridEl = document.getElementById('biome-grid');
const assetSeedInput = document.getElementById('asset-seed');
const btnSeedRand = document.getElementById('btn-seed-rand');
const assetScaleInput = document.getElementById('asset-scale');
const assetRoughInput = document.getElementById('asset-roughness');
const assetDetailInput = document.getElementById('asset-detail');
const assetCapInput = document.getElementById('asset-cap');
const assetCurvatureInput = document.getElementById('asset-curvature');
const assetTexStrengthInput = document.getElementById('asset-tex-strength');
const assetNormalIntensityInput = document.getElementById('asset-normal-intensity');
const btnNormalInvert = document.getElementById('btn-normal-invert');
const btnNormalFlipY = document.getElementById('btn-normal-flipy');
const btnArcaneTex = document.getElementById('btn-arcane-tex');
const assetArcaneScaleInput = document.getElementById('asset-arcane-scale');
const assetSmoothAngleInput = document.getElementById('asset-smooth-angle');
const assetUvAngleInput = document.getElementById('asset-uv-angle');
const assetUvMarginInput = document.getElementById('asset-uv-margin');
const btnShowSeams = document.getElementById('btn-show-seams');
const btnUvChecker = document.getElementById('btn-uv-checker');
const btnUvPreview = document.getElementById('btn-uv-preview');
const btnExportPngs = document.getElementById('btn-export-pngs');
const uvPreviewWrap = document.getElementById('uv-preview-wrap');
const uvPreviewCanvas = document.getElementById('uv-preview');
const uvStatsEl = document.getElementById('uv-stats');
const uvDensityStatsEl = document.getElementById('uv-density-stats');
const btnAssetWire = document.getElementById('btn-asset-wire');
const btnAssetSpin = document.getElementById('btn-asset-spin');
const DETAIL_LABELS = ['Low-Poly', 'Stylized', 'High'];
let uvPreviewVisible = true;
let activeUvMapTab = 'albedo'; // 'albedo' | 'normal' | 'roughness' | 'curvature' | 'uv'

function attachStaffToCharacter(ch) {
  staffGripPivot.removeFromParent();
  const handName = `${staffHand}Hand`;
  const handBone = ch.boneMap[handName];
  if (!handBone || !ch.restWorldQ[handName]) return;

  // In a clenched fist holding a staff upright (fingers forward, palm inward),
  // the staff shaft runs along the thumb-to-pinky axis = rest T-pose world +Z.
  // Rotate local +Y (staff shaft) onto rest world +Z, tilted slightly forward (+18° toward fingers).
  const s = staffHand === 'Left' ? 1 : -1;
  const invRestHand = ch.restWorldQ[handName].clone().invert();
  const restAxisToThumb = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(s * 0.30, 0, 0.954).normalize()
  );
  // Subtle spin so the crystal ring faces forward/sideways cleanly
  const staffSpin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s * Math.PI * 0.5);
  const targetRestWorldQ = restAxisToThumb.multiply(staffSpin);
  staffGripPivot.quaternion.copy(invRestHand).multiply(targetRestWorldQ);

  // Place staff grip cleanly centered inside the palm/fingers
  const localPalmOffset = new THREE.Vector3(s * 0.075, -0.028, 0.01).applyQuaternion(invRestHand);
  staffGripPivot.position.copy(localPalmOffset);
  handBone.add(staffGripPivot);
}

function attachBookToCharacter(ch) {
  bookGripPivot.removeFromParent();
  const handName = `${bookHand}Hand`;
  const handBone = ch.boneMap[handName];
  if (!handBone || !ch.restWorldQ[handName]) return;

  // Map book local +Y (open pages UP) onto rest hand -Y (palm normal),
  // and book local +Z (spine) onto rest hand s*+X (finger extension)!
  const s = bookHand === 'Left' ? 1 : -1;
  const invRestHand = ch.restWorldQ[handName].clone().invert();
  const zBook = new THREE.Vector3(s, 0, 0);
  const yBook = new THREE.Vector3(0, -1, 0);
  const xBook = new THREE.Vector3().crossVectors(yBook, zBook).normalize();
  const restBookQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xBook, yBook, zBook));
  bookGripPivot.quaternion.copy(invRestHand).multiply(restBookQ);

  // Rest leather spine snugly on top of the open palm
  const localPalmOffset = new THREE.Vector3(s * 0.068, -0.026, 0.005).applyQuaternion(invRestHand);
  bookGripPivot.position.copy(localPalmOffset);
  handBone.add(bookGripPivot);
}

function updateStaffVisibility() {
  if (!activeChar || !clipBundles) return;
  const spec = getCurrentBundle()[activeIndex]?.spec;
  const isTome = !!spec?.hasBook;
  if (staffVisMode === 'off') {
    staffGripPivot.visible = false;
    bookGripPivot.visible = false;
  } else if (staffVisMode === 'on') {
    bookGripPivot.visible = isTome;
    staffGripPivot.visible = !isTome;
  } else {
    bookGripPivot.visible = isTome;
    staffGripPivot.visible = !isTome && (!!spec?.hasStaff);
  }
}

function buildClipBundlesForCharacter(ch) {
  return {
    inPlaceRight: buildAllAnimations(ch, { rootMotion: false, staffHand: 'Right', bookHand, offsets: limbOffsets }),
    inPlaceLeft: buildAllAnimations(ch, { rootMotion: false, staffHand: 'Left', bookHand, offsets: limbOffsets }),
    rmRight: buildAllAnimations(ch, { rootMotion: true, staffHand: 'Right', bookHand, offsets: limbOffsets }),
    rmLeft: buildAllAnimations(ch, { rootMotion: true, staffHand: 'Left', bookHand, offsets: limbOffsets }),
  };
}

function updateOffsetLabels() {
  for (const [k, v] of Object.entries(limbOffsets)) {
    const valEl = document.getElementById(`val-${k}`);
    if (valEl) valEl.textContent = `${v >= 0 ? '+' : ''}${v.toFixed(2)} m`;
    const inputEl = document.getElementById(`off-${k}`);
    if (inputEl && Math.abs(parseFloat(inputEl.value) - v) > 1e-4) inputEl.value = String(v);
  }
}

function applyOffsetsAndRebake(immediate = false) {
  updateOffsetLabels();
  if (!activeChar) return;
  const run = () => {
    clipBundles = buildClipBundlesForCharacter(activeChar);
    renderSpellCards();
    selectSpell(activeIndex, true);
  };
  if (rebakeTimer) clearTimeout(rebakeTimer);
  if (immediate) run();
  else rebakeTimer = setTimeout(run, 35);
}

function getCurrentBundle() {
  if (useRootMotion) return staffHand === 'Right' ? clipBundles.rmRight : clipBundles.rmLeft;
  return staffHand === 'Right' ? clipBundles.inPlaceRight : clipBundles.inPlaceLeft;
}

function renderSpellCards() {
  const bundle = getCurrentBundle();
  spellListEl.innerHTML = '';
  bundle.forEach(({ spec }, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `spell-card ${idx === activeIndex ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="spell-title-row">
        <span><span class="spell-dot" style="background:${spec.vfxColor};box-shadow:0 0 8px ${spec.vfxColor}"></span>${spec.label}</span>
        <span class="spell-dur">${spec.duration.toFixed(2)}s</span>
      </div>
      <div class="spell-sub">${spec.subtitle}</div>
    `;
    btn.addEventListener('click', () => selectSpell(idx));
    spellListEl.appendChild(btn);
  });
}

function activateCharacter(key) {
  activeCharKey = key;
  if (activeChar) {
    scene.remove(activeChar.group);
    if (skeletonHelper) scene.remove(skeletonHelper);
  }
  activeChar = characters[key];
  scene.add(activeChar.group);

  skeletonHelper = new THREE.SkeletonHelper(activeChar.group);
  skeletonHelper.visible = btnSkeleton.classList.contains('active');
  scene.add(skeletonHelper);

  attachStaffToCharacter(activeChar);
  attachBookToCharacter(activeChar);
  clipBundles = buildClipBundlesForCharacter(activeChar);
  mixer = new THREE.AnimationMixer(activeChar.group);

  rigMetaEl.textContent = `${activeChar.name} · ${activeChar.bones.length} bones · 30 FPS · 2-Bone IK`;
  renderSpellCards();
  selectSpell(activeIndex, false);
}

function selectSpell(index, keepTime = false) {
  if (!mixer || !clipBundles) return;
  const reframeWard=(index===8)!==(activeIndex===8);
  activeIndex = index;
  const bundle = getCurrentBundle();
  const entry = bundle[activeIndex];
  const walkEntry = bundle[4] || bundle[3]; // silky StylizedWalk legs for Combo layering!

  const prevRatio = primaryAction ? (primaryAction.time % Math.max(1e-4, primaryAction.getClip().duration)) / Math.max(1e-4, primaryAction.getClip().duration) : 0;

  mixer.stopAllAction();
  primaryAction = null;
  comboLowerAction = null;

  // Reset preview offset & bind pose cleanly before starting clips
  activeChar.group.position.set(0, 0, 0);
  grid.position.z = 0;
  prevHipsZ = 0;
  virtualTravelZ = 0;
  for (const b of activeChar.bones) {
    if (activeChar.restLocalQ[b.name]) b.quaternion.copy(activeChar.restLocalQ[b.name]);
  }
  activeChar.boneMap.Hips.position.copy(activeChar.hipsRestPos);

  if (maskMode === 'combo') {
    // Lower body = StaffWalk legs/hips; Upper body = selected Spell (or Walk if Walk selected)
    const upperClip = entry.upper;
    const lowerClip = walkEntry.lower;

    comboLowerAction = mixer.clipAction(lowerClip);
    comboLowerAction.setLoop(THREE.LoopRepeat, Infinity);
    comboLowerAction.play();

    primaryAction = mixer.clipAction(upperClip);
    primaryAction.setLoop(loopEnabled ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    primaryAction.clampWhenFinished = true;
    primaryAction.play();
    primaryAction.time = keepTime ? prevRatio * upperClip.duration : 0;
  } else {
    const clip = maskMode === 'upper' ? entry.upper : entry.full;
    primaryAction = mixer.clipAction(clip);
    primaryAction.setLoop(loopEnabled ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    primaryAction.clampWhenFinished = true;
    primaryAction.play();
    primaryAction.time = keepTime ? prevRatio * clip.duration : 0;
  }

  mixer.update(0);
  if(reframeWard && !manualOrbit && activeCamPreset==='threeQuarter') setCameraPreset(activeCamPreset);
  updateStaffVisibility();
  updateUI();
}

function setCameraPreset(preset) {
  manualOrbit=false;
  activeCamPreset = preset;
  if (studioMode === 'assets' && activeAssetResult) {
    const box = new THREE.Box3().setFromObject(activeAssetResult.group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1.2);
    const dist = maxDim * 1.56;

    const dirs = {
      threeQuarter: new THREE.Vector3(0.72, 0.46, 0.88).normalize(),
      front: new THREE.Vector3(0.0, 0.24, 1.0).normalize(),
      side: new THREE.Vector3(1.0, 0.22, 0.08).normalize(),
      hands: new THREE.Vector3(0.0, 0.96, 0.28).normalize(), // "Top" in Assets mode
      top: new THREE.Vector3(0.0, 0.96, 0.28).normalize(),
    };
    const d = dirs[preset] || dirs.threeQuarter;
    camera.position.copy(center).addScaledVector(d, dist);
    controls.target.copy(center);
    controls.update();

    document.querySelectorAll('.cam-btn').forEach((btn) => {
      const match = preset === 'top' ? btn.dataset.cam === 'hands' : btn.dataset.cam === preset;
      btn.classList.toggle('active', match);
    });
    return;
  }

  const hipsPos = activeChar
    ? new THREE.Vector3().setFromMatrixPosition(activeChar.boneMap.Hips.matrixWorld)
    : new THREE.Vector3(0, 0.96, 0);

  const presets = {
    threeQuarter: activeIndex===8 ? { pos: [-2.46, 1.65, 2.94], target: [0, 1.0, .34] }
      : { pos: [1.85, 1.48, 2.45], target: [0, 0.96, 0.08] },
    front: { pos: [0.0, 1.32, 2.85], target: [0, 1.0, 0.05] },
    side: { pos: [2.75, 1.18, 0.15], target: [0, 0.95, 0.12] },
    hands: { pos: [0.62, 1.45, 1.12], target: [0, 1.28, 0.35] },
  };
  const p = presets[preset] || presets.threeQuarter;
  camera.position.set(hipsPos.x + p.pos[0], p.pos[1], hipsPos.z + p.pos[2]);
  controls.target.set(hipsPos.x + p.target[0], p.target[1], hipsPos.z + p.target[2]);
  controls.update();

  document.querySelectorAll('.cam-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.cam === preset);
  });
}

// === Stylized Assets (Rocks & Cliffs) Management ===
function renderAssetCards() {
  if (!assetListEl) return;
  assetListEl.innerHTML = '';
  ASSET_SPECS.forEach((spec) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `spell-card ${spec.key === activeAssetKey ? 'active' : ''}`;
    btn.dataset.asset = spec.key;
    btn.innerHTML = `
      <div class="spell-title-row">
        <span><span class="spell-dot" style="background:${spec.color};box-shadow:0 0 6px ${spec.color}"></span>${spec.label}</span>
      </div>
      <div class="spell-sub">${spec.subtitle}</div>
    `;
    btn.addEventListener('click', () => selectAsset(spec.key, true));
    assetListEl.appendChild(btn);
  });
}

function renderBiomeButtons() {
  if (!biomeGridEl) return;
  biomeGridEl.innerHTML = '';
  Object.values(ROCK_BIOMES).forEach((biome) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `biome-btn ${biome.id === assetParams.biome ? 'active' : ''}`;
    btn.dataset.biome = biome.id;
    btn.innerHTML = `<span class="biome-swatch" style="background:linear-gradient(135deg, ${biome.topCap} 45%, ${biome.baseMid} 46%)"></span><span>${biome.label}</span>`;
    btn.addEventListener('click', () => {
      assetParams.biome = biome.id;
      renderBiomeButtons();
      rebuildActiveAsset(false);
    });
    biomeGridEl.appendChild(btn);
  });
}

function updateAssetParamUI() {
  if (assetSeedInput) assetSeedInput.value = String(assetParams.seed);
  if (assetScaleInput) assetScaleInput.value = String(assetParams.scale);
  if (assetRoughInput) assetRoughInput.value = String(assetParams.roughness);
  if (assetDetailInput) assetDetailInput.value = String(assetParams.detail);
  if (assetCapInput) assetCapInput.value = String(assetParams.capAmount);

  const vSc = document.getElementById('val-asset-scale');
  if (vSc) vSc.textContent = `${assetParams.scale.toFixed(2)}×`;
  const vRo = document.getElementById('val-asset-roughness');
  if (vRo) vRo.textContent = assetParams.roughness.toFixed(2);
  const vDe = document.getElementById('val-asset-detail');
  if (vDe) vDe.textContent = DETAIL_LABELS[assetParams.detail] || 'Stylized';
  const vCa = document.getElementById('val-asset-cap');
  if (vCa) vCa.textContent = assetParams.capAmount.toFixed(2);
  if (assetCurvatureInput) assetCurvatureInput.value = String(assetParams.curvature);
  const vCu = document.getElementById('val-asset-curvature');
  if (vCu) vCu.textContent = assetParams.curvature.toFixed(2);
  if (assetTexStrengthInput) assetTexStrengthInput.value = String(assetParams.texStrength);
  const vTs = document.getElementById('val-asset-tex-strength');
  if (vTs) vTs.textContent = assetParams.texStrength.toFixed(2);
  if (assetNormalIntensityInput) assetNormalIntensityInput.value = String(assetParams.normalIntensity);
  const vNi = document.getElementById('val-asset-normal-intensity');
  if (vNi) vNi.textContent = assetParams.normalIntensity.toFixed(2);
  if (btnNormalInvert) {
    btnNormalInvert.textContent = `Invert Normal: ${assetParams.normalInvert ? 'ON' : 'OFF'}`;
    btnNormalInvert.classList.toggle('active', !!assetParams.normalInvert);
  }
  if (btnNormalFlipY) {
    btnNormalFlipY.textContent = `Normal Y: ${assetParams.normalFlipY ? 'DirectX' : 'OpenGL'}`;
    btnNormalFlipY.classList.toggle('active', !!assetParams.normalFlipY);
  }
  if (btnArcaneTex) {
    btnArcaneTex.textContent = `Arcane Textures: ${assetParams.useArcaneTex ? 'ON' : 'OFF'}`;
    btnArcaneTex.classList.toggle('active', !!assetParams.useArcaneTex);
  }
  if (assetArcaneScaleInput) {
    assetArcaneScaleInput.value = String(assetParams.arcaneScale);
    assetArcaneScaleInput.disabled = !assetParams.useArcaneTex;
  }
  const vAs = document.getElementById('val-asset-arcane-scale');
  if (vAs) vAs.textContent = `${assetParams.arcaneScale.toFixed(2)}×`;
  document.querySelectorAll('.texsize-btn').forEach((btn) => {
    btn.classList.toggle('active', parseInt(btn.dataset.size, 10) === assetParams.texSize);
  });
  document.querySelectorAll('.uvmap-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.map === activeUvMapTab);
  });
  if (assetSmoothAngleInput) {
    assetSmoothAngleInput.value = String(assetParams.smoothAngle);
    assetSmoothAngleInput.disabled = assetParams.smoothMode !== 'auto';
  }
  const vSa = document.getElementById('val-asset-smooth-angle');
  if (vSa) {
    vSa.textContent = assetParams.smoothMode === 'auto'
      ? `${Math.round(assetParams.smoothAngle)}°`
      : assetParams.smoothMode === 'smooth' ? '180° (Smooth)' : '0° (Flat)';
  }
  document.querySelectorAll('.smooth-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.smooth === assetParams.smoothMode);
  });
  if (assetUvAngleInput) assetUvAngleInput.value = String(assetParams.uvAngle);
  if (assetUvMarginInput) assetUvMarginInput.value = String(assetParams.uvMargin);
  const vUa = document.getElementById('val-asset-uv-angle');
  if (vUa) vUa.textContent = `${Math.round(assetParams.uvAngle)}°`;
  const vUm = document.getElementById('val-asset-uv-margin');
  if (vUm) vUm.textContent = assetParams.uvMargin.toFixed(3);
  if (btnShowSeams) {
    btnShowSeams.textContent = `Auto Seams (3D): ${assetParams.showSeams ? 'ON' : 'OFF'}`;
    btnShowSeams.classList.toggle('active', !!assetParams.showSeams);
  }
  if (btnUvChecker) {
    btnUvChecker.textContent = `UV Checker: ${assetParams.uvChecker ? 'ON' : 'OFF'}`;
    btnUvChecker.classList.toggle('active', !!assetParams.uvChecker);
  }
  if (btnUvPreview) {
    btnUvPreview.textContent = `UV Preview: ${uvPreviewVisible ? 'ON' : 'OFF'}`;
    btnUvPreview.classList.toggle('active', uvPreviewVisible);
  }
  if (uvPreviewWrap) uvPreviewWrap.classList.toggle('hidden', !uvPreviewVisible);

  if (btnAssetWire) {
    btnAssetWire.textContent = `Wireframe: ${assetWireframe ? 'ON' : 'OFF'}`;
    btnAssetWire.classList.toggle('active', assetWireframe);
  }
  if (btnAssetSpin) {
    btnAssetSpin.textContent = `Turntable: ${assetSpin ? 'ON' : 'OFF'}`;
    btnAssetSpin.classList.toggle('active', assetSpin);
  }
}

function applyAssetWireframe() {
  if (!activeAssetResult) return;
  activeAssetResult.group.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => { m.wireframe = assetWireframe; });
    }
  });
}

function updateAssetStatusBar() {
  if (studioMode !== 'assets' || !activeAssetResult) return;
  const { spec, stats } = activeAssetResult;
  const biome = ROCK_BIOMES[assetParams.biome] || ROCK_BIOMES.moss;
  rigMetaEl.textContent = `${spec.label} [BETA] · ${stats.tris} tris · ${stats.verts} verts`;
  timeReadout.textContent = `${stats.size[0].toFixed(2)}×${stats.size[1].toFixed(2)}×${stats.size[2].toFixed(2)} m`;
  const shLabel = assetParams.smoothMode === 'auto'
    ? `Auto ${Math.round(assetParams.smoothAngle)}°`
    : assetParams.smoothMode === 'smooth' ? 'Smooth' : 'Flat';
  const arcLabel = assetParams.useArcaneTex && isArcaneTextureLoaded(assetParams.biome) ? ' · Arcane' : '';
  poseReadout.textContent = `${biome.label}${arcLabel} · ${shLabel} · Seed ${assetParams.seed}`;
}

function renderUVPreview() {
  if (!uvPreviewCanvas || !activeAssetResult) return;
  const ctx = uvPreviewCanvas.getContext('2d');
  const w = uvPreviewCanvas.width;
  const h = uvPreviewCanvas.height;
  ctx.fillStyle = '#0c1220';
  ctx.fillRect(0, 0, w, h);

  // Draw the selected baked PBR texture map (Albedo / Normal / Roughness / Curvature) underneath optional UV wireframe!
  const canvases = activeAssetResult.previewCanvases;
  const selectedCanvas = (activeUvMapTab !== 'uv' && canvases && !assetParams.uvChecker)
    ? canvases[activeUvMapTab]
    : null;
  if (selectedCanvas) {
    ctx.drawImage(selectedCanvas, 0, 0, w, h);
  } else {
    ctx.strokeStyle = 'rgba(56, 217, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const p = (i / 8) * w;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
    }
  }

  const geo = activeAssetResult.previewGeo;
  const uvAttr = geo && geo.attributes && geo.attributes.uv;
  if (uvAttr && (activeUvMapTab === 'uv' || activeUvMapTab === 'albedo' || assetParams.uvChecker || !selectedCanvas)) {
    const hasBaked = !!selectedCanvas;
    ctx.fillStyle = hasBaked ? 'rgba(56, 217, 255, 0.04)' : 'rgba(56, 217, 255, 0.20)';
    ctx.strokeStyle = hasBaked ? 'rgba(56, 217, 255, 0.45)' : 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = hasBaked ? 0.5 : 0.7;
    ctx.beginPath();
    for (let i = 0; i < uvAttr.count; i += 3) {
      const x0 = uvAttr.getX(i) * w;
      const y0 = (1 - uvAttr.getY(i)) * h;
      const x1 = uvAttr.getX(i + 1) * w;
      const y1 = (1 - uvAttr.getY(i + 1)) * h;
      const x2 = uvAttr.getX(i + 2) * w;
      const y2 = (1 - uvAttr.getY(i + 2)) * h;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
  }

  // Outer [0..1] border
  ctx.strokeStyle = '#38d9ff';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

  if (uvStatsEl) {
    const st = activeAssetResult.stats;
    uvStatsEl.textContent = `Islands: ${st.uvIslands} · Seams: ${st.uvSeams || 0} · Coverage: ${Math.round(st.uvCoverage * 100)}%`;
  }
  if (uvDensityStatsEl) {
    const st = activeAssetResult.stats;
    const td = Math.round(st.texelDensity || 0);
    const dv = (st.densityVarPct || 0).toFixed(1);
    const sz = st.bakedSize || assetParams.texSize;
    uvDensityStatsEl.textContent = `kᵢ=√(A₃D/A₂D) · TD: ${td} px/m · Δ${dv}% · ${sz}px`;
  }
}

function rebuildActiveAsset(reframe = false) {
  if (activeAssetResult) {
    assetContainer.remove(activeAssetResult.group);
    disposeAssetGroup(activeAssetResult.group);
    activeAssetResult = null;
  }
  activeAssetResult = buildStylizedAsset(activeAssetKey, assetParams);
  assetContainer.rotation.y = 0;
  assetContainer.add(activeAssetResult.group);
  applyAssetWireframe();
  updateAssetParamUI();
  updateAssetStatusBar();
  renderUVPreview();
  if (reframe && studioMode === 'assets') {
    setCameraPreset(activeCamPreset);
  }
}

function selectAsset(key, reframe = true) {
  activeAssetKey = key;
  renderAssetCards();
  rebuildActiveAsset(reframe);
}

function setStudioMode(mode) {
  if (mode !== 'anim' && mode !== 'assets') return;
  studioMode = mode;
  const inAssets = mode === 'assets';

  if (tabAnim) { tabAnim.classList.toggle('active', !inAssets); tabAnim.setAttribute('aria-selected', String(!inAssets)); }
  if (tabAssets) { tabAssets.classList.toggle('active', inAssets); tabAssets.setAttribute('aria-selected', String(inAssets)); }
  if (menuAnim) menuAnim.classList.toggle('active', !inAssets);
  if (menuAssets) menuAssets.classList.toggle('active', inAssets);
  if (sectionAnim) sectionAnim.classList.toggle('hidden', inAssets);
  if (sectionAssets) sectionAssets.classList.toggle('hidden', !inAssets);
  if (timelineBar) timelineBar.classList.toggle('hidden', inAssets);
  if (btnCamExtra) btnCamExtra.textContent = inAssets ? 'Top' : 'Hand Close-Up';

  if (inAssets) {
    if (activeChar) activeChar.group.visible = false;
    if (skeletonHelper) {
      savedSkeletonVisible = skeletonHelper.visible;
      skeletonHelper.visible = false;
    }
    vfxGroup.visible = false;
    assetContainer.visible = true;
    grid.position.z = 0;

    // Expand shadow frustum for large cliffs and showcase kit
    keyLight.shadow.camera.left = -6.5;
    keyLight.shadow.camera.right = 6.5;
    keyLight.shadow.camera.top = 6.0;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.updateProjectionMatrix();
    scene.fog.density = 0.024;

    if (!activeAssetResult) selectAsset(activeAssetKey, false);
    else updateAssetStatusBar();
    setCameraPreset('threeQuarter');
  } else {
    assetContainer.visible = false;
    if (activeChar) {
      activeChar.group.visible = true;
      rigMetaEl.textContent = `${activeChar.name} · ${activeChar.bones.length} bones · 30 FPS · 2-Bone IK`;
    }
    if (skeletonHelper) skeletonHelper.visible = savedSkeletonVisible;
    vfxGroup.visible = vfxEnabled;

    keyLight.shadow.camera.left = -2.8;
    keyLight.shadow.camera.right = 2.8;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.updateProjectionMatrix();
    scene.fog.density = 0.05;

    setCameraPreset('threeQuarter');
    updateUI();
  }
}

function updateUI() {
  document.querySelectorAll('.char-btn').forEach((b) => b.classList.toggle('active', b.dataset.char === activeCharKey));
  document.querySelectorAll('.spell-card').forEach((el, idx) => el.classList.toggle('active', idx === activeIndex));
  document.querySelectorAll('.mask-btn').forEach((b) => b.classList.toggle('active', b.dataset.mask === maskMode));

  btnPlay.textContent = isPlaying ? '⏸' : '▶';
  btnStaffHand.textContent = `Staff: ${staffHand}`;
  if (btnBookHand) btnBookHand.textContent = `Book: ${bookHand}`;
  btnStaffVis.textContent = `Prop: ${staffVisMode === 'auto' ? 'Auto' : staffVisMode === 'on' ? 'Always' : 'Hidden'}`;
  btnRootMotion.textContent = `Root Motion: ${useRootMotion ? 'ON' : 'OFF'}`;
  btnRootMotion.classList.toggle('active', useRootMotion);
  btnSkeleton.textContent = `Skeleton: ${skeletonHelper?.visible ? 'ON' : 'OFF'}`;
  btnSkeleton.classList.toggle('active', !!skeletonHelper?.visible);
  btnVfx.textContent = `Arcane VFX: ${vfxEnabled ? 'ON' : 'OFF'}`;
  btnVfx.classList.toggle('active', vfxEnabled);
  btnLoop.textContent = `Loop: ${loopEnabled ? 'ON' : 'OFF'}`;
  btnLoop.classList.toggle('active', loopEnabled);
}

// Event Listeners
document.querySelectorAll('.char-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (characters[btn.dataset.char]) activateCharacter(btn.dataset.char);
  });
});

document.querySelectorAll('.mask-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    maskMode = btn.dataset.mask;
    selectSpell(activeIndex, true);
  });
});

btnPlay.addEventListener('click', () => {
  isPlaying = !isPlaying;
  if (isPlaying && primaryAction?.paused) {
    primaryAction.reset().play();
    if(comboLowerAction)comboLowerAction.reset().play();
  }
  updateUI();
});

btnStaffHand.addEventListener('click', () => {
  staffHand = staffHand === 'Right' ? 'Left' : 'Right';
  if (activeChar) attachStaffToCharacter(activeChar);
  renderSpellCards();
  selectSpell(activeIndex, true);
});

if (btnBookHand) {
  btnBookHand.addEventListener('click', () => {
    bookHand = bookHand === 'Left' ? 'Right' : 'Left';
    if (activeChar) {
      attachBookToCharacter(activeChar);
      clipBundles = buildClipBundlesForCharacter(activeChar);
    }
    renderSpellCards();
    selectSpell(activeIndex, true);
  });
}

btnStaffVis.addEventListener('click', () => {
  staffVisMode = staffVisMode === 'auto' ? 'on' : staffVisMode === 'on' ? 'off' : 'auto';
  updateStaffVisibility();
  updateUI();
});

  btnRootMotion.addEventListener('click', () => {
    useRootMotion = !useRootMotion;
    if (!useRootMotion) {
      if (activeChar) activeChar.group.position.set(0, 0, 0);
      grid.position.z = 0;
      prevHipsZ = 0;
      virtualTravelZ = 0;
    }
    selectSpell(activeIndex, true);
  });

btnSkeleton.addEventListener('click', () => {
  if (skeletonHelper) skeletonHelper.visible = !skeletonHelper.visible;
  updateUI();
});

btnVfx.addEventListener('click', () => {
  vfxEnabled = !vfxEnabled;
  vfxGroup.visible = vfxEnabled;
  updateUI();
});

btnLoop.addEventListener('click', () => {
  loopEnabled = !loopEnabled;
  if (primaryAction) primaryAction.setLoop(loopEnabled ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  if (comboLowerAction) comboLowerAction.setLoop(THREE.LoopRepeat, Infinity);
  updateUI();
});

document.querySelectorAll('.offset-slider').forEach((input) => {
  input.addEventListener('input', () => {
    const key = input.dataset.key;
    if (!(key in limbOffsets)) return;
    limbOffsets[key] = parseFloat(input.value) || 0;
    applyOffsetsAndRebake(false);
  });
});

const btnResetOffsets = document.getElementById('btn-reset-offsets');
if (btnResetOffsets) {
  btnResetOffsets.addEventListener('click', () => {
    limbOffsets = { ...DEFAULT_OFFSETS };
    applyOffsetsAndRebake(true);
  });
}

document.querySelectorAll('.cam-btn').forEach((btn) => {
  btn.addEventListener('click', () => setCameraPreset(btn.dataset.cam));
});

// Section tabs & menu switching
if (tabAnim) tabAnim.addEventListener('click', () => setStudioMode('anim'));
if (tabAssets) tabAssets.addEventListener('click', () => setStudioMode('assets'));
if (menuAnim) menuAnim.addEventListener('click', () => setStudioMode('anim'));
if (menuAssets) menuAssets.addEventListener('click', () => setStudioMode('assets'));

// Asset parameter listeners
if (assetSeedInput) {
  assetSeedInput.addEventListener('change', () => {
    const v = Math.max(1, Math.min(99999, Math.round(parseFloat(assetSeedInput.value) || 42)));
    assetParams.seed = v;
    rebuildActiveAsset(false);
  });
}
if (btnSeedRand) {
  btnSeedRand.addEventListener('click', () => {
    assetParams.seed = Math.floor(Math.random() * 9999) + 1;
    rebuildActiveAsset(false);
  });
}
if (assetScaleInput) {
  assetScaleInput.addEventListener('input', () => {
    assetParams.scale = parseFloat(assetScaleInput.value);
    rebuildActiveAsset(false);
  });
}
if (assetRoughInput) {
  assetRoughInput.addEventListener('input', () => {
    assetParams.roughness = parseFloat(assetRoughInput.value);
    rebuildActiveAsset(false);
  });
}
if (assetDetailInput) {
  assetDetailInput.addEventListener('input', () => {
    assetParams.detail = parseInt(assetDetailInput.value, 10);
    rebuildActiveAsset(false);
  });
}
if (assetCapInput) {
  assetCapInput.addEventListener('input', () => {
    assetParams.capAmount = parseFloat(assetCapInput.value);
    rebuildActiveAsset(false);
  });
}
if (assetCurvatureInput) {
  assetCurvatureInput.addEventListener('input', () => {
    assetParams.curvature = parseFloat(assetCurvatureInput.value);
    rebuildActiveAsset(false);
  });
}
if (assetTexStrengthInput) {
  assetTexStrengthInput.addEventListener('input', () => {
    assetParams.texStrength = parseFloat(assetTexStrengthInput.value);
    rebuildActiveAsset(false);
  });
}
if (assetNormalIntensityInput) {
  assetNormalIntensityInput.addEventListener('input', () => {
    assetParams.normalIntensity = parseFloat(assetNormalIntensityInput.value);
    // Update live at 60 FPS without rebaking the atlas!
    if (activeAssetResult) {
      activeAssetResult.group.traverse((obj) => {
        if (obj.isMesh && obj.material && obj.material.normalMap) {
          obj.material.normalScale.set(assetParams.normalIntensity, assetParams.normalIntensity);
        }
      });
    }
    updateAssetParamUI();
  });
}
if (btnNormalInvert) {
  btnNormalInvert.addEventListener('click', () => {
    assetParams.normalInvert = !assetParams.normalInvert;
    rebuildActiveAsset(false);
  });
}
if (btnNormalFlipY) {
  btnNormalFlipY.addEventListener('click', () => {
    assetParams.normalFlipY = !assetParams.normalFlipY;
    rebuildActiveAsset(false);
  });
}
if (btnArcaneTex) {
  btnArcaneTex.addEventListener('click', () => {
    assetParams.useArcaneTex = !assetParams.useArcaneTex;
    rebuildActiveAsset(false);
  });
}
if (assetArcaneScaleInput) {
  assetArcaneScaleInput.addEventListener('input', () => {
    assetParams.arcaneScale = parseFloat(assetArcaneScaleInput.value);
    rebuildActiveAsset(false);
  });
}
document.querySelectorAll('.texsize-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    assetParams.texSize = parseInt(btn.dataset.size, 10);
    rebuildActiveAsset(false);
  });
});
document.querySelectorAll('.uvmap-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeUvMapTab = btn.dataset.map;
    updateAssetParamUI();
    renderUVPreview();
  });
});
if (btnExportPngs) {
  btnExportPngs.addEventListener('click', () => {
    const canvases = activeAssetResult?.previewCanvases;
    if (!canvases) {
      exportStatus.textContent = 'No generated texture to export (disable UV Checker).';
      return;
    }
    const spec = activeAssetResult.spec;
    const prefix = `MagicStudio98_${spec.id}_${assetParams.biome}_s${assetParams.seed}`;
    const mapNames = [
      ['albedo', 'Albedo'],
      ['normal', 'Normal'],
      ['roughness', 'Roughness'],
      ['curvature', 'Curvature'],
    ];
    mapNames.forEach(([key, label], idx) => {
      const c = canvases[key];
      if (!c) return;
      setTimeout(() => {
        c.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${prefix}_${label}.png`;
          a.click();
          URL.revokeObjectURL(url);
        }, 'image/png');
      }, idx * 180);
    });
    exportStatus.textContent = `Downloading 4 PNG maps (${cSizeLabel()}): Albedo, Normal, Roughness, Curvature.`;
  });
}
function cSizeLabel() {
  const c = activeAssetResult?.previewCanvases?.albedo;
  return c ? `${c.width}×${c.height}` : `${assetParams.texSize}`;
}
document.querySelectorAll('.smooth-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    assetParams.smoothMode = btn.dataset.smooth;
    rebuildActiveAsset(false);
  });
});
if (assetSmoothAngleInput) {
  assetSmoothAngleInput.addEventListener('input', () => {
    assetParams.smoothMode = 'auto';
    assetParams.smoothAngle = parseInt(assetSmoothAngleInput.value, 10);
    rebuildActiveAsset(false);
  });
}
if (assetUvAngleInput) {
  assetUvAngleInput.addEventListener('input', () => {
    assetParams.uvAngle = parseInt(assetUvAngleInput.value, 10);
    rebuildActiveAsset(false);
  });
}
if (assetUvMarginInput) {
  assetUvMarginInput.addEventListener('input', () => {
    assetParams.uvMargin = parseFloat(assetUvMarginInput.value);
    rebuildActiveAsset(false);
  });
}
if (btnShowSeams) {
  btnShowSeams.addEventListener('click', () => {
    assetParams.showSeams = !assetParams.showSeams;
    // Toggle red seam overlay instantly at 60 FPS without rebaking the atlas!
    if (activeAssetResult) {
      activeAssetResult.group.traverse((obj) => {
        if (obj.userData && obj.userData.isSeamOverlay) {
          obj.visible = assetParams.showSeams;
        }
      });
    }
    updateAssetParamUI();
  });
}
if (btnUvChecker) {
  btnUvChecker.addEventListener('click', () => {
    assetParams.uvChecker = !assetParams.uvChecker;
    rebuildActiveAsset(false);
  });
}
if (btnUvPreview) {
  btnUvPreview.addEventListener('click', () => {
    uvPreviewVisible = !uvPreviewVisible;
    updateAssetParamUI();
    if (uvPreviewVisible) renderUVPreview();
  });
}
if (btnAssetWire) {
  btnAssetWire.addEventListener('click', () => {
    assetWireframe = !assetWireframe;
    applyAssetWireframe();
    updateAssetParamUI();
  });
}
if (btnAssetSpin) {
  btnAssetSpin.addEventListener('click', () => {
    assetSpin = !assetSpin;
    updateAssetParamUI();
  });
}

document.querySelectorAll('.speed-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    playbackSpeed = parseFloat(btn.dataset.speed);
    document.querySelectorAll('.speed-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

function setTimeRatio(r) {
  if (!primaryAction) return;
  isPlaying = false;
  const clip = primaryAction.getClip();
  const targetT = Math.min(THREE.MathUtils.clamp(r, 0, 1) * clip.duration,clip.duration-1e-7);
  primaryAction.time = targetT;
  if (comboLowerAction) comboLowerAction.time = targetT % comboLowerAction.getClip().duration;
  mixer.update(0);
  updateUI();
}
scrubber.addEventListener('input', () => setTimeRatio(Number(scrubber.value)));

// GLB Export via Three.js GLTFExporter
function exportGLB(clipsToExport, filename) {
  if (!activeChar) return;
  exportStatus.textContent = `Exporting ${filename}...`;

  const wasPlaying = isPlaying;
  isPlaying = false;
  mixer.stopAllAction();

  // Temporarily detach preview props if hidden so character export stays pure
  const staffWasAttached = staffGripPivot.parent;
  const keepStaff = staffGripPivot.visible && clipsToExport.length===1;
  if (!keepStaff && staffWasAttached) staffGripPivot.removeFromParent();
  const bookWasAttached = bookGripPivot.parent;
  const keepBook = bookGripPivot.visible && clipsToExport.length===1;
  if (!keepBook && bookWasAttached) bookGripPivot.removeFromParent();

  // Reset preview offsets and restore the bind pose before exporting.
  activeChar.group.position.set(0, 0, 0);
  for (const b of activeChar.bones) {
    if (activeChar.restLocalQ[b.name]) b.quaternion.copy(activeChar.restLocalQ[b.name]);
  }
  activeChar.boneMap.Hips.position.copy(activeChar.hipsRestPos);
  activeChar.group.updateMatrixWorld(true);

  const exporter = new GLTFExporter();
  exporter.parse(
    activeChar.group,
    (result) => {
      const blob = new Blob([result], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      exportStatus.textContent = `Done: ${filename} (${(blob.size / 1024).toFixed(1)} KB, ${clipsToExport.length} anim.)`;

      if (!keepStaff && staffWasAttached) staffWasAttached.add(staffGripPivot);
      if (!keepBook && bookWasAttached) bookWasAttached.add(bookGripPivot);
      selectSpell(activeIndex, false);
      isPlaying = wasPlaying;
      updateUI();
    },
    (err) => {
      console.error(err);
      exportStatus.textContent = `Export error: ${err.message || err}`;
      if (!keepStaff && staffWasAttached) staffWasAttached.add(staffGripPivot);
      if (!keepBook && bookWasAttached) bookWasAttached.add(bookGripPivot);
      selectSpell(activeIndex, false);
      isPlaying = wasPlaying;
      updateUI();
    },
    { binary: true, animations: clipsToExport }
  );
}

function exportAssetGLB(assetKey, filename) {
  exportStatus.textContent = `Exporting ${filename}...`;
  const temp = buildStylizedAsset(assetKey, { ...assetParams, showSeams: false });
  // Strip any preview-only Auto Seam overlay lines so the exported GLB contains pure meshes + PBR maps
  const toRemove = [];
  temp.group.traverse((obj) => {
    if (obj.userData && obj.userData.isSeamOverlay) toRemove.push(obj);
  });
  toRemove.forEach((obj) => obj.removeFromParent());
  const exporter = new GLTFExporter();
  exporter.parse(
    temp.group,
    (result) => {
      const blob = new Blob([result], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      exportStatus.textContent = `Done: ${filename} (${(blob.size / 1024).toFixed(1)} KB, ${temp.stats.tris} tris)`;
      disposeAssetGroup(temp.group);
    },
    (err) => {
      console.error(err);
      exportStatus.textContent = `Export error: ${err.message || err}`;
      disposeAssetGroup(temp.group);
    },
    { binary: true }
  );
}

document.getElementById('btn-export-one').addEventListener('click', () => {
  if (studioMode === 'assets') {
    const spec = ASSET_SPECS.find((s) => s.key === activeAssetKey) || ASSET_SPECS[0];
    exportAssetGLB(spec.key, `MagicStudio98_${spec.id}_${assetParams.biome}_s${assetParams.seed}.glb`);
    return;
  }
  if (!clipBundles) return;
  const entry = getCurrentBundle()[activeIndex];
  const clip = maskMode === 'upper' ? entry.upper : entry.full;
  exportGLB([clip], `${activeChar.name}_${clip.name}.glb`);
});

document.getElementById('btn-export-all').addEventListener('click', () => {
  if (studioMode === 'assets') {
    exportAssetGLB('kit', `MagicStudio98_RockCliffPack_${assetParams.biome}_s${assetParams.seed}.glb`);
    return;
  }
  if (!clipBundles) return;
  const alternateBook = bookHand==='Left' ? 'Right' : 'Left';
  const extraTome = [false,true].map(rootMotion=>buildAllAnimations(activeChar,
    {rootMotion,staffHand,bookHand:alternateBook,offsets:limbOffsets})[6]);
  const allClips = [
    clipBundles.inPlaceRight[8].full, clipBundles.inPlaceRight[8].upper, clipBundles.rmRight[8].full,
    extraTome[0].full, extraTome[0].upper, extraTome[1].full,
    ...clipBundles.inPlaceRight.slice(0, 3).flatMap((x) => [x.full, x.upper]),
    ...clipBundles.rmRight.slice(0, 3).map((x) => x.full),
    clipBundles.inPlaceRight[3].full,
    clipBundles.inPlaceLeft[3].full,
    clipBundles.rmRight[3].full,
    clipBundles.rmLeft[3].full,
    clipBundles.inPlaceRight[4].full,
    clipBundles.rmRight[4].full,
    clipBundles.inPlaceRight[5].full,
    clipBundles.rmRight[5].full,
    ...(clipBundles.inPlaceRight[6] ? [clipBundles.inPlaceRight[6].full, clipBundles.inPlaceRight[6].upper] : []),
    ...(clipBundles.rmRight[6] ? [clipBundles.rmRight[6].full] : []),
    ...(clipBundles.inPlaceRight[7] ? [clipBundles.inPlaceRight[7].full] : []),
    ...(clipBundles.rmRight[7] ? [clipBundles.rmRight[7].full] : []),
    ...(clipBundles.inPlaceRight[9] ? [clipBundles.inPlaceRight[9].full] : []),
    ...(clipBundles.rmRight[9] ? [clipBundles.rmRight[9].full] : []),
  ];
  exportGLB(allClips, `${activeChar.name}_MagicPack_All.glb`);
});

function syncViewportSize() {
  const { w, h } = getViewSize();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', syncViewportSize);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(syncViewportSize).observe(viewportWrap);
}

function updateArcaneVFX(tNorm, spec) {
  if(vfxEnabled && activeChar)updateSpells(maskMode==='full'?spec:{...spec,origin:null},tNorm,activeChar);
}

// Init: play DEXoART intro (unless deep-linked), register PWA SW, and load Ch36_Character.glb
async function init() {
  const startupParams = new URLSearchParams(location.search);
  const skipIntro = startupParams.has('spell') || startupParams.get('skipIntro') === '1';
  if (!skipIntro && typeof window !== 'undefined' && !window.__dexoIntroPlayed && window.DexoIntro && typeof window.DexoIntro.play === 'function') {
    window.__dexoIntroPlayed = true;
    window.DexoIntro.play({});
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW registration failed:', err));
  }

  renderAssetCards();
  renderBiomeButtons();
  updateAssetParamUI();

  // Preload all 5 Arcane/LoL hand-painted textures in background & refresh if already viewing Assets
  preloadArcaneTextures().then(() => {
    if (studioMode === 'assets') {
      rebuildActiveAsset(false);
    }
  });

  characters.mage = enrichCharacterDescriptor(createStylizedCharacter());
  try {
    characters.ch36 = await loadCh36Character('./assets/Ch36_Character.glb');
    activateCharacter('ch36');
  } catch (err) {
    console.error('Ch36 GLB load failed, falling back to Stylized Mage:', err);
    rigMetaEl.textContent = 'Ch36 failed, using Stylized Mage';
    activateCharacter('mage');
  }

  // Share a reproducible studio view, e.g. ?spell=09&frame=49.
  // Leave the normal startup and transport untouched without a valid spell.
  const params = new URLSearchParams(location.search);
  const number = Number(params.get('spell'));
  const bundle = getCurrentBundle();
  if (Number.isInteger(number) && number >= 1 && number <= bundle.length) {
    selectSpell(number - 1);
    spellListEl.children[number - 1]?.scrollIntoView({ block: 'nearest' });
    const frame = params.get('frame');
    if (frame !== null && /^\d+$/.test(frame)) {
      setTimeRatio(Number(frame) / Math.round(primaryAction.getClip().duration * 30));
    }
  }
}

init();

// Expose debug/automation API
window.__STUDIO__ = {
  version: STUDIO_VERSION,
  setMode: setStudioMode,
  selectAsset,
  setAssetParams: (partial = {}) => {
    Object.assign(assetParams, partial);
    renderBiomeButtons();
    rebuildActiveAsset(false);
  },
  getAssetStats: () => activeAssetResult?.stats || null,
  selectSpell,
  setCameraPreset,
  setCharacter: (k) => characters[k] && activateCharacter(k),
  setMaskMode: (m) => {
    maskMode = m;
    selectSpell(activeIndex, true);
  },
  setStaffHand: (h) => {
    staffHand = h;
    if (activeChar) attachStaffToCharacter(activeChar);
    renderSpellCards();
    selectSpell(activeIndex, true);
  },
  setBookHand: (h) => {
    bookHand = h;
    if (activeChar) {
      attachBookToCharacter(activeChar);
      clipBundles = buildClipBundlesForCharacter(activeChar);
    }
    renderSpellCards();
    selectSpell(activeIndex, true);
  },
  setRootMotion: (flag) => {
    useRootMotion = !!flag;
    selectSpell(activeIndex, true);
  },
  getOffsets: () => ({ ...limbOffsets }),
  setOffsets: (partial = {}) => {
    for (const [k, v] of Object.entries(partial)) {
      if (k in limbOffsets && Number.isFinite(v)) limbOffsets[k] = v;
    }
    applyOffsetsAndRebake(true);
  },
  setTimeRatio,
  openHelp: openHelpModal,
  closeHelp: closeHelpModal,
};

const clock = new THREE.Clock();
let prevHipsZ = 0;
let virtualTravelZ = 0;
const GRID_CELL = 12 / 36; // matches GridHelper(12, 36)

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (studioMode === 'assets') {
    if (assetSpin) {
      assetContainer.rotation.y += dt * 0.42;
    }
    if (activeAssetResult) {
      const t = performance.now() * 0.0022;
      activeAssetResult.group.traverse((obj) => {
        if (obj.userData && typeof obj.userData.floatBaseY === 'number') {
          obj.position.y = obj.userData.floatBaseY + Math.sin(t) * 0.09;
          obj.rotation.y += dt * 0.85;
        }
      });
    }
  } else if (mixer && primaryAction && activeChar) {
    const clip = primaryAction.getClip();
    if (isPlaying) {
      mixer.update(dt * playbackSpeed);
      if(!loopEnabled && primaryAction.paused){isPlaying=false;updateUI();}
    }

    const tNorm = THREE.MathUtils.clamp(primaryAction.time / clip.duration, 0, 1);
    scrubber.value = tNorm.toFixed(3);

    const totalFrames = Math.round(clip.duration * 30);
    const curFrame = Math.round(tNorm * totalFrames);
    timeReadout.textContent = `${primaryAction.time.toFixed(2)}s / ${clip.duration.toFixed(2)}s · Frame ${curFrame} / ${totalFrames}`;

    const spec = getCurrentBundle()[activeIndex].spec;
    let phase = maskMode === 'combo' ? 'Combo: Walk Legs + Upper Cast' : maskMode === 'upper' ? 'Upper-Body Mask Only' : 'Ready / Stride';
    if (maskMode === 'full') {
      if (spec.isDeath) {
        if (tNorm < 0.22) phase = 'Impact Recoil!';
        else if (tNorm < 0.72) phase = 'Collapsing...';
        else phase = 'Fallen (KO)';
      } else if (spec.isJump) {
        if (curFrame < 10) phase = 'Anticipation';
        else if (curFrame < 14) phase = 'Takeoff';
        else if (curFrame < 22) phase = 'Apex (Mid-Air)';
        else if (curFrame < 26) phase = 'Descent';
        else if (curFrame < 30) phase = 'Landing';
        else phase = 'Recover';
      } else if (spec.isSprint) phase = 'Stylized Sprint!';
      else if (spec.isWalk) phase = spec.hasStaff ? 'Staff Walk Stride' : 'Stylized Walk Cycle';
      else if (spec.evalCast) {
        const beat=tNorm*spec.frames-spec.release;
        if(Math.abs(beat)<=1)phase='Release';
        else if(spec.id==='Magic_09_SolarAegis' && beat>1 && beat<28)
          phase=Math.abs(beat-14)<=2?'Ward impact':'Guard';
        else if(beat>1 && tNorm<.94)phase='Follow-through';
        else if(beat<0 && tNorm>.06)phase='Gather';
      }
    }
    poseReadout.textContent = phase;

    // Treadmill Root Motion preview: keep character, lights, shadows, and OrbitControls centered at Z=0
    // while scrolling the floor grid smoothly under the feet so Root Motion loops NEVER lose the camera!
    // (Exported GLB clips remain untouched with true forward Hips.position displacement.)
    activeChar.group.position.z = 0;
    activeChar.group.updateMatrixWorld(true);
    const curHipsZ = activeChar.boneMap.Hips.matrixWorld.elements[14];
    const hipsRestWorldZ = activeChar.restWorldPos.Hips ? activeChar.restWorldPos.Hips.z : 0;
    const rmDispZ = curHipsZ - hipsRestWorldZ;

    if (useRootMotion && maskMode !== 'upper') {
      const dz = rmDispZ - prevHipsZ;
      if (isPlaying) {
        if (dz >= -0.35) {
          virtualTravelZ += dz;
        }
        // On loop wrap (dz < -0.35), virtualTravelZ simply stays accumulated without snapping the floor!
      } else {
        // When scrubbing manually, reflect exact displacement
        virtualTravelZ = rmDispZ;
      }
      prevHipsZ = rmDispZ;
      activeChar.group.position.z = -rmDispZ;
      activeChar.group.updateMatrixWorld(true);
      const wrapped = ((virtualTravelZ % GRID_CELL) + GRID_CELL) % GRID_CELL;
      grid.position.z = -wrapped;
    } else {
      activeChar.group.position.z = 0;
      grid.position.z = 0;
      prevHipsZ = 0;
      virtualTravelZ = 0;
    }

    updateArcaneVFX(tNorm, spec);
  }

  controls.update();
  renderer.render(scene, camera);
}
animate();
