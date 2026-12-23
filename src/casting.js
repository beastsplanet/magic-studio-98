// Choreography in 30 fps frames. All positions are in metres, Y up, +Z forward.
// Channels use their own clocks so eyes, ribcage, wrists and fingertips do not hit together.
const guardL = [.28,1.26,.36], guardR = [-.28,1.18,.24];
const ready = [.01,-.082,0, -.19,.04,.08,0];
const bolt = {
  id:'Magic_01_ArcaneBolt', label:'01 · Arcane Bolt', subtitle:'Wind-up, wrist flick, and recoil',
  frames:36, release:15, vfxColor:'#39deff', vfxHands:['Right'], vfxPeakWindow:[.09,.73],
  // lateral, sink, drive, pelvis yaw, chest yaw, lean, bank
  body:[[0,...ready],[6,-.032,-.12,-.045,-.38,-.29,.12,.08],
    [9,-.055,-.155,-.065,-.49,-.54,.12,.105],[12,.004,-.11,.025,-.03,-.21,.17,.04],
    [15,.085,-.136,.16,.31,.565,.31,-.128],[18,.059,-.159,.126,.22,.426,.21,-.087],
    [23,.028,-.096,.04,.07,.17,.115,-.04],[36,...ready]],
  left:[[0,...guardL],[8,.19,1.37,.415],[11,.27,1.35,.355],[13,.36,1.24,.27],[16,.415,1.15,.165],
    [20,.385,1.118,.163],[28,.32,1.19,.28],[36,...guardL]],
  right:[[0,...guardR],[5,-.35,1.234,.163],[9,-.426,1.365,.072],
    [11,-.408,1.426,.183],[13,-.30,1.46,.453],[15,-.135,1.455,.754],
    [17,-.135,1.48,.696],[20,-.192,1.405,.485],[25,-.234,1.325,.43],[36,...guardR]],
  shape:[[0,0,0],[8,1,0],[11,.96,0],[15,0,1],[17,0,.93],[23,0,.43],[36,0,0]],
};
const fire = {
  id:'Magic_02_FireballThrow', label:'02 · Fireball Throw',subtitle:'Molten core charge and two-handed throw',
  frames:59, release:30, vfxColor:'#ff6b22', vfxHands:['Left','Right'],vfxPeakWindow:[.06,.78],
  body:[[0,...ready],[9,.013,-.106,.02,-.1,-.12,.14,.01],[17,-.065,-.16,-.036,-.38,-.55,.19,.12],
    [22,-.076,-.182,-.056,-.46,-.63,.18,.13],[26,.013,-.116,.035,-.08,-.28,.116,.08],
    [30,.037,-.121,.126,.116,.08,.28,-.056],[34,.04,-.123,.067,.12,.13,.14,-.037],
    [42,.021,-.11,.03,.046,.09,.10,0],[59,...ready]],
  left:[[0,...guardL],[9,.126,1.33,.391],[17,.06,1.21,.34],[22,.04,1.19,.33],
    [26,.06,1.26,.41],[30,.191,1.369,.642],[33,.208,1.47,.582],[38,.247,1.335,.447],
    [48,.286,1.211,.395],[59,...guardL]],
  right:[[0,...guardR],[9,-.145,1.18,.345],[17,-.25,1.09,.26],[22,-.28,1.07,.24],
    [25,-.26,1.15,.31],[30,-.149,1.265,.658],[33,-.176,1.438,.586],[39,-.219,1.32,.427],
    [50,-.34,1.12,.28],[59,...guardR]],
  shape:[[0,0,0],[10,.53,0],[21,1,0],[25,.82,.05],[30,0,1],[34,0,.92],[42,0,.28],[59,0,0]],
};
const nova = {
  id:'Magic_03_ArcaneNova',label:'03 · Arcane Nova',subtitle:'Compress, leap, and shockwave burst',
  frames:63,release:30,vfxColor:'#b77aff',vfxHands:['Left','Right'],vfxPeakWindow:[.09,.8],
  body:[[0,...ready],[8,.013,-.105,0,-.08,-.12,.14,.038],[17,0,-.235,-.05,-.16,-.265,.385,.066],
    [20,-.01,-.253,-.055,-.165,-.22,.37,.06],[23,0,-.064,-.008,-.06,-.13,.14,.03],
    [29,0,.136,.021,.05,.11,-.168,-.06],[35,.011,-.038,.052,.098,.184,.076,-.04],
    [39,.029,-.24,.032,.066,.12,.357,-.104],[43,.014,-.195,.017,.024,.065,.25,-.04],
    [53,.009,-.092,0,-.112,.012,.075,.026],[63,...ready]],
  left:[[0,...guardL],[9,.395,1.215,.32],[17,.085,1.12,.365],[21,.065,1.15,.375],
    [24,.193,1.431,.392],[27,.505,1.655,.294],[30,.649,1.70,.167],[34,.612,1.463,.16],
    [40,.54,1.04,.22],[45,.45,1.12,.296],[53,.353,1.324,.36],[63,...guardL]],
  right:[[0,...guardR],[8,-.4,1.107,.249],[17,-.085,.97,.315],[21,-.065,1.00,.345],
    [24,-.191,1.24,.404],[28,-.536,1.535,.263],[30,-.649,1.64,.13],[34,-.6,1.33,.12],
    [40,-.50,1.02,.20],[46,-.40,1.09,.25],[54,-.342,1.234,.316],[63,...guardR]],
  shape:[[0,0,0],[13,.58,0],[21,1,0],[24,.85,.05],[29,0,1],[34,0,.92],[40,.15,.22],[50,0,.10],[63,0,0]],
};
const tome = {
  id:'Magic_07_TomeCast',label:'07 · Tome Cast',subtitle:'Rune reading and sigil projection',hasBook:true,
  frames:54,release:30,vfxColor:'#51ffd0',vfxPeakWindow:[.13,.82],
  body:[[0,...ready],[11,.02,-.1,0,-.18,.19,.15,-.06],[18,.018,-.115,.006,-.18,.18,.12,-.04],
    [23,-.032,-.13,-.03,-.34,-.28,.056,.055],[30,.041,-.095,.071,.147,.219,.179,-.05],
    [34,.033,-.111,.05,.111,.145,.12,-.038],[44,.022,-.096,.016,-.025,.095,.086,-.02],[54,...ready]],
  left:[[0,.219,1.201,.33],[13,.195,1.259,.37],[22,.24,1.20,.33],[30,.287,1.178,.32],
    [37,.245,1.21,.35],[54,.219,1.201,.33]],
  right:[[0,-.181,1.306,.369],[9,-.05,1.38,.42],[14,.06,1.41,.45],[18,-.08,1.44,.42],
    [23,-.33,1.36,.26],[26,-.34,1.34,.39],[30,-.31,1.36,.57],
    [34,-.255,1.427,.493],[42,-.084,1.423,.456],[54,-.181,1.306,.369]],
  shape:[[0,0,0],[14,.43,.13],[23,.94,0],[26,.78,.08],[30,0,1],[34,0,.8],[42,0,.26],[54,0,0]],
};

