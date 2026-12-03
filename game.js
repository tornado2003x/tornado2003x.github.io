const T = THREE;
const scene = new T.Scene();
scene.background = new T.Color(0x9ca5a1);
scene.fog = new T.FogExp2(0x9ca5a1, .034);
const renderer = new T.WebGLRenderer({canvas: view, antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const camera = new T.PerspectiveCamera(67, 1, .035, 150);
camera.rotation.order = 'YXZ';
camera.position.set(-1.9,1.72,1.8);
scene.add(camera);
const sky = new T.HemisphereLight(0xd3dfeb,0x6d6b57,1.65);
scene.add(sky);
const sun = new T.DirectionalLight(0xfff0d7,1.25);
sun.position.set(-18,26,-12);
sun.castShadow = true;
Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,far:90});
sun.shadow.mapSize.set(2048,2048);
sun.shadow.normalBias=.035;
scene.add(sun);
const cloudDome=new T.Mesh(new T.SphereGeometry(110,24,16),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 skyDirection;
    void main(){skyDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec3 skyDirection;
    void main(){
      vec3 d=normalize(skyDirection);
      vec2 p=d.xz/max(.16,d.y+.30);
      float cloud=.50+.24*sin(p.x*3.0+p.y*2.0)+.17*sin(p.x*8.0-p.y*5.0)+.09*sin(p.y*18.0+p.x*11.0);
      vec3 grey=mix(vec3(.32,.36,.38),vec3(.68,.71,.70),smoothstep(.20,.78,cloud));
      gl_FragColor=vec4(mix(vec3(.61,.65,.63),grey,smoothstep(.02,.51,d.y)),1.0);
    }`
}));
cloudDome.frustumCulled=false;
cloudDome.renderOrder=-10;
scene.add(cloudDome);
const mats = new Map();
function weatheredMaterial(color){
  const material=new T.MeshStandardMaterial({color,roughness:.92,flatShading:true});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 surfacePoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nsurfacePoint=(modelMatrix*vec4(position,1.0)).xyz;'
    );
    shader.fragmentShader=`
varying vec3 surfacePoint;
float grainHash(vec3 p){
  p=fract(p*0.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float grain(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(
    mix(mix(grainHash(i),grainHash(i+vec3(1,0,0)),f.x),
        mix(grainHash(i+vec3(0,1,0)),grainHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(grainHash(i+vec3(0,0,1)),grainHash(i+vec3(1,0,1)),f.x),
        mix(grainHash(i+vec3(0,1,1)),grainHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`+shader.fragmentShader.replace('#include <color_fragment>',`
#include <color_fragment>
float wear=grain(surfacePoint*2.7)*0.46+grain(surfacePoint*13.0)*0.31+grain(surfacePoint*38.0)*0.23;
diffuseColor.rgb*=mix(0.39,1.45,wear);
`).replace('#include <normal_fragment_maps>',`
#include <normal_fragment_maps>
vec3 surfaceDx=dFdx(-vViewPosition),surfaceDy=dFdy(-vViewPosition);
vec3 tangentX=cross(surfaceDy,normal),tangentY=cross(normal,surfaceDx);
float area=dot(surfaceDx,tangentX);
float relief=wear*.045;
vec3 gradient=sign(area)*(dFdx(relief)*tangentX+dFdy(relief)*tangentY);
normal=normalize(max(abs(area),1e-8)*normal-gradient);
`);
  };
  return material;
}
function mesh(shape,color,x,y,z,parent=scene){
  if(!mats.has(color)) mats.set(color,parent===scene || !camera.getObjectById(parent.id) ? weatheredMaterial(color) : new T.MeshStandardMaterial({color,roughness:.57}));
  const m=new T.Mesh(shape,mats.get(color));
  m.position.set(x,y,z);parent.add(m);m.castShadow=m.receiveShadow=true;return m;
}
const cube=new T.BoxGeometry();
function box(x,y,z,w,h,d,color,parent){
  const m=mesh(cube,color,x,y,z,parent);m.scale.set(w,h,d);return m;
}
function pole(x,y,z,top,bottom,h,color,parent,n=8){
  return mesh(new T.CylinderGeometry(top,bottom,h,n),color,x,y,z,parent);
}
const obstacles=[];
const entrance={x:8.6,doors:[5.3,18.7],range:2.4};
const entranceHint=document.getElementById("entrance-hint");
let entranceNoticeUntil=0;
const asphalt=0x45484a, concrete=0x828580, brick=0x776b62;
function solid(x,y,z,w,h,d,color){
  obstacles.push([x,z,w/2+.24,d/2+.24]);
  return box(x,y,z,w,h,d,color);
}
box(0,-.17,0,180,.30,180,asphalt);
for(const side of [-1,1]){
  box(side*13,-.045,0,14,.12,78,concrete);
  box(side*6.05,.03,0,.24,.14,78,0xa0a099);
  for(let i=-19;i<=19;i++){
    box(side*10,.017,i*2,7.6,.005,.034,0x646662);
  }
  for(const z of [-27,-8,12,30]){
    const x=side*16;
    if(side===1 && (z===-8 || z===30))continue;
    if(side===1 && z===12){
      const building=new T.Group();
      building.position.set(12.76,.02,12);
      building.rotation.y=Math.PI/2;
      building.scale.setScalar(.65);
      const textures=new T.TextureLoader();
      for(const source of apartmentAsset){
        const geometry=new T.BufferGeometry();
        for(const [name,attribute] of Object.entries(source.attrs)){
          const bytes=Uint8Array.from(atob(attribute.data),c=>c.charCodeAt(0));
          const array=name==='index'?new Uint32Array(bytes.buffer):new Float32Array(bytes.buffer);
          const data=new T.BufferAttribute(array,attribute.size);
          if(name==='index')geometry.setIndex(data);
          else geometry.setAttribute(name,data);
        }
        const map=textures.load(source.map);
        map.flipY=false;
        map.colorSpace=T.SRGBColorSpace;
        map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
        const piece=new T.Mesh(geometry,new T.MeshStandardMaterial({map,roughness:.92,side:T.DoubleSide}));
        piece.castShadow=piece.receiveShadow=true;
        building.add(piece);
      }
      scene.add(building);
      detailApartment();
      obstacles.push([12.76,12,4.42,10.66]);
      continue;
    }
    const floors=z===12?4:3;
    solid(x,floors*1.52,z,9,floors*3.04,13,brick);
    for(let floor=0;floor<floors;floor++){
      const y=1.55+floor*3;
      for(const offset of [-4.7,-1.55,1.55,4.7]){
        box(x-side*4.55,y,z+offset,.12,1.65,1.45,0x4b514e);
        box(x-side*4.63,y,z+offset,.07,1.54,.065,0xa2a19a);
        box(x-side*4.64,y-.85,z+offset,.26,.12,1.64,concrete);
      }
    }
    box(x,floors*3.04+.15,z,9.24,.30,13.2,0x535754);
  }
  for(const z of [-28,-12,6,24]){
    if(side===1 && z===6)continue;
    pole(side*7.15,2.45,z,.055,.09,4.9,0x434945,scene);
    box(side*6.76,4.81,z,.83,.09,.13,0x434945);
    box(side*6.37,4.75,z,.44,.155,.25,0xa6a59a);
  }
}
for(let z=-34;z<=34;z+=5)box(0,-.014,z,.09,.007,2.1,0xbbb5a1);
for(let i=0;i<8;i++)box(-5.1+i*1.45,-.013,3.8,.73,.008,2.1,0xbfbeb0);

function detailApartment(){
  const iron=0x4c5049, concrete=0x79796e, wood=0x62584b;
  for(const z of [1.73,22.26]){
    pole(8.42,5.86,z,.052,.052,11.46,iron,scene,12);
    for(let i=1;i<6;i++)pole(8.42,i*1.87,z,.069,.069,.065,0x64645b,scene);
    box(8.52,11.65,z,.25,.19,.24,iron);
  }
  for(const z of entrance.doors){
    box(8.40,1.36,z-.78,.055,.20,.13,iron);
    for(let i=0;i<3;i++)box(8.369,1.306+i*.043,z-.78,.010,.012,.097,0x88877b);
    box(8.37,2.1,z+.78,.04,.16,.25,0x425658);
  }
  for(const z of [4.1,19.65]){
    solid(7.10,.27,z,.45,.52,1.32,concrete);
    for(const offset of [-.13,0,.13])box(7.1,.55,z+offset,.38,.066,.094,wood);
  }
  for(const z of [5.6,18.75]){
    const bin=pole(7.12,.29,z,.18,.136,.55,iron,scene,10);
    bin.rotation.z=.09;
    pole(7.12,.57,z,.185,.185,.036,0x535b51,scene,10);
  }
  for(const [x,z] of [[11.3,1.1],[12.6,22.9],[16.4,22.9]]){
    box(x,.07,z,1.16,.11,.44,0x65645a);
    for(const offset of [-.33,-.12,.09,.31]){
      const stem=pole(x,.21,z+offset,.008,.015,.29,0x63654a,scene,5);
      stem.rotation.z=offset;
    }
  }
}
buildGrocery(scene, obstacles);
const carTrunk=buildBurntLada(scene,obstacles);
const arm=new T.Group();camera.add(arm);arm.position.set(.15,-.21,-.33);
const pistol=new T.Group();
arm.add(pistol);
pistol.name='ПМ Макаров';
pistol.rotation.set(0,.085,-.055);
const slide=new T.Group();
pistol.add(slide);
const loader=new T.TextureLoader();
const [paint,surface,normalMap]=makarovAsset.textures.map(source=>{
  const texture=loader.load(source);
  texture.flipY=false;
  texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  return texture;
});
paint.colorSpace=T.SRGBColorSpace;
const finish=new T.MeshStandardMaterial({
  map:paint,normalMap,roughnessMap:surface,metalnessMap:surface,aoMap:surface,
  roughness:1,metalness:.65,side:T.DoubleSide
});
const modelAxes=new T.Matrix4().set(
  0,.0017,0,-106*.0017,
  0,0,.0017,-40*.0017,
  .0017,0,0,-30*.0017,
  0,0,0,1
);
for(const part of makarovAsset.parts){
  const geometry=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(part.attrs)){
    const bytes=Uint8Array.from(atob(attribute.data),byte=>byte.charCodeAt(0));
    const array=attribute.type===5126?new Float32Array(bytes.buffer):new Uint32Array(bytes.buffer);
    const buffer=new T.BufferAttribute(array,attribute.size);
    if(name==='index')geometry.setIndex(buffer);
    else geometry.setAttribute(name,buffer);
  }
  geometry.translate(...part.offset);
  geometry.applyMatrix4(modelAxes);
  const piece=new T.Mesh(geometry,finish);
  const moving=part.name==='Makarov_pistol_bolt'||part.name==='Makarov_pistol_fuse';
  (moving?slide:pistol).add(piece);
}
const flash=new T.Mesh(new T.OctahedronGeometry(.048),new T.MeshBasicMaterial({color:0xffe399}));
flash.position.set(0,.12,-.245);
flash.scale.z=1.8;
flash.visible=false;
pistol.add(flash);
const skin=weatheredMaterial(0xb78a76);
skin.flatShading=false;
skin.roughness=.69;
const nail=new T.MeshStandardMaterial({color:0xc59b8c,roughness:.53});
const skinCoordinates=skin.onBeforeCompile;
skin.onBeforeCompile=shader=>{
  skinCoordinates(shader);
  shader.vertexShader=shader.vertexShader.replace(
    'surfacePoint=(modelMatrix*vec4(position,1.0)).xyz;',
    'surfacePoint=position*3.0;'
  );
  shader.fragmentShader=shader.fragmentShader
    .replace('mix(0.39,1.45,wear)','mix(0.84,1.13,wear)')
    .replace('float relief=wear*.045;','float relief=wear*.00018;');
};
skin.customProgramCacheKey=()=> 'skin-material';
const rounded=new T.SphereGeometry(1,20,16);
function handOval(x,y,z,w,h,d,material){
  const part=new T.Mesh(rounded,material);
  part.position.set(x,y,z);part.scale.set(w,h,d);pistol.add(part);
  return part;
}
const sleeve=new T.MeshStandardMaterial({color:0x495747,roughness:1});
// Elliptical sections connect the broad back of the hand to a narrower wrist.
function loft(sections,material){
  const vertices=[],indices=[],sides=20;
  for(const [x,y,z,rx,ry,tilt] of sections){
    for(let i=0;i<sides;i++){
      const angle=i*2*Math.PI/sides;
      const u=rx*Math.cos(angle),v=ry*Math.sin(angle);
      vertices.push(x+u*Math.cos(tilt)-v*Math.sin(tilt),y+u*Math.sin(tilt)+v*Math.cos(tilt),z);
    }
  }
  for(let row=1;row<sections.length;row++){
    for(let i=0;i<sides;i++){
      const a=(row-1)*sides+i,b=(row-1)*sides+(i+1)%sides;
      indices.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  pistol.add(new T.Mesh(geo,material));
}
loft([[.047,.003,-.032,.006,.035,-.08],[.054,.003,-.015,.020,.071,-.1],
  [.052,.001,.017,.024,.077,-.16],[.037,-.004,.044,.036,.068,-.24],
  [.038,-.014,.064,.039,.048,-.32],[.062,-.026,.091,.034,.032,-.45],
  [.091,-.041,.124,.044,.037,-.5],[.15,-.065,.19,.055,.047,-.5]],skin);
loft([[.10,-.046,.135,.048,.041,-.5],[.102,-.047,.137,.055,.049,-.5],
  [.119,-.055,.158,.057,.05,-.5],[.125,-.057,.162,.053,.047,-.5],
  [.23,-.098,.28,.074,.068,-.5],[.34,-.14,.42,.086,.079,-.5]],sleeve);
// Vary the thickness along a curved finger, tapering to a rounded pad.
function finger(points,radius,showNail=false){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const segments=32, sides=16;
  const tube=new T.TubeGeometry(path,segments,radius,sides,false);
  const positions=tube.attributes.position;
  const offset=new T.Vector3();
  for(let i=0;i<=segments;i++){
    const t=i/segments;
    const center=path.getPointAt(t);
    const knuckles=.13*Math.exp(-((t-.35)**2)/.012)+.09*Math.exp(-((t-.65)**2)/.008);
    const scale=(1-.31*t+knuckles)*Math.sqrt(1-T.MathUtils.smoothstep(t,.91,1));
    for(let j=0;j<=sides;j++){
      const n=i*(sides+1)+j;
      offset.fromBufferAttribute(positions,n).sub(center).multiplyScalar(scale).add(center);
      positions.setXYZ(n,offset.x,offset.y,offset.z);
    }
  }
  tube.computeVertexNormals();
  pistol.add(new T.Mesh(tube,skin));
  if(showNail){
    const p=path.getPointAt(.86),direction=path.getTangentAt(.86);
    const plate=handOval(p.x,p.y+.008,p.z,radius*.46,.0025,radius*.61,nail);
    plate.rotation.y=Math.atan2(direction.x,direction.z);
  }
}
for(const [y,r,reach] of [[.014,.018,1.04],[-.018,.016,.98],[-.048,.014,.88]]){
  finger([[.053,y,.022],[.061,y+.004,-.006],[.046,y+.006,-.036],
    [.018,y,-.050],[-.018*reach,y-.009,-.045],[-.038*reach,y-.018,-.019],[-.045*reach,y-.018,-.008]],r*.92);
}
finger([[.053,.046,.022],[.056,.055,-.015],[.051,.059,-.058],[.041,.055,-.088],[.018,.049,-.099]],.013);
finger([[.044,.009,.045],[.027,.033,.052],[.005,.047,.049],
  [-.019,.051,.041],[-.038,.041,.023],[-.045,.027,.005],[-.052,.021,-.004]],.016,true);
const reloadHand=new T.Group();
pistol.add(reloadHand);
const reloadPalm=handOval(0,0,0,.056,.042,.034,skin);
reloadHand.add(reloadPalm);
for(let i=0;i<4;i++){
  const curled=handOval(.025+i*.006,.026-i*.013,-.024,.018,.009,.021,skin);
  curled.rotation.y=-.55;
  reloadHand.add(curled);
}
reloadHand.add(handOval(.030,.040,.006,.020,.013,.028,skin));
const reloadSleeve=new T.Mesh(new T.CapsuleGeometry(.041,.20,6,12),sleeve);
reloadSleeve.position.set(-.108,-.07,.04);
reloadSleeve.rotation.z=-1.05;
reloadHand.add(reloadSleeve);
const oldMagazine=box(0,0,0,.047,.124,.054,0x293036,pistol);
const newMagazine=box(.015,.058,-.017,.047,.124,.054,0x394147,reloadHand);
box(.015,-.004,-.017,.055,.009,.061,0x353a3c,reloadHand);

reloadHand.visible=oldMagazine.visible=false;
const reloadPath=[
  [.21,-.38,-.37,.11,.44],
  [.40,-.21,-.278,.062,.28],
  [.53,-.043,-.232,.026,.13],
  [.66,-.015,-.180,.024,0],
  [.71,-.015,-.155,.024,0],
  [.76,-.028,-.166,.026,.07],
  [.84,-.15,-.221,.057,.24],
  [.97,-.40,-.36,.11,.55]
];
function moveReloadHand(phase){
  const next=reloadPath.findIndex(([time])=>time>=phase);
  if(next<1)return;
  const [start,...from]=reloadPath[next-1], [end,...to]=reloadPath[next];
  const t=T.MathUtils.smoothstep(phase,start,end);
  const [x,y,z,roll]=from.map((value,i)=>T.MathUtils.lerp(value,to[i],t));
  reloadHand.position.set(x,y,z);
  reloadHand.rotation.z=roll;
}
const keys=new Set();let active=false,pitch=0,yaw=-.87,shotAge=1,bob=0;
const capacity=8, reloadDuration=1.83;
let reloadFromEmpty=false;
const ammoDisplay=document.getElementById('ammo');
let rounds=capacity, reloadLeft=0;
let audio, shotSound, shotLoading, shotOutput, roomEffects, reloadSounds;
function updateAmmo(){
  ammoDisplay.textContent=reloadLeft>0?'Перезарядка…':rounds===0?'0 / ∞ · R — перезарядить':rounds+' / ∞';
}
function shotAcoustics(indoors){
  const rate=audio.sampleRate;
  const impulse=audio.createBuffer(2,Math.ceil(rate*(indoors?.55:.31)),rate);
  for(let channel=0;channel<2;channel++){
    const samples=impulse.getChannelData(channel);
    const reflections=indoors?[[.011,.32],[.021,.28],[.034,.23],[.053,.17],[.082,.10]]
                             :[[.041,.19],[.093,.14],[.149,.085]];
    for(const [delay,gain] of reflections){
      const offset=Math.floor((delay+channel*.004)*rate);
      for(let j=0;j<64;j++)samples[offset+j]=gain*Math.exp(-j*.08)*(j%3===0?1:-.32);
    }
    let air=0;
    for(let i=Math.floor(rate*.025);i<samples.length;i++){
      air+=.19*(Math.random()*2-1-air);
      samples[i]+=air*(indoors?.025:.007)*Math.exp(-i/rate*(indoors?10:17));
    }
  }
  const reverb=audio.createConvolver();
  reverb.normalize=false;
  reverb.buffer=impulse;
  reverb.connect(shotOutput);
  return reverb;
}
function makeReloadSound(pulses){
  const rate=audio.sampleRate;
  const buffer=audio.createBuffer(1,Math.ceil(rate*.17),rate);
  const samples=buffer.getChannelData(0);
  for(const [offset,strength,frequency,decay] of pulses){
    let smoothed=0;
    const start=Math.round(offset*rate);
    for(let i=start;i<samples.length;i++){
      const t=(i-start)/rate;
      const noise=Math.random()*2-1;
      smoothed+=.28*(noise-smoothed);
      const click=(noise-smoothed)*.57*Math.exp(-t*decay*2);
      const ring=(Math.sin(t*frequency*Math.PI*2)+.32*Math.sin(t*frequency*2.83*Math.PI*2))
        *.16*Math.exp(-t*decay);
      samples[i]+=(click+ring)*strength;
    }
  }
  return buffer;
}
function playReloadPart(index){
  if(!reloadSounds)return;
  const source=audio.createBufferSource();
  source.buffer=reloadSounds[index];
  source.connect(shotOutput);
  source.start();
}
function enableAudio(){
  if(!window.AudioContext)return;
  audio ??= new AudioContext();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
  if(shotLoading)return;
  shotOutput=audio.createGain();
  shotOutput.gain.value=.65;
  shotOutput.connect(audio.destination);
  reloadSounds=[
    makeReloadSound([[0,.29,980,102],[.013,.16,525,115]]),
    makeReloadSound([[0,.16,660,82],[.022,.40,335,106],[.029,.13,1090,118]]),
    makeReloadSound([[0,.30,790,86],[.028,.45,440,104]])
  ];
  const bytes=Uint8Array.from(atob(makarovShotMp3),byte=>byte.charCodeAt(0));
  shotLoading=audio.decodeAudioData(bytes.buffer).then(buffer=>{shotSound=buffer;}).catch(error=>{
    shotLoading=null;
    console.error(error);
  });
  roomEffects=[shotAcoustics(false),shotAcoustics(true)];
}
function playShot(){
  if(!shotSound)return;
  const source=audio.createBufferSource();
  const position=camera.position;
  const indoors=position.x>8.6 && position.x<22.6 && Math.abs(position.z+8)<6.25;
  source.buffer=shotSound;

  source.connect(shotOutput);
  source.connect(roomEffects[Number(indoors)]);
  source.start();
}
updateAmmo();
const touchControls=document.getElementById('touch-controls');
if(matchMedia('(pointer: coarse)').matches)document.body.classList.add('touch-input');
const touchStick=document.getElementById('touch-stick');
const touchKnob=touchStick.firstElementChild;
const walkTouch={id:null,x:0,z:0};
let lookTouch=null;
function resetTouch(){
  walkTouch.id=null;walkTouch.x=walkTouch.z=0;
  touchKnob.style.transform='';
  lookTouch=null;
}
function lookBy(dx,dy,sensitivity){
  yaw-=dx*sensitivity;
  pitch=T.MathUtils.clamp(pitch-dy*sensitivity,-1.35,1.35);
}
function setPlaying(value){
  active=value;
  keys.clear();
  resetTouch();
  document.body.classList.toggle('play',value);
  start.textContent='Продолжить';
}
start.onclick=async event=>{
  if(event.pointerType==="touch")document.body.classList.add("touch-input");
  setPlaying(true);
  enableAudio();
  if(document.body.classList.contains("touch-input"))return;
  try { await view.requestPointerLock?.(); }
  catch { /* Mouse movement inside the game window still controls the view. */ }
};
document.addEventListener('pointerlockchange',()=>setPlaying(document.pointerLockElement===view));
function nearEntrance(){
  return camera.position.x<=entrance.x &&
    entrance.doors.some(z=>Math.hypot(camera.position.x-entrance.x,camera.position.z-z)<entrance.range);
}
onkeydown=e=>{
  if(active && e.code==="KeyE" && !e.repeat && carTrunk.nearby(camera.position)){
    carTrunk.toggle();
    return;
  }
  if(active && e.code==='KeyE' && !e.repeat && nearEntrance()){
    entranceNoticeUntil=performance.now()+2200;
    return;
  }
  if(e.code==='Escape' && active) setPlaying(false);
  else if(active && e.code==='KeyR' && !e.repeat && rounds<capacity && reloadLeft===0){
    reloadFromEmpty=rounds===0;
    reloadLeft=reloadDuration;
    updateAmmo();
  } else if(active) keys.add(e.code);
};
onkeyup=e=>keys.delete(e.code);onblur=()=>keys.clear();

function shoot(){
  if(!active || shotAge<.2 || rounds===0 || reloadLeft>0)return;
  rounds--;
  shotAge=0;
  playShot();
  updateAmmo();
}
view.addEventListener('pointerdown',event=>{
  if(!active)return;
  if(event.pointerType==='mouse'){
    if(event.button===0)shoot();
    return;
  }
  if(lookTouch)return;
  document.body.classList.add('touch-input');
  lookTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
  view.setPointerCapture(event.pointerId);
});
view.addEventListener('pointermove',event=>{
  if(!active)return;
  if(event.pointerType==='mouse'){
    lookBy(event.movementX,event.movementY,.002);
    return;
  }
  if(lookTouch?.id!==event.pointerId)return;
  lookBy(event.clientX-lookTouch.x,event.clientY-lookTouch.y,.0045);
  lookTouch.x=event.clientX;lookTouch.y=event.clientY;
});
function moveStick(event){
  const bounds=touchStick.getBoundingClientRect();
  const dx=event.clientX-bounds.left-bounds.width/2;
  const dz=event.clientY-bounds.top-bounds.height/2;
  const divisor=Math.max(bounds.width*.33,Math.hypot(dx,dz));
  walkTouch.x=dx/divisor;walkTouch.z=dz/divisor;
  touchKnob.style.transform='translate('+walkTouch.x*28+'px,'+walkTouch.z*28+'px)';
}
touchStick.addEventListener('pointerdown',event=>{
  if(!active || walkTouch.id!==null)return;
  walkTouch.id=event.pointerId;
  touchStick.setPointerCapture(event.pointerId);
  moveStick(event);
});
touchStick.addEventListener('pointermove',event=>{
  if(walkTouch.id===event.pointerId)moveStick(event);
});
for(const event of ['pointerup','pointercancel','lostpointercapture']){
  view.addEventListener(event,e=>{if(lookTouch?.id===e.pointerId)lookTouch=null;});
  touchStick.addEventListener(event,e=>{
    if(walkTouch.id!==e.pointerId)return;
    walkTouch.id=null;walkTouch.x=walkTouch.z=0;touchKnob.style.transform='';
  });
}
touchControls.querySelector('[data-action="fire"]').onclick=shoot;
for(const button of touchControls.querySelectorAll('[data-key]')){
  button.onclick=()=>onkeydown({code:button.dataset.key,repeat:false});
}
window.addEventListener('blur',resetTouch);
function blocked(x,z){
  return obstacles.some(([a,b,w,d,angle=0])=>{
    const dx=x-a,dz=z-b;
    const c=Math.cos(angle),s=Math.sin(angle);
    return Math.abs(dx*c-dz*s)<w && Math.abs(dx*s+dz*c)<d;
  });
}
function free(x,z){return Math.abs(x)<29&&Math.abs(z)<32&&!blocked(x,z)}
function resize(){renderer.setSize(view.clientWidth,view.clientHeight,false);camera.aspect=view.clientWidth/view.clientHeight;arm.position.x=.15*Math.min(1,camera.aspect/1.35);camera.updateProjectionMatrix()}
onresize=resize;resize();
const clock=new T.Clock();
renderer.setAnimationLoop(()=>{
  const dt=Math.min(.04,clock.getDelta());
  if(active){
    if(reloadLeft>0){
      const previousPhase=1-reloadLeft/reloadDuration;
      reloadLeft=Math.max(0,reloadLeft-dt);
      const nextPhase=1-reloadLeft/reloadDuration;
      if(previousPhase<.22 && nextPhase>=.22)playReloadPart(0);
      if(previousPhase<.71 && nextPhase>=.71)playReloadPart(1);
      if(reloadFromEmpty && previousPhase<.78 && nextPhase>=.78)playReloadPart(2);
      if(reloadLeft===0){
        rounds=capacity;
        updateAmmo();
      }
    }
    const dx=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+walkTouch.x,dz=Number(keys.has('KeyS'))-Number(keys.has('KeyW'))+walkTouch.z;
    const running=keys.has('ShiftLeft')||keys.has('ShiftRight');
    const step=dt*(running?6.6:3.8)/Math.max(1,Math.hypot(dx,dz)),p=camera.position;
    const x=p.x+(dx*Math.cos(yaw)+dz*Math.sin(yaw))*step,z=p.z+(-dx*Math.sin(yaw)+dz*Math.cos(yaw))*step;
    if(free(x,p.z))p.x=x;if(free(p.x,z))p.z=z;
    if(dx||dz)bob+=dt*(running?14:9);
    
  }
  camera.rotation.set(pitch,yaw,0,'YXZ');
  const phase=reloadLeft>0?1-reloadLeft/reloadDuration:1;
  const ease=(from,to)=>T.MathUtils.smoothstep(phase,from,to);
  const tilt=ease(0,.27)*(1-ease(.78,1));
  const seatImpact=ease(.66,.71)*(1-ease(.71,.81));
  arm.position.y=-.21+.004*Math.sin(bob)-tilt*.039+seatImpact*.009;
  arm.position.z=-.33+tilt*.078;
  arm.rotation.z=-tilt*.62+seatImpact*.045;
  arm.rotation.y=tilt*.33;
  const drop=T.MathUtils.clamp((phase-.22)/.24,0,1);
  oldMagazine.visible=phase>=.22 && phase<.46;
  oldMagazine.position.set(-drop*.11,-.112-.056*drop-.31*drop*drop,.009+drop*.046);
  oldMagazine.rotation.set(.58*drop,0,-.92*drop);
  reloadHand.visible=phase>.21 && phase<.97;
  if(reloadHand.visible)moveReloadHand(phase);
  newMagazine.visible=phase<.72;
  flash.visible=active && shotAge<.045;
  const kick=Math.max(0,1-shotAge/.16);
  arm.rotation.x=kick*kick*.16+tilt*.15-seatImpact*.065;
  const lockedSlide=reloadLeft>0 && reloadFromEmpty ? .034*(1-ease(.74,.81)):0;
  slide.position.z=Math.max(kick*.034,lockedSlide);
  shotAge+=dt;
  carTrunk.update(dt);
  const showEntrance=active && nearEntrance();
  const hint=active && carTrunk.nearby(camera.position)?carTrunk.hint:showEntrance?(performance.now()<entranceNoticeUntil?"Подъезд пока закрыт":"E  ·  Зайти в подъезд"):"";
  if(entranceHint.textContent!==hint)entranceHint.textContent=hint;
  cloudDome.position.copy(camera.position);
  renderer.render(scene,camera);
});
