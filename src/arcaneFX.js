import * as T from 'three';

const tau=2*Math.PI;
const v=(...args)=>new T.Vector3(...args);
const clamp=x=>T.MathUtils.clamp(x,0,1);
const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
const UP=v(0,1,0);

// Geometry-independent spell cues. Time is measured in authored frames, not wall
// time. Seeking, reverse scrubbing and the Blender presentation use the same poses.
export function spellFrame(spec,frame,anchors) {
  const out=[];
  if(!spec.evalCast)return out;
  const fire=spec.id.includes('Fireball'), nova=spec.id.includes('Nova'), tome=!!spec.hasBook;
  const tint=spec.vfxColor, hot=fire?'#fff39c':nova?'#ffd9ff':tome?'#dcff9d':'#c3fcff';
  const dt=frame-spec.release;
  function put(id,shape,p,scale,q,color,alpha=1){
    if(alpha<.005 || scale.lengthSq()<1e-8)return;
    out.push({id,shape,p:p.toArray(),s:scale.toArray(),q:q.toArray(),color,alpha:clamp(alpha)});
  }
  const rot=(x,y,z)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));
  function shard(id,p,dir,width,len,color,alpha){
    put(id,'diamond',p,v(width,len,width),new T.Quaternion().setFromUnitVectors(UP,dir.clone().normalize()),color,alpha);
  }
  if(spec.id==='Magic_09_SolarAegis'){
    // A held ward needs the current wrist even after release. Each layer has
    // independent timing, but shares a single tilted plane and stable IDs.
    const build=smooth(6,29,frame), fade=1-smooth(62,76,frame);
    if(build*fade<.001)return [];
    const open=smooth(29,37,frame), overshoot=Math.exp(-.075*(dt-2)**2);
    const hit=frame-49, pulse=Math.exp(-.25*hit*hit);
    const power=build*fade;
    const c=anchors.Left.clone().add(v(0,.086,.235));
    const q0=new T.Quaternion().setFromEuler(new T.Euler(-.06,-.31,0,'YXZ'));
    const at=(a,r,z=0)=>v(r*Math.cos(a),r*Math.sin(a),z).applyQuaternion(q0).add(c);
    const turn=a=>q0.clone().multiply(new T.Quaternion().setFromAxisAngle(v(0,0,1),a));
    const spin=.024*frame+.51*open-.32*smooth(49,60,frame);
    const R=(.105+.344*open+.041*overshoot+.036*pulse)*power;
    const sun='#ffe288', ivory='#fff4c2', amber='#ff7718';
    const ring=(id,r,z,col,angle=0,kind='ring',alpha=1)=>
      put(id,kind,at(0,0,z),v(r,r,r),turn(angle),col,alpha*power);
    ring('Sol rim',R,0,sun);
    ring('Sol rim inside',R*.935,.002,amber);
    ring('Sol dial',R*.69,.006,tint,-spin,'arc',.85);
    ring('Sol counterdial',R*.735,.009,sun,-spin+Math.PI,'arc',.82);
    ring('Sol iris',R*.268,.014,ivory);
    ring('Sol iris inside',R*.206,.014,tint);
    // Eight intersecting lens-shaped petals and a compass rose.
    for(let i=0;i<8;i++){
      const a=spin+tau*i/8;
      put('Sol petal '+i,'ring',at(a,.495*R,.009),v(.405*R,.154*R,.58*R),turn(a),i%2?tint:sun,power*.94);
      const dir=v(Math.cos(a),Math.sin(a),0).applyQuaternion(q0);
      shard('Sol ray '+i,at(a,R*1.03,.012),dir,.037*R,(i%2?.089:.184)*R,i%2?tint:ivory,power);
      shard('Sol compass '+i,at(a,.182*R,.032),dir,.047*R,(i%2?.118:.276)*R,i%2?amber:sun,power);
    }
    const size=.032*power*(1+.45*overshoot+.75*pulse);
    put('Sol heart','core',at(0,0,.044),v(size,size,size),turn(spin),ivory,power);
    put('Sol halo','glow',at(0,0,.056),v(1,1,1).multiplyScalar(.49*power),turn(0),tint,power);
    put('Sol light','light',at(0,0,-.05),v(1,1,1),turn(0),tint,power*(.23+.46*overshoot+.29*pulse));
    // Incoming lance meets the shield at 49. The elbow gives way two frames later.
    if(hit>=-8 && hit<=1){
      const flying=smooth(-8,-5,hit)*(1-smooth(-.3,1,hit));
      const axis=v(.48,.19,1).normalize();
      const p=at(0,0,.048).addScaledVector(axis,Math.max(0,-hit)*.169);
      for(let j=0;j<3;j++){
        const w=[.035,.016,.006][j], len=[.146,.21,.23][j];
        shard('Sol lance '+j,p.clone().addScaledVector(axis,len+.18*j),axis,w*flying,len*flying,j===0?ivory:j===1?tint:amber,flying);
      }
    }
    if(pulse>.008)for(let i=0;i<4;i++){
      const a=i*tau/4+.37;
      const dir=v(Math.cos(a),Math.sin(a),0).applyQuaternion(q0);
      const len=pulse*(i%2?.185:.26);
      shard('Sol flash '+i,at(a,len,.086),dir,.032*pulse,len,ivory,pulse);
    }
    const wave=smooth(-1,11,hit);
    ring('Sol impact',R*(.22+1.11*wave),.068,ivory,0,'ring',smooth(-2,0,hit)*(1-wave));
    for(let i=0;i<24;i++){
      const h=((i*7+3)%25)/25;
      const a=tau*i/24+spin*.7+h*.27;
      const u=clamp((hit-2*h)/(7+7*h));
      const dist=(1.03+.23*h)*R+.21*(1-build)+.32*(1-(1-u)**2);
      const p=at(a,dist,.03+h*.055+u*.16);
      p.y-=.13*u*u;
      const dir=v(-Math.sin(a)+u*Math.cos(a),Math.cos(a)+u*Math.sin(a),.12).applyQuaternion(q0);
      const width=(.003+.005*h)*power*(1-u);
      shard('Sol spark '+i,p,dir,width,width*(2+3*pulse+2*(1-open)),i%3?tint:ivory,power*(1-u));
    }
    return out;
  }
  const charge=smooth(spec.vfxPeakWindow[0]*spec.frames,spec.release-1,frame);
  const flash=Math.exp(-.32*dt*dt);
  const fade=1-smooth(1,nova?15:10,dt);
  const power=charge*fade;
  if(power<.001)return out;
  const travel=Math.max(0,dt);
  const anchor=anchors[spec.vfxHands[0]].clone();
  if(nova||fire)anchor.lerp(anchors.Right,.5);
  anchor.z+=fire ? .134:.145;
  anchor.y+=fire ? .045:.037;
  if(nova)anchor.y-=.03;
  const origin=anchor.clone();
  if(dt>0 && anchors.release)origin.copy(anchors.release);
  const center=origin.clone();
  if(!nova){
    center.z+=travel*(fire ? .138:tome ? .126:.23);
    center.y+=travel*(fire ? .026:.012);
  }
  const radius=(fire ? .102:nova ? .058:tome ? .043:.052)*power*(1+.045*Math.sin(frame*1.17)+flash*.35);
  const vanish=nova?1-smooth(0,3,dt):1;
  put('Seed','core',center,v(radius,radius,radius*(fire||nova?1:1+travel*.65)),rot(0,0,frame*.13),hot,vanish);
  put('Corona','glow',center,v(1,1,1).multiplyScalar(radius*8),rot(0,0,0),tint,.86*vanish);
  put('Cast light','light',origin,v(1,1,1),rot(0,0,0),tint,power*.46+flash*.53);
  // Counter-rotating filaments around the compressed spell.
  for(let i=0;i<3;i++){
    const r=radius*(1.22+i*.41);
    put('Orbit '+i,'arc',center,v(r,r,r),rot(i*1.02+.26,frame*.104+i*.83,frame*(i===1?-.22:.18)),i===1?hot:tint,.89*vanish);
  }
  if(fire)for(let i=0;i<9;i++){
    const a=frame*.32+tau*i/9;
    const dir=v(Math.cos(a)*.28,.45+Math.sin(a)*.31,-.24-.25*travel).normalize();
    const p=center.clone().add(v(Math.cos(a)*radius*.84,Math.sin(a)*radius*.76,0));
    const len=radius*(.86+.25*Math.sin(i*9+frame*.74)+travel*.23);
    shard('Flare '+i,p.addScaledVector(dir,len*.5),dir,radius*.32,len,i%3?tint:hot,power);
  }
  // An engraved ward. Tome has a persistent seal, Nova radiates along the floor.
  const glyph=power*(tome ? .265:nova ? .235:.146)+.064*flash;
  const plane=nova?Math.PI/2:0;
  const seal=origin.clone();
  if(nova)seal.y=.022;
  if(tome && dt<0)seal.y+=.038;
  const r=glyph+(nova ? .102:.027)*travel;
  const ringQ=rot(plane,0,frame*.055);
  if(!fire)for(let i=0;i<2;i++){
    const size=r*(i ? .84:1);
    put('Seal '+i,'ring',seal,v(size,size,size),ringQ,i?hot:tint,power*(i ? .68:.92));
  }
  if(tome||nova) {
    for(let i=0;i<2;i++){
      const size=r*.84;
      put('Rune '+i,'triangle',seal,v(size,size,size),rot(plane,0,-.041*frame+i*Math.PI),tint,.8*power);
    }
  }
  if(!fire)for(let i=0;i<12;i++){
    const a=frame*.055+tau*i/12;
    const radial=v(Math.cos(a),Math.sin(a),0).applyAxisAngle(v(1,0,0),plane);
    shard('Mark '+i,seal.clone().addScaledVector(radial,1.08*r),radial,.017*r,(i%3 ? .041:.125)*r,i%3?tint:hot,power);
  }
  // Charged motes converge, then fan out with staggered lifetimes.
  for(let i=0;i<28;i++){
    const h=((i*17+3)%29)/29, a=i*2.399963+(dt<0?dt*.095:0);
    const dir=v(Math.cos(a),Math.sin(a),2*h-1).normalize();
    const u=clamp(travel/(6+9*h));
    const dist=dt<0?(.075+.33*(1-charge)+.115*h):.075+.115*h+(1-(1-u)**2)*(nova?1.12:.45);
    const p=origin.clone().addScaledVector(dir,dist);
    if(dt>=0){p.y-=u*u*.18;p.z+=nova?0:u*(fire ? .65:.47);}
    const size=(.003+.006*h)*power*(1-u);
    shard('Spark '+i,p,dir,size,size*(1.8+flash*4+5*u),i%4?tint:hot,power*(1-u));
  }
  if(nova)for(const side of ['Left','Right']){
    const size=(.028+.032*flash)*power*smooth(-9,-2,dt);
    const p=anchors[side].clone().add(v(side==='Left' ? .105:-.105,.026,.067));
    put('Star '+side,'core',p,v(size,size,size),rot(0,0,frame*.1),hot,power);
    put('Halo '+side,'glow',p,v(size,size,size).multiplyScalar(9),rot(0,0,0),tint,power);
  }
  return out;
}