// Solar Aegis: trace, plant, open, absorb an impact, then let the ward fold.
const aegis = {
  id:'Magic_09_SolarAegis',label:'09 · Solar Aegis',subtitle:'Solar ward · trace, impact, and fold',
  frames:84,release:36,vfxColor:'#ff982d',vfxHands:['Left'],vfxPeakWindow:[.08,.87],
  body:[[0,...ready],[9,-.047,-.128,-.046,-.06,.22,.21,.08],
    [18,-.075,-.17,-.079,.115,.39,.295,.154],[24,-.063,-.126,-.063,.09,.279,.09,.12],
    [29,-.042,-.099,-.059,-.12,.025,-.04,.082],[32,.014,-.132,.003,-.32,-.22,.04,-.026],
    [36,.09,-.191,.12,-.56,-.68,.22,-.15],[40,.084,-.174,.105,-.52,-.61,.14,-.12],
    [47,.076,-.155,.096,-.48,-.59,.13,-.11],[51,.005,-.224,.026,-.355,-.45,.03,-.014],
    [56,.072,-.172,.092,-.54,-.635,.159,-.13],[63,.058,-.15,.079,-.47,-.56,.12,-.09],
    [71,-.009,-.092,.014,-.26,-.32,.075,.05],[84,...ready]],
  left:[[0,...guardL],[9,.132,1.14,.36],[17,-.068,1.09,.384],[21,-.104,1.273,.405],
    [26,.04,1.521,.392],[30,.225,1.517,.339],[33,.317,1.407,.477],
    [36,.32,1.313,.774],[40,.313,1.341,.724],[47,.306,1.342,.725],
    [51,.296,1.245,.505],[56,.337,1.335,.747],[63,.341,1.35,.714],
    [70,.462,1.283,.47],[76,.41,1.164,.343],[84,...guardL]],
  right:[[0,...guardR],[9,-.356,1.409,.34],[16,-.234,1.443,.42],[21,-.236,1.50,.436],
    [27,-.416,1.352,.255],[31,-.46,1.186,.163],[38,-.625,1.036,-.104],
    [42,-.57,.984,-.108],[47,-.516,1.011,-.069],[52,-.64,1.156,-.04],
    [59,-.54,1.046,-.064],[69,-.373,1.134,.063],[77,-.251,1.243,.265],[84,...guardR]],
  shape:[[0,0,0],[12,.64,.04],[21,.46,.28],[29,1,0],[32,.82,.22],
    [36,0,1],[47,0,.94],[51,.21,.72],[56,0,1],[64,0,.89],[73,.35,.08],[84,0,0]],
};

