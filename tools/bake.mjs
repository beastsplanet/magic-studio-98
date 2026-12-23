import fs from 'node:fs';
import {resolve} from 'node:path';
import * as T from 'three';
import {loadCh36Character,enrichCharacterDescriptor} from '../src/characterLoader.js';
import {createStylizedCharacter} from '../src/skeleton.js';
import {buildAllAnimations} from '../src/animations.js';

// Read the local Ch36 GLB. Skip material decoding only in the headless retargeting pass.
const raw=fs.readFileSync('assets/Ch36_Character.glb');
const end=20+raw.readUInt32LE(12);
const doc=JSON.parse(raw.toString('utf8',20,end));
const bin=raw.subarray(end+8);
function glb(json,buffers){
  const str=Buffer.from(JSON.stringify(json));
  const txt=Buffer.concat([str,Buffer.alloc((4-str.length%4)%4,32)]);
  const len=buffers.reduce((n,b)=>n+b.length,0);
  const hdr=Buffer.alloc(20), body=Buffer.alloc(8);
  [0x46546c67,2,28+txt.length+len,txt.length,0x4e4f534a].forEach((v,i)=>hdr.writeUInt32LE(v,4*i));
  body.writeUInt32LE(len);body.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([hdr,txt,body,...buffers]);
}
const headless=structuredClone(doc);
headless.materials=headless.materials.map(()=>({}));
const meshEnd=Math.max(...headless.accessors.map(a=>headless.bufferViews[a.bufferView]).filter(Boolean).map(b=>(b.byteOffset||0)+b.byteLength));
headless.buffers[0].byteLength=Math.ceil(meshEnd/4)*4;
delete headless.images; delete headless.textures;
const model=glb(headless,[bin.subarray(0,headless.buffers[0].byteLength)]);
globalThis.ProgressEvent??=class {constructor(type,fields){Object.assign(this,fields)}};
globalThis.self=globalThis;
const ch=await loadCh36Character('data:model/gltf-binary;base64,'+model.toString('base64'));
const audit=process.argv.includes('--audit');
const output=process.argv.find(s=>s.endsWith('.glb'));
function measure(character,clip){
  const values=[];
  for(const t of clip.tracks){
    if(!t.name.endsWith('quaternion'))continue;
    const q=i=>new T.Quaternion().fromArray(t.values,i*4).normalize();
    let max=0,k=0;
    for(let i=1;i<t.times.length;i++){
      const n=q(i).angleTo(q(i-1))*180/Math.PI;
      if(n>max){max=n;k=i;}
    }
    values.push({id:t.name.split('.')[0],max,k,seam:q(0).angleTo(q(t.times.length-1))*180/Math.PI});
  }
  const mixer=new T.AnimationMixer(character.group);
  const a=mixer.clipAction(clip).setLoop(T.LoopOnce,1);a.clampWhenFinished=true;a.play();
  let min=10,max=0,last;
  for(const time of clip.tracks[0].times){
    mixer.setTime(Math.min(time,clip.duration-1e-6));character.group.updateMatrixWorld(true);
    const get=b=>new T.Vector3().setFromMatrixPosition(character.boneMap[b].matrixWorld);
    const hands=[get('LeftHand'),get('RightHand')];
    if(last)max=Math.max(max,...hands.map((p,i)=>p.distanceTo(last[i])));
    min=Math.min(min,get('LeftFoot').y,get('RightFoot').y);
    last=hands;
  }
  mixer.stopAllAction();
  values.sort((a,b)=>b.max-a.max);
  const peaks=values.slice(0,3).map(v=>v.id+':'+v.max.toFixed(1)+'@'+v.k).join(' ');
  console.log(clip.name,peaks,'seam',Math.max(...values.map(x=>x.seam)).toFixed(2),'hand cm/f',(100*max).toFixed(1),'ankle',min.toFixed(3));
}
if(audit)for(const c of [ch,enrichCharacterDescriptor(createStylizedCharacter())]){
  console.log(c.name);
  for(const n of ['Hips','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','LeftArm','LeftForeArm','LeftHand','LeftHandMiddle1','Head'])console.log(n,c.restWorldPos[n]?.toArray().map(x=>x.toFixed(3)).join(' '));
  for (const {full} of buildAllAnimations(c)) measure(c,full);
}

if(output){
  if(fs.existsSync(output))throw Error('Choose a new file name: '+output);
  const buffers=[bin];
  let offset=bin.length;
  function add(data,type,extra={}){
    const chunk=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    const index=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:chunk.length})-1;
    buffers.push(chunk);offset+=chunk.length;
    return doc.accessors.push({bufferView:index,componentType:5126,type,count:data.length/({SCALAR:1,VEC3:3,VEC4:4}[type]),...extra})-1;
  }
  doc.animations=[];
  for(const rootMotion of [false,true])for(const mirror of [false,true]){
    const all=buildAllAnimations(ch,{rootMotion,staffHand:mirror?'Left':'Right',bookHand:mirror?'Right':'Left'});
    for(const {full,spec} of all){
      if(mirror && !(spec.hasStaff||spec.hasBook))continue;
      const anim={name:full.name,channels:[],samplers:[]};
      const times=full.tracks[0].times;
      const input=add(times,'SCALAR',{min:[0],max:[times.at(-1)]});
      for(const tr of full.tracks){
        if(!tr.values.every(Number.isFinite))throw Error(tr.name);
        const [name,prop]=tr.name.split('.');
        const node=doc.nodes.findIndex(n=>n.name===name);
        if(node<0)throw Error(name);
        const rot=prop==='quaternion';
        const sampler=anim.samplers.push({input,output:add(tr.values,rot?'VEC4':'VEC3'),interpolation:'LINEAR'})-1;
        anim.channels.push({sampler,target:{node,path:rot?'rotation':'translation'}});
      }
      doc.animations.push(anim);
    }
  }
  doc.buffers[0].byteLength=offset;
  fs.writeFileSync(output,glb(doc,buffers));
  console.log('Saved',doc.animations.length,'clips to',resolve(output));
}