export function createMagicFX(group){
  const ring=(radius,arc=tau,segments=72)=>new T.TorusGeometry(1,radius,5,segments,arc);
  const shapes={ring:ring(.011),arc:ring(.029,tau*.72),triangle:ring(.012,tau,3),
    diamond:new T.OctahedronGeometry(1),core:new T.IcosahedronGeometry(1,1)};
  const pixels=new Uint8Array(64*64*4);
  for(let i=0;i<4096;i++){
    const d=Math.hypot((i%64)-31.5,Math.floor(i/64)-31.5)/32;
    pixels.set([255,255,255,Math.round(255*Math.max(0,1-d)**2.7)],4*i);
  }
  const glow=new T.DataTexture(pixels,64,64);
  glow.magFilter=T.LinearFilter;
  glow.needsUpdate=true;
  const pool=new Map();
  return (spec,ratio,ch)=>{
    for(const obj of pool.values())obj.visible=false;
    const anchors={};
    for(const side of ['Left','Right'])anchors[side]=v().setFromMatrixPosition(ch.boneMap[side+'Hand'].matrixWorld);
    if(spec.origin)anchors.release=spec.origin.clone().applyMatrix4(ch.group.matrixWorld);
    for(const part of spellFrame(spec,ratio*spec.frames,anchors)){
      let obj=pool.get(part.id);
      if(!obj){
        const params={transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false};
        obj=part.shape==='light'?new T.PointLight(0xffffff,0,1.7):
          part.shape==='glow'?new T.Sprite(new T.SpriteMaterial({...params,map:glow})):
          new T.Mesh(shapes[part.shape],new T.MeshBasicMaterial(params));
        obj.name=part.id;
        group.add(obj);
        pool.set(part.id,obj);
      }
      obj.visible=true;
      obj.position.fromArray(part.p);
      obj.quaternion.fromArray(part.q);
      obj.scale.fromArray(part.s);
      if(obj.isLight){
        obj.color.set(part.color);obj.intensity=part.alpha*1.62;
      }else{
        obj.material.color.set(part.color);
        obj.material.opacity=part.alpha;
      }
    }
  };
}