// Shape-preserving Hermite tangents. No overshoot on planted or held keys.
function curve(keys,t) {
  const end=keys.length-1;
  if(t<=0)return keys[0].slice(1);
  if(t>=keys[end][0])return keys[end].slice(1);
  const i=keys.findIndex(k=>k[0]>=t)-1;
  const a=keys[i], b=keys[i+1], span=b[0]-a[0], u=(t-a[0])/span;
  return a.slice(1).map((v,c)=>{
    const col=c+1;
    const slope=j=>(keys[j+1][col]-keys[j][col])/(keys[j+1][0]-keys[j][0]);
    const tangent=j=>{
      if(!j||j===end)return 0;
      const p=slope(j-1),q=slope(j);
      return p*q>0?2*p*q/(p+q):0;
    };
    return v+(b[col]-v)*u*u*(3-2*u)+span*u*(1-u)*((1-u)*tangent(i)-u*tangent(i+1));
  });
}
function frame(d,t,rm,mirror){
  const f=t*d.frames;
  const [x,y,z,hip,chest,pitch,roll]=curve(d.body,f);
  const [load,open]=curve(d.shape,f);
  const [grip,flash]=curve(d.shape,f-.7*Math.sin(Math.PI*t));
  const read=d===tome?curve([[0,0],[12,1],[16,.95],[23,0],[54,0]],f)[0]:0;
  const sky=d===nova;
  const push=d===fire;
  const ju=sky && f>22 && f<36 ? (f-22)/14 : 0;
  const jump=ju ? Math.pow(Math.sin(Math.PI*ju), 1.45) : 0;
  const step=(rm?1:0)*(sky ? .19:d===bolt ? .105:.135);
  const travel=step*curve([[0,0],[sky?23:d.release-8,0],[sky?35:d.release+3,1],[d.frames,1]],f)[0];
  const state={
    hipsOffset:[x,y,z+travel],hipsRot:[pitch*.62,hip,roll*.58],
    spineRot:[pitch*.76,hip*.53+chest*.47,roll*.72],
    spine1Rot:[pitch*.91,hip*.23+chest*.77,roll*.94],spine2Rot:[pitch,chest,roll],
    neckRot:[pitch*.4+read*.32,chest*.35+read*.22,roll*.38],
    headRot:[-.058+load*.1-open*.046+read*.45,.055+read*.28+chest*.083,-.02+roll*.37],
  };
  for(const s of [1,-1]){
    const left=s===1, book=left&&d===tome, guide=left&&d===bolt;
    const p=(mirror?!left:left)?'l':'r';
    const pos=curve(left?d.left:d.right,f);
    pos[2]+=travel;
    const counter=d===aegis&&!left;
    const strength=guide||counter?0:open;
    const dir=book?[-.08,.22+read*.06,.97]:
      [s*(-.2+strength*(sky?1.12:.17)-load*(sky ? .19:0)),.265+strength*(sky ? .035:.56)+(guide ? .13-.55*open:0),1-.49*strength];
    const cradle=push?load:0;
    const palm=book?[-.15,.96,-.24]:
      [-s*(.87-strength*(sky ? .62:.72)-cradle*.08), -.39+strength*(sky ? .25:.12)-s*cradle*.36,.34+.63*strength-cradle*.12];
    state[p+'HandPos']=pos;
    state[p+'HandDir']=dir;
    state[p+'PalmNorm']=palm;
    state[p+'Curl']=book ? .18:guide ? .39+.31*flash:.412+.305*grip-.368*flash;
    state[p+'Splay']=book ? .19:guide ? .42:.43-.23*grip+.67*flash;
    if(d===aegis){
      if(left){
        dir[1]+=.31*open;
        dir[2]-=.33*open;
        palm[1]+=.21*open;
      }else{
        dir[0]-=1.04*open;
        dir[1]-=.53*open;
        dir[2]-=.62*open;
        palm[0]-=.62*open;
        palm[1]-=.55*open;
        // Lead the counterarm with the wrist, letting the fingers trail on the push.
        state.rSwingLimit=.92-.69*open;
        state.rCurl=.412+.29*grip-.244*flash;
        state.rSplay=.43+.19*flash;
      }
    }
    if(mirror)for(const a of [pos,dir,palm])a[0]*=-1;
    const start=d.release+(left?-9:3), end=start+(left?8:9);
    const u=Math.max(0,Math.min(1,(f-start)/(end-start)));
    const recovery=Math.max(0,Math.min(1,(f-d.release-(d===aegis?28:7))/9));
    const lunge=d===aegis ? .179:d===bolt ? .141:push ? .082:0;
    const stepLift=Math.sin(Math.PI*u)**2*(left ? (lunge||step ? .065 : 0) : step ? .055 : 0);
    const lift=sky?jump*(left ? .194:.236):
      stepLift
      +(left&&lunge ? .049*Math.sin(Math.PI*recovery)**2:0);
    const stride=sky?travel:step*u*u*(3-2*u)
       +(left?lunge*(u*u*(3-2*u)-recovery*recovery*(3-2*recovery)):0);
    const recPitch=left&&lunge ? -.09*Math.sin(Math.PI*recovery) : 0;
    state[p+'FootOff']=[(mirror?-1:1)*s*.038,lift,s*.113+stride];
    state[p+'FootPitch']=sky?jump*(left ? .23:.41):stepLift*1.15*Math.sin(2*Math.PI*u)+recPitch;
    state[p+'FootYaw']=(mirror?-1:1)*s*.18;
  }
  if(mirror){
    state.hipsOffset[0]*=-1;
    for(const k of ['hipsRot','spineRot','spine1Rot','spine2Rot','neckRot','headRot']){
      state[k][1]*=-1; state[k][2]*=-1;
    }
  }
  return state;
}
export function casts(bookHand){
  return [bolt,fire,nova,tome,aegis].map(d=>{
    const mirror=d.hasBook && bookHand==='Right';
    return {...d,id:d.hasBook?d.id+'_'+bookHand:d.id,
      duration:d.frames/30, bookHand:d.hasBook?bookHand:undefined,
      vfxHands:d.hasBook?[mirror?'Left':'Right']:d.vfxHands,
      evalCast:(t,rm)=>frame(d,t,rm,mirror)};
  });
}