if(process.argv.includes('--check')||output) {
  const {createMagicFX,spellFrame}=await import('../src/arcaneFX.js');
  const {createArcaneBook}=await import('../src/characterLoader.js');
  const {default:assert}=await import('node:assert/strict');
  const fx=new T.Group(),update=createMagicFX(fx);
  const review={clips:[],frames:[],book:[]};
  const book=createArcaneBook();
  book.updateMatrixWorld(true);
  book.traverse(obj=>{
    if(!obj.isMesh)return;
    const g=obj.geometry.clone().applyMatrix4(obj.matrixWorld);
    review.book.push({verts:Array.from(g.attributes.position.array),idx:g.index?Array.from(g.index.array):null,
      color:'#'+obj.material.color.getHexString(),lit:obj.material.emissiveIntensity>1});
  });
  let count=0;
  const variants=process.argv.includes('--check')?[ch,enrichCharacterDescriptor(createStylizedCharacter())]:[ch];
  for(const rig of variants)for(const rm of [false,true])for(const alt of [false,true]){
    const all=buildAllAnimations(rig,{rootMotion:rm,staffHand:alt?'Left':'Right',bookHand:alt?'Right':'Left'});
    for(const {full,spec,upper,lower} of all){
      if(alt&&!spec.hasBook&&!spec.hasStaff)continue;
      assert(upper.tracks.length&&lower.tracks.length);
      const n=full.tracks[0].times.length;
      for(const tr of full.tracks){
        assert(tr.values.every(Number.isFinite));
        assert(Math.abs(tr.times.at(-1)-full.duration)<1e-5);
        if(tr.name.endsWith('quaternion')){
          const q=i=>new T.Quaternion().fromArray(tr.values,i*4);
          for(let j=1;j<n;j++){
            assert(Math.abs(q(j).length()-1)<1e-5);
            assert(q(j-1).angleTo(q(j))<Math.PI*.35,spec.id+' '+tr.name+' '+j);
          }
          if(!spec.isDeath)assert(q(0).angleTo(q(n-1))<.002);
        }
      }
      count++;
      if(!spec.evalCast)continue;
      const mixer=new T.AnimationMixer(rig.group);
      const a=mixer.clipAction(full).setLoop(T.LoopOnce,1);a.clampWhenFinished=true;a.play();
      const record=rig===ch&&!rm&&!alt;
      const block={name:spec.id,release:spec.release,frames:[]};
      for(let f=0;f<n;f++){
        mixer.setTime(Math.min(full.duration-1e-7,f/30));rig.group.updateMatrixWorld(true);
        const get=side=>new T.Vector3().setFromMatrixPosition(rig.boneMap[side+'Hand'].matrixWorld);
        const parts=spellFrame(spec,f,{Left:get('Left'),Right:get('Right'),release:spec.origin});
        update(spec,f/(n-1),rig);
        assert(parts.every(p=>[...p.q,...p.s,...p.p,p.alpha].every(Number.isFinite)));
        if(f===spec.release)assert(parts.length>30);
        if(spec.id==='Magic_09_SolarAegis'){
          // Don't inherit a projectile's ten-frame cutoff on a held shield.
          if(f>=29&&f<=62){
            const rim=parts.find(p=>p.id==='Sol rim');
            assert(rim && new T.Vector3(...rim.p).distanceTo(get('Left').add(new T.Vector3(0,.086,.235)))<1e-5);
          }
          if(f===49)assert(parts.some(p=>p.id==='Sol impact'));
          if(f===0||f===n-1)assert.equal(parts.length,0);
        }
        if(record){
          let grip=null;
          if(spec.hasBook){
            const name=spec.bookHand+'Hand';
            const hand=rig.boneMap[name];
            const delta=hand.getWorldQuaternion(new T.Quaternion()).multiply(rig.restWorldQ[name].clone().invert());
            const pos=get(spec.bookHand).add(new T.Vector3(.068,-.026,.005).applyQuaternion(delta));
            const q=delta.multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(0,-1,0),new T.Vector3(1,0,0))));
            grip={p:pos.toArray(),q:q.toArray()};
          }
          block.frames.push({parts,grip});
        }
      }
      if(record)review.clips.push(block);
      mixer.stopAllAction();
    }
  }
  if(output)fs.writeFileSync(output.slice(0,-4)+'.cues.json',JSON.stringify(review,(_,x)=>typeof x==='number'?Math.round(x*1e6)*1e-6:x));
  console.log(count,'full body clips checked, including both prop hands and travel modes');
}
