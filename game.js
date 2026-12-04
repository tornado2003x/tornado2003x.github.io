function reportGameStartup(error){
  const status=document.getElementById("startup-status");
  status.textContent="Ошибка запуска: "+(error.message||String(error));
  console.error(error);
}
try {
const T = THREE;
const view = document.getElementById("view");
const start = document.getElementById("start");
const startupStatus = document.getElementById("startup-status");
const scene = new T.Scene();
scene.background = new T.Color(0x9ca5a1);
scene.fog = new T.FogExp2(0x9ca5a1, .034);
let renderer;
try {
  renderer = new T.WebGLRenderer({canvas:view,antialias:true});
} catch(error) {
  try {
    renderer = new T.WebGLRenderer({canvas:view,antialias:false,powerPreference:"low-power"});
  } catch {
    throw new Error("Не удалось запустить WebGL. Открой игру в Edge или Chrome с включённым аппаратным ускорением.",{cause:error});
  }
}

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
view.addEventListener("webglcontextrestored",()=>{
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
});
const camera = new T.PerspectiveCamera(67, 1, .035, 150);
camera.rotation.order = 'YXZ';
camera.position.set(199.0,1.72,-2.13);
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
let location="apartment", streetDoor=entrance.doors[0];
let introUntil=0, introStarted=false;
const asphalt=0x45484a, concrete=0x828580, brick=0x776b62;
function solid(x,y,z,w,h,d,color){
  obstacles.push([x,z,w/2+.24,d/2+.24]);
  return box(x,y,z,w,h,d,color);
}
for(const side of [-1,1]){
  box(side*48,-.17,0,84,.30,180,asphalt);
  box(0,-.17,side*66.5,12,.30,47,asphalt);
}
function addRoadSurface(){
  const bitmap=document.createElement("canvas");
  bitmap.width=bitmap.height=512;
  const c=bitmap.getContext("2d"),image=c.createImageData(512,512);
  let seed=9421;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const patch=Math.sin(x*.027+y*.032)*Math.cos(y*.039-x*.013);
    const chip=noise()>.935?12+noise()*39:0;
    const value=76+(noise()-.5)*35+patch*11+chip;
    const p=(y*512+x)*4;
    image.data[p]=value+2;image.data[p+1]=value+1;image.data[p+2]=value;image.data[p+3]=255;
  }
  c.putImageData(image,0,0);
  for(let i=0;i<39;i++){
    let x=noise()*512,y=noise()*512;
    c.strokeStyle=i%4?"#302f2a99":"#272621bd";
    c.lineWidth=.6+noise()*2.2;
    c.beginPath();c.moveTo(x,y);
    for(let k=0;k<8;k++){
      x+=(noise()-.45)*26;y+=5+noise()*15;
      c.lineTo(x,y);
    }
    c.stroke();
  }
  const texture=new T.CanvasTexture(bitmap);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(3,19);
  texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const pits=[
    [-2.7,-8.7,1.12,1.46,.17],[2.5,-4.95,1.05,1.26,.19],[-.83,-2.62,.82,.59,.13],
    [3.42,.78,.70,.97,.16],[-3.4,6.35,1.12,.93,.21],[1.44,6.18,.81,.56,.11],
    [-.86,12.58,1.24,1.54,.21],[3.57,15.2,.92,1.19,.18],[-3.3,18.9,1.06,1.35,.17],
    [-1.76,-18.0,1.33,1.06,.22],[3.14,-23.28,1.18,1.68,.22],
    [-2.7,-30.1,.94,1.43,.17],[1.93,24.04,1.36,1.48,.21],[.92,29.28,.75,1.32,.16]
  ];
  const geometry=new T.PlaneGeometry(12,86,120,430);
  geometry.rotateX(-Math.PI/2);
  const position=geometry.attributes.position,colors=new Float32Array(position.count*3);
  const color=new T.Color();
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    let depression=0,brokenEdge=0;
    for(const [cx,cz,w,l,depth] of pits){
      const u=(x-cx)/w,v=(z-cz)/l;
      if(Math.abs(u)>1.3||Math.abs(v)>1.3)continue;
      const angle=Math.atan2(v,u);
      const outline=1+.12*Math.sin(angle*5+cx)+.068*Math.sin(angle*9+cz);
      const distance=Math.hypot(u,v)/outline;
      depression=Math.max(depression,depth*(1-T.MathUtils.smoothstep(distance,.37,1)));
      brokenEdge=Math.max(brokenEdge,(1-T.MathUtils.smoothstep(Math.abs(distance-.93),0,.19))*.24);
    }
    position.setY(i,-.018-depression);
    const tone=1-depression*2.35+brokenEdge;
    color.setRGB(tone,tone-depression*.15,tone-depression*.25).toArray(colors,i*3);
  }
  geometry.setAttribute("color",new T.BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const surface=new T.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:.009,
    roughness:.97,vertexColors:true});
  const road=new T.Mesh(geometry,surface);
  road.receiveShadow=true;scene.add(road);
  const chips=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({color:0xffffff,roughness:1}),pits.length*17);
  const chunk=new T.Object3D();
  let index=0;
  for(const [x,z,w,l] of pits)for(let i=0;i<17;i++){
    const angle=noise()*Math.PI*2,r=1.09+noise()*.18;
    const size=.017+noise()*.046;
    chunk.position.set(x+Math.cos(angle)*r*w,-.016,z+Math.sin(angle)*r*l);
    chunk.rotation.set(noise(),angle,noise());
    chunk.scale.set(size,size*.47,size*.74);
    chunk.updateMatrix();chips.setMatrixAt(index,chunk.matrix);
    chips.setColorAt(index++,color.setHSL(.095+noise()*.048,.06+noise()*.14,.16+noise()*.14));
  }
  chips.receiveShadow=true;scene.add(chips);
}
addRoadSurface();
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
const apartmentX=200, apartmentWidth=3.72, apartmentDepth=4.4;
function buildApartment(){
  const ivory=0xbcb592, walnut=0x594334, varnish=0x775139, trim=0x6d5542;
  const item=(x,y,z,w,h,d,color)=>box(apartmentX+x,y,z,w,h,d,color);
  const furniture=(x,y,z,w,h,d,color)=>solid(apartmentX+x,y,z,w,h,d,color);
  const [rugMap,floralMap,woodMap,paperMap]=apartmentTextures.map(data=>{
    const texture=new T.TextureLoader().load(data);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return texture;
  });
  paperMap.wrapS=paperMap.wrapT=T.RepeatWrapping;
  paperMap.repeat.set(5,2);
  const veneer=new T.MeshStandardMaterial({map:woodMap,roughness:.48,bumpMap:woodMap,bumpScale:.007});
  const wallpaper=new T.MeshStandardMaterial({map:paperMap,roughness:.94,bumpMap:paperMap,bumpScale:.004});
  const fabric=new T.MeshStandardMaterial({color:0xb1a194,map:floralMap,roughness:.94,bumpMap:floralMap,bumpScale:.01});
  function rounded(x,y,z,w,h,d,r,finish){
    const geometry=new T.BoxGeometry(w,h,d,12,12,12),points=geometry.attributes.position;
    const limit=new T.Vector3(w/2-r,h/2-r,d/2-r),p=new T.Vector3(),inside=new T.Vector3();
    const inverse=limit.clone().negate();
    for(let i=0;i<points.count;i++){
      p.fromBufferAttribute(points,i);
      inside.copy(p).clamp(inverse,limit);
      p.sub(inside).normalize().multiplyScalar(r).add(inside);
      points.setXYZ(i,p.x,p.y,p.z);
    }
    geometry.computeVertexNormals();
    const object=new T.Mesh(geometry,finish);
    object.position.set(apartmentX+x,y,z);
    scene.add(object);
    return object;
  }
  const w=apartmentWidth,d=apartmentDepth, ceiling=3.24;
  item(0,-.09,0,2*w,.18,2*d,0x806952);
  item(0,ceiling+.06,0,2*w,.12,2*d,0xc0b7a4);
  for(const z of [-d,d]){
    item(0,ceiling/2,z,2*w,ceiling,.14,ivory).material=wallpaper;
    item(0,.065,z-Math.sign(z)*.085,2*w,.13,.04,trim);
  }
  for(const side of [-1,1]){
    item(side*w,ceiling/2,0,.14,ceiling,2*d,ivory).material=wallpaper;
    item(side*(w-.087),.065,0,.04,.13,2*d,trim);
    furniture(side*2.365,ceiling/2,2.38,2.71,ceiling,.13,ivory).material=wallpaper;
    item(side*.977,1.37,2.39,.10,2.74,.22,trim);
  }
  item(0,(ceiling+2.325)/2,2.38,1.94,ceiling-2.325,.17,ivory);
  item(0,2.28,2.38,1.98,.11,.22,trim);
  for(let i=0;i<24;i++)item(-3.59+i*.31,.005,0,.009,.006,8.65,0x665342);
  item(0,1.10,d-.13,1.23,2.2,.11,trim);
  item(0,1.075,d-.20,.99,2.11,.07,walnut);
  for(const y of [.40,1.53])item(0,y,d-.252,.73,.11,.03,varnish);
  item(.34,1.03,d-.262,.13,.034,.044,0x908679);
  furniture(-2.87,.89,3.54,1.17,1.78,.53,walnut);
  item(-2.87,.89,3.242,1.09,1.66,.08,varnish);
  item(-2.86,1.06,3.194,.024,.20,.035,0x998e79);
  furniture(2.64,.30,3.75,1.09,.60,.48,walnut);
  item(2.64,1.37,4.291,.88,.79,.026,0x6e7770);

  const rug=new T.Mesh(new T.PlaneGeometry(3.60,1.83),new T.MeshStandardMaterial({map:rugMap,roughness:1,bumpMap:rugMap,bumpScale:.012}));
  rug.position.set(apartmentX-w+.087,1.63,-1.30);
  rug.rotation.y=Math.PI/2;scene.add(rug);
  item(-w+.10,2.565,-1.3,.04,.055,3.72,walnut);
  for(let i=0;i<28;i++)item(-w+.093,.707,-3.04+i*.129,.018,.052,.022,0xb6a17f);

  item(.43,1.63,-d+.085,2.74,1.54,.06,0x6f8584);
  for(const x of [-.94,.43,1.80])item(x,1.62,-d+.135,.064,1.58,.075,0xb9ae95);
  item(.43,1.27,-d+.145,2.75,.053,.08,0xb9ae95);
  item(.43,.86,-d+.185,2.91,.083,.32,0xc3b7a2);
  item(.41,2.53,-d+.228,3.14,.043,.045,walnut);
  const curtainFinish=new T.MeshStandardMaterial({map:floralMap,roughness:.93,side:T.DoubleSide});
  for(const x of [-.69,1.55]){
    const shape=new T.PlaneGeometry(.76,2.22,28,1);
    const points=shape.attributes.position;
    for(let i=0;i<points.count;i++){
      const u=points.getX(i);
      points.setZ(i,.051*Math.cos(u*49));
    }
    shape.computeVertexNormals();
    const curtain=new T.Mesh(shape,curtainFinish);
    curtain.position.set(apartmentX+x,1.365,-d+.22);scene.add(curtain);
  }
  item(.45,.47,-d+.23,1.75,.49,.21,0x969184);
  for(let i=0;i<12;i++)item(-.33+i*.142,.47,-d+.355,.04,.42,.045,0xa9a294);

  furniture(-3.04,.28,-1.30,1.02,.52,2.69,walnut);
  for(const z of [-2.10,-1.3,-.50]){
    rounded(-3.06,.55,z,.93,.21,.78,.08,fabric);
    rounded(-3.45,.77,z,.25,.49,.79,.092,fabric).rotation.z=.12;
  }
  for(const z of [-2.53,-.07])item(-3.03,.69,z,1.02,.12,.17,varnish);
  const blanket=item(-2.89,.64,-1.19,.67,.026,1.98,0xb5ab96);
  blanket.material=curtainFinish;
  rounded(-3.25,.78,-2.14,.38,.26,.45,.10,fabric).rotation.set(.23,0,.31);
  const cabinet=new T.Group();
  const scale=.0016, min=wardrobeAsset.min,max=wardrobeAsset.max;
  const cabinetCenterX=3.30,cabinetCenterZ=-.75;
  cabinet.position.set(apartmentX+cabinetCenterX,.004,cabinetCenterZ);
  cabinet.rotation.y=-Math.PI/2;
  scene.add(cabinet);
  const pictures=wardrobeAsset.images.map(data=>{
    const texture=new T.TextureLoader().load(data);
    texture.flipY=false;
    return texture;
  });
  const cabinetMaterials=wardrobeAsset.materials.map(source=>{
    const pbr=source.pbrMetallicRoughness;
    const map=pictures[pbr.baseColorTexture.index];
    map.colorSpace=T.SRGBColorSpace;
    const surface=pictures[pbr.metallicRoughnessTexture?.index]||null;
    return new T.MeshStandardMaterial({map,normalMap:pictures[source.normalTexture.index],
      metalnessMap:surface,roughnessMap:surface,metalness:pbr.metallicFactor??0,
      roughness:Math.max(.35,pbr.roughnessFactor??1),side:T.DoubleSide});
  });
  function cabinetBuffer(data,Type=Float32Array){
    return new Type(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
  }
  for(const part of wardrobeAsset.parts){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.BufferAttribute(cabinetBuffer(part.p),3));
    geometry.setAttribute("normal",new T.BufferAttribute(cabinetBuffer(part.n),3));
    geometry.setAttribute("uv",new T.BufferAttribute(cabinetBuffer(part.uv),2));
    geometry.setIndex(new T.BufferAttribute(cabinetBuffer(part.i,Uint32Array),1));
    geometry.translate(-(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2);
    geometry.scale(scale,scale,scale);
    cabinet.add(new T.Mesh(geometry,cabinetMaterials[part.material]));
  }
  obstacles.push([apartmentX+cabinetCenterX,cabinetCenterZ,
    (max[2]-min[2])*scale/2+.24,(max[0]-min[0])*scale/2+.24]);
  furniture(2.55,.40,-3.60,1.16,.80,.62,walnut);
  item(2.55,.81,-3.60,1.24,.075,.68,varnish);
  item(2.55,.97,-3.58,.49,.24,.23,0x474137);
  item(2.55,.995,-3.45,.40,.113,.035,0x9a8463);
  for(let i=0;i<5;i++)item(2.413+i*.056,.919,-3.447,.022,.023,.013,0x292a23);
  pole(apartmentX+2.72,1.226,-3.63,.005,.006,.38,0x998f7d,scene,8).rotation.z=-.23;
  furniture(1.86,.365,1.34,.88,.73,.72,walnut);
  item(1.86,.75,1.34,1.01,.07,.82,varnish);
  rounded(1.78,.963,1.41,.66,.40,.37,.056,veneer);
  const bezel=new T.MeshStandardMaterial({color:0x282925,roughness:.65});
  const glass=new T.MeshStandardMaterial({color:0x414844,roughness:.33,metalness:.10});
  rounded(1.74,.972,1.606,.51,.31,.078,.037,bezel);
  rounded(1.74,.974,1.645,.447,.253,.057,.027,glass);
  for(const y of [.91,1.012]){
    const knob=pole(apartmentX+2.059,y,1.583,.024,.024,.026,0x34362e,scene,16);
    knob.rotation.x=Math.PI/2;
  }
  const shade=mesh(new T.CylinderGeometry(.13,.41,.30,24,1,true),0xc4aa82,apartmentX,2.30,-.85);
  shade.material=new T.MeshStandardMaterial({color:0xc2a57c,side:T.DoubleSide,roughness:1});
  pole(apartmentX,(ceiling+2.45)/2,-.85,.012,.012,ceiling-2.45,walnut,scene,8);
  const light=new T.PointLight(0xffdfb1,22,10,2);
  light.position.set(apartmentX,2.22,-.85);scene.add(light);
  const windowLight=new T.PointLight(0xc8d7dc,14,8,2);
  windowLight.position.set(apartmentX+.5,1.91,-3.87);scene.add(windowLight);
  const hallLight=new T.PointLight(0xffe6c6,9,5,2);
  hallLight.position.set(apartmentX,2.42,3.4);scene.add(hallLight);
}
buildApartment();
const hallX=220, floorRise=2.85, stairEnd=1.38;
const apartmentNumbers=[
  [1,2],[3,4,5],[6,7,8],[9,10,11],[12,13,14]
];
let hallFeet=0;
let encounterLamp, encounterTime=0;
let scarePlayed=false;

const chaseBegins=.68;
function buildStairwell(){
  const plaster=0xb3ada0, green=0x5d6a5a, concrete=0x81847d, steel=0x484c46;
  const labels=new T.MeshStandardMaterial({color:0xbdb7a1});
  const tileCanvas=document.createElement("canvas");
  tileCanvas.width=tileCanvas.height=256;
  const tileInk=tileCanvas.getContext("2d");
  let seed=153;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  tileInk.fillStyle="#aba59a";tileInk.fillRect(0,0,256,256);
  for(let i=0;i<3200;i++){
    tileInk.fillStyle=["#5e5c54","#cbc4b6","#837c70","#a29684"][i%4];
    tileInk.fillRect(random()*256,random()*256,1+random()*3,1+random()*2);
  }
  tileInk.fillStyle="#73736b";
  tileInk.fillRect(0,0,256,2);tileInk.fillRect(0,0,2,256);
  const tileMap=new T.CanvasTexture(tileCanvas);
  tileMap.colorSpace=T.SRGBColorSpace;
  tileMap.wrapS=tileMap.wrapT=T.RepeatWrapping;
  tileMap.repeat.set(7,4);
  const tileFinish=new T.MeshStandardMaterial({map:tileMap,roughness:.89});
  const wallWear=document.createElement("canvas");
  wallWear.width=512;wallWear.height=128;
  const wallInk=wallWear.getContext("2d");
  for(let i=0;i<980;i++){
    wallInk.fillStyle=["#524d3a31","#b1a99934","#3f40252c"][i%3];
    wallInk.fillRect(random()*512,128-random()**3*128,1+random()*8,1+random()*4);
  }
  const wear=new T.MeshBasicMaterial({map:new T.CanvasTexture(wallWear),transparent:true,depthWrite:false,side:T.DoubleSide});
  function landingSurface(y,z){
    const tiles=new T.Mesh(new T.PlaneGeometry(3.50,1.84),tileFinish);
    tiles.position.set(hallX,y+.009,z);tiles.rotation.x=-Math.PI/2;
    scene.add(tiles);
  }
  function wallScuffs(x,y,z,angle){
    const scuffs=new T.Mesh(new T.PlaneGeometry(1.82,.83),wear);
    scuffs.position.set(hallX+x,y+.42,z);
    scuffs.rotation.y=angle;scene.add(scuffs);
  }
  function piece(x,y,z,w,h,d,color){return box(hallX+x,y,z,w,h,d,color);}
  function sign(text,x,y,z,angle){
    const bitmap=document.createElement("canvas");
    bitmap.width=128;bitmap.height=64;
    const c=bitmap.getContext("2d");
    c.fillStyle="#3b443c";c.fillRect(0,0,128,64);
    c.fillStyle="#eee4cd";c.font="bold 38px Arial";c.textAlign="center";
    c.fillText(text,64,46);
    const map=new T.CanvasTexture(bitmap);map.colorSpace=T.SRGBColorSpace;
    const plate=new T.Mesh(new T.PlaneGeometry(.31,.155),new T.MeshStandardMaterial({map}));
    plate.position.set(hallX+x,y,z);plate.rotation.y=angle;scene.add(plate);
  }
  const steelDoorMap=new T.TextureLoader().load(apartmentDoorImage);
  steelDoorMap.colorSpace=T.SRGBColorSpace;
  steelDoorMap.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const steelDoor=new T.MeshStandardMaterial({map:steelDoorMap,roughness:.88});
  function flatDoor(x,z,y,angle,text,finish){
    const frame=new T.Group();
    frame.position.set(hallX+x,y,z);frame.rotation.y=angle;scene.add(frame);
    if(text!=="Выход"){
      box(0,1.09,0,1.025,2.18,.15,0x22231f,frame);
      const front=new T.Mesh(new T.PlaneGeometry(1.025,2.18),steelDoor);
      front.position.set(0,1.09,.076);front.receiveShadow=true;frame.add(front);
      const plateOffset=.083;
      sign(text,x+Math.sin(angle)*plateOffset,y+1.80,z+Math.cos(angle)*plateOffset,angle);
      return;
    }
    box(0,1.08,0,1.02,2.16,.114,0x47473e,frame);
    box(0,1.05,.072,.85,2.07,.065,finish,frame);
    box(.29,.98,.12,.12,.036,.041,0xa7a08a,frame);
    box(0,1.46,.11,.027,.027,.018,steel,frame);
    if(text==="Выход" || Number(text)%2===0){
      for(const inset of [-.31,.31])box(inset,1.06,.107,.019,1.82,.009,0x514b41,frame);
      for(const top of [.24,1.87])box(0,top,.108,.63,.023,.009,0x514b41,frame);
    }else{
      for(const rail of [.31,1.30])box(0,rail,.111,.74,.050,.022,0x7d6956,frame);
    }
    box(.29,.92,.113,.053,.085,.023,steel,frame);
    box(.29,.927,.128,.020,.013,.008,0xb0a38b,frame);
    box(.466,1.26,.105,.044,.094,.035,0x8c8272,frame);
    box(.466,1.26,.127,.019,.027,.014,steel,frame);
    const plateOffset=.132;
    sign(text,x+Math.sin(angle)*plateOffset,y+1.79,z+Math.cos(angle)*plateOffset,angle);
  }
  const span=3.72,height=floorRise*4+2.74;
  for(const x of [-1.85,1.85])piece(x,height/2,0,.13,height,6.6,plaster);
  for(const z of [-3.3,3.3])piece(0,height/2,z,span,height,.13,plaster);
  piece(0,height,0,span,.14,6.6,concrete);
  piece(0,-.08,0,span,.16,6.6,concrete);
  for(let floor=0;floor<5;floor++){
    const y=floor*floorRise;
    for(const x of [-1.77,1.77])piece(x,y+.51,2.28,.05,1.02,1.85,green);
    piece(0,y-.095,2.31,span,.19,1.87,concrete);
    landingSurface(y,2.31);
    wallScuffs(-1.738,y,2.28,Math.PI/2);
    wallScuffs(1.738,y,2.28,-Math.PI/2);
    for(const x of [-1.742,1.742])piece(x,y+.045,2.31,.025,.075,1.87,0x4c5048);
    if(floor>0){
      const mat=piece(.02,y+.016,2.85,.77,.024,.42,0x4f4a42);
      mat.rotation.y=(floor%3-1)*.07;
      for(let slat=0;slat<6;slat++)piece(.02,y+.031,2.69+slat*.064,.68,.007,.015,0x62584a);
    }
    piece(0,y+.54,3.215,span,1.08,.039,green);
    const [leftNumber,rightNumber,centerNumber]=apartmentNumbers[floor];
    flatDoor(-1.765,2.31,y,Math.PI/2,String(leftNumber),0x6a5950);
    flatDoor(1.765,2.31,y,-Math.PI/2,String(rightNumber),floor===2?0x736759:0x575a50);
    flatDoor(0,3.19,y,Math.PI,centerNumber===undefined?"Выход":String(centerNumber),floor===1?0x73614d:0x585749);
    const lamp=new T.PointLight(floor===0?0xcbd6de:0xffe8c3,12,6,2);
    lamp.position.set(hallX,y+2.48,2.26);scene.add(lamp);
    if(floor===1)encounterLamp=lamp;
    const cover=piece(0,y+2.57,2.30,.28,.09,.19,0xa9a08c);
    cover.material=labels;
    if(floor===4)continue;
    const mid=y+floorRise/2;
    piece(0,mid-.094,-2.31,span,.188,1.87,concrete);
    landingSurface(mid,-2.31);
    piece(0,mid+.51,-3.217,3.54,1.01,.04,green);
    piece(0,mid+.677,-3.091,1.56,.075,.27,concrete);
    for(const side of [-1,1])wallScuffs(side*1.738,mid,-2.31,-side*Math.PI/2);
    piece(0,mid+1.38,-3.221,1.48,1.46,.052,0x708586);
    for(const x of [-.74,0,.74])piece(x,mid+1.38,-3.175,.043,1.5,.039,0xb6b0a1);
    piece(0,mid+1.38,-3.175,1.49,.045,.045,0xb6b0a1);
    for(const [side,base,direction] of [[-1,y,-1],[1,mid,1]]){
      const stepDepth=stairEnd*2/9;
      for(let n=0;n<9;n++){
        const stepY=base+(n+1)*floorRise/18;
        const z=direction*(-stairEnd+(n+.5)*stepDepth);
        piece(side*.923,stepY-.105,z,1.58,.21,stepDepth+.008,concrete);
        piece(side*.923,stepY-.018,z+direction*.145,1.57,.026,.032,0x626760);
        if(n%2===0)piece(side*.135,stepY+.42,z,.032,.84,.034,steel);
      }
      const rail=piece(side*.135,base+floorRise/4+.91,0,.065,.052,3.11,0x6e5844);
      rail.rotation.x=-direction*Math.atan2(floorRise/2,stairEnd*2);
      const wallStripe=piece(side*1.765,base+floorRise/4+.48,0,.043,1.04,3.09,green);
      wallStripe.rotation.x=rail.rotation.x;
    }
  }

  // Mailboxes in a recessed bank beside the ground-floor exit.
  piece(1.13,1.25,3.115,.91,.72,.24,0x4c5653);
  for(let i=0;i<6;i++){
    const y=.955+i*.116;
    piece(1.13,y,2.984,.864,.106,.019,i%2?0x68706a:0x5f6863);
    piece(.956,y+.02,2.971,.31,.022,.012,0x2d3532);
    piece(1.46,y-.01,2.968,.029,.031,.013,0xa69b85);
  }
  piece(-1.27,1.48,3.138,.70,.48,.066,0x595348);
  for(let i=0;i<3;i++){
    const note=piece(-1.45+i*.185,1.49+(i%2)*.037,3.099,.14,.21,.007,i===1?0xafa48d:0xc2b8a5);
    note.rotation.z=(i-1)*.085;
  }
}
buildStairwell();
function createHallInfected(){
  const root=new T.Group();
  scene.add(root);
  const model=new T.Group();
  root.add(model);
  const inverse=zombieAsset.bones.map(bone=>new T.Matrix4().fromArray(bone.inverse));
  const bones=zombieAsset.bones.map(source=>{
    const bone=new T.Bone();
    bone.name=source.name;
    new T.Matrix4().fromArray(source.matrix).decompose(bone.position,bone.quaternion,bone.scale);
    return bone;
  });
  for(const [i,source] of zombieAsset.bones.entries()){
    (source.parent<0?model:bones[source.parent]).add(bones[i]);
  }
  model.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones,inverse);
  const rest=bones.map(bone=>bone.quaternion.clone());
  const lateral=bones.map(bone=>new T.Vector3(1,0,0).applyQuaternion(
    bone.getWorldQuaternion(new T.Quaternion()).invert()));
  const forward=bones.map(bone=>new T.Vector3(0,0,1).applyQuaternion(
    bone.getWorldQuaternion(new T.Quaternion()).invert()));
  const vertical=bones.map(bone=>new T.Vector3(0,1,0).applyQuaternion(
    bone.getWorldQuaternion(new T.Quaternion()).invert()));
  const delta=new T.Quaternion();
  function pose(bone,pitch=0,roll=0,twist=0){
    bones[bone].quaternion.copy(rest[bone]);
    if(pitch)bones[bone].quaternion.multiply(delta.setFromAxisAngle(lateral[bone],pitch));
    if(roll)bones[bone].quaternion.multiply(delta.setFromAxisAngle(forward[bone],roll));
    if(twist)bones[bone].quaternion.multiply(delta.setFromAxisAngle(vertical[bone],twist));
  }
  function decode(data,Type=Float32Array){
    return new Type(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
  }
  const textures={};
  for(const [id,data] of Object.entries(zombieAsset.textures)){
    const map=new T.TextureLoader().load(data);map.flipY=false;textures[id]=map;
  }
  const materials=zombieAsset.materials.map(part=>{
    const map=textures[part.color],surface=textures[part.surface]||null;
    map.colorSpace=T.SRGBColorSpace;
    return new T.MeshStandardMaterial({map,normalMap:textures[part.normal],
      roughnessMap:surface,roughness:.84,metalness:0,side:T.DoubleSide});
  });
  for(const part of zombieAsset.parts){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.BufferAttribute(decode(part.p),3));
    geometry.setAttribute("normal",new T.BufferAttribute(decode(part.n),3));
    geometry.setAttribute("uv",new T.BufferAttribute(decode(part.uv),2));
    geometry.setIndex(new T.BufferAttribute(decode(part.i,Uint16Array),1));
    if(part.j){
      geometry.setAttribute("skinIndex",new T.BufferAttribute(decode(part.j,Uint16Array),4));
      geometry.setAttribute("skinWeight",new T.BufferAttribute(decode(part.w),4));
      const body=new T.SkinnedMesh(geometry,materials[part.material]);
      model.add(body);
      body.bind(skeleton,new T.Matrix4());
      body.frustumCulled=false;
    }else{
      const attachment=new T.Matrix4().fromArray(part.matrix);
      attachment.premultiply(bones[part.bone].matrixWorld.clone().invert());
      geometry.applyMatrix4(attachment);
      bones[part.bone].add(new T.Mesh(geometry,materials[part.material]));
    }
  }
  const [minX,minY,minZ]=zombieAsset.min,[maxX,maxY,maxZ]=zombieAsset.max;
  const scale=1.77/(maxY-minY);
  model.scale.setScalar(scale);
  model.position.set(-(minX+maxX)*scale/2,-minY*scale,-(minZ+maxZ)*scale/2);
  const restingPosition=model.position.clone();
  const strikeTime=.39, attackDuration=.91;
  const stairRoute=[[hallX+.88,-2.05],[hallX-.88,-2.05],[hallX-.88,.69],[hallX-.88,1.57]];
  let routeIndex=0,landingPause=0,fallFloor=floorRise,enemyLocation="hall",pursuitAge=0;
  let impact=0;
  let hp=3, swing=0, cooldown=0, step=0, fall=0;
  const ray=new T.Raycaster();
  function reset(){
    root.position.set(hallX+.88,2*floorRise,1.74);
    routeIndex=0;landingPause=0;fallFloor=root.position.y;enemyLocation="hall";pursuitAge=0;
    root.rotation.set(0,0,0);
    for(const [i,bone] of bones.entries())bone.quaternion.copy(rest[i]);
    root.visible=true;
    impact=0;
    model.position.copy(restingPosition);
    hp=3;swing=cooldown=step=fall=0;
  }
  function stairSection(z,y){
    const landing=Math.round(y/(floorRise/2));
    if(Math.abs(z)>=stairEnd)return landing*2;
    return Math.floor(y/(floorRise/2))*2+1;
  }
  function nextPursuitTarget(player){
    const here=root.position;
    if(enemyLocation==="hall"){
      const destination=location==="hall"?[player.x,player.y-1.72,player.z]:
        [hallX,location==="street"?0:floorRise,2.77];
      const current=stairSection(here.z,here.y);
      const next=stairSection(destination[2],destination[1]);
      if(current===next)return {x:destination[0],z:destination[2]};
      const up=next>current;
      const flight=current%2!==0;
      const lower=Math.floor((current+(flight?0:(up?1:-1)))/2);
      const left=lower%2===0;
      const lane=hallX+(left?-.88:.88);
      const sign=(left?-1:1)*(up?1:-1);
      if(flight)return {x:lane,z:sign*1.83};
      return Math.abs(here.x-lane)>.10?{x:lane,z:-sign*1.92}:{x:lane,z:-sign*1.26};
    }
    if(enemyLocation==="apartment"){
      const target=location==="apartment"?{x:player.x,z:player.z}:{x:apartmentX,z:3.71};
      if((here.z<2.38)!==(target.z<2.38)){
        if(Math.abs(here.x-apartmentX)>.43)return {x:apartmentX,z:here.z<2.38?1.87:2.91};
        return {x:apartmentX,z:here.z<2.38?2.77:1.99};
      }
      return target;
    }
    return location==="street"?{x:player.x,z:player.z}:{x:7.43,z:streetDoor};
  }
  function moveToward(target,dt){
    const p=root.position,dx=target.x-p.x,dz=target.z-p.z,dist=Math.hypot(dx,dz);
    if(dist<.035){
      if(enemyLocation!==location){
        if(enemyLocation==="hall"){
          enemyLocation=location;
          if(location==="street")p.set(7.43,0,streetDoor);
          else p.set(apartmentX,0,3.54);
        }else{
          const floor=enemyLocation==="street"?0:floorRise;
          enemyLocation="hall";
          p.set(hallX,floor,2.66);
        }
      }
      return false;
    }
    const speed=Math.min(3.43,1.12+pursuitAge*.38);
    const length=Math.min(dist,dt*speed);
    const x=p.x+dx/dist*length,z=p.z+dz/dist*length;
    root.rotation.y=Math.atan2(dx,dz);
    if(enemyLocation==="hall"){
      const y=stairSurface(x,z,p.y);
      if(y===null)return false;
      p.set(x,y,z);
      return true;
    }
    const canMove=(x,z)=>!blocked(x,z)&&(enemyLocation==="street"
      ?Math.abs(x)<28.8&&Math.abs(z)<31.8
      :Math.abs(x-apartmentX)<apartmentWidth-.22&&Math.abs(z)<apartmentDepth-.22);
    const oldX=p.x,oldZ=p.z;
    if(canMove(x,p.z))p.x=x;
    if(canMove(p.x,z))p.z=z;
    if(p.x!==oldX||p.z!==oldZ)return true;
    const angle=Math.atan2(dx,dz);
    for(const delta of [.68,-.68,1.24,-1.24]){
      const sideX=p.x+Math.sin(angle+delta)*length,sideZ=p.z+Math.cos(angle+delta)*length;
      if(canMove(sideX,sideZ)){p.set(sideX,p.y,sideZ);return true;}
    }
    return false;
  }
  reset();
  return {
    reset,
    scareDistance(player,viewYaw){
      if(hp<=0||enemyLocation!==location)return null;
      const dx=root.position.x-player.x,dz=root.position.z-player.z;
      const distance=Math.hypot(dx,dz),height=Math.abs(player.y-root.position.y-1.72);
      if(height>.72||distance>2.42)return null;
      const facing=-(dx*Math.sin(viewYaw)+dz*Math.cos(viewYaw));
      if(distance>.86 && facing<=distance*.55)return null;
      return panFromHall(dx,dz,viewYaw);
    },
    hit(camera){
      if(hp<=0||enemyLocation!==location)return;
      camera.updateMatrixWorld();
      ray.setFromCamera(new T.Vector2(),camera);
      const hit=[ [.63,.22],[1.04,.23],[1.35,.245],[1.64,.137] ].some(([y,radius])=>{
        const center=root.position.clone();
        center.y+=y;
        const point=ray.ray.intersectSphere(new T.Sphere(center,radius),new T.Vector3());
        return point!==null&&point.distanceTo(camera.position)<=5.2;
      });
      if(!hit)return;
      hp--;
      if(hp===0)fallFloor=root.position.y;

      impact=.20;
    },
    update(dt,player,onHit){
      if(hp<=0){
        fall=Math.min(1,fall+dt*2.7);
        root.rotation.x=-1.48*T.MathUtils.smoothstep(fall,0,1);
        root.position.y=fallFloor+.2*fall;
        return;
      }
      if(landingPause>0){
        landingPause=Math.max(0,landingPause-dt);
        pose(2,.21,.08);
        pose(6,-.13,-.09);
        pose(8,.12);pose(21,-.19);
        return;
      }
      if(routeIndex<stairRoute.length){
        const [x,z]=stairRoute[routeIndex];
        const dx=x-root.position.x,dz=z-root.position.z,distance=Math.hypot(dx,dz);
        const rush=routeIndex===3;
        const travel=Math.min(distance,dt*(rush?3.05:2.08));
        if(distance>.001){
          root.rotation.y=Math.atan2(dx,dz);
          const nextX=root.position.x+dx/distance*travel;
          const nextZ=root.position.z+dz/distance*travel;
          const surface=stairSurface(nextX,nextZ,root.position.y);
          if(surface===null)return;
          root.position.set(nextX,surface,nextZ);
        }
        if(distance<=travel+.001){
          routeIndex++;
          if(routeIndex===3 && location==="hall" && Math.abs(player.y-floorRise-1.72)<.5){
            landingPause=.44;
            playHallCue(1,panFromHall(root.position.x-player.x,root.position.z-player.z,yaw),.54);
          }
        }
        const previousStep=step;
        step+=dt*(rush?12.4:7.7);
        if(Math.floor(previousStep/Math.PI)!==Math.floor(step/Math.PI)&&routeIndex!==1){
          if(location==="hall"){
            const offsetX=root.position.x-player.x,offsetZ=root.position.z-player.z;
            const distance3D=Math.hypot(offsetX,offsetZ,root.position.y-player.y+1.72);
            playHallCue(0,panFromHall(offsetX,offsetZ,yaw),Math.max(.15,.83-distance3D*.13));
          }
        }
        const gait=Math.sin(step);
        pose(2,rush?.27:.13,.06*gait);
        pose(6,-.08);
        pose(33,.33*gait);pose(37,-.35*gait);
        pose(34,Math.max(0,-gait)*.42);pose(38,Math.max(0,gait)*.38);
        pose(8,.12-gait*.13);pose(21,-.19+gait*.16);
        pose(9,-.15);pose(22,-.23);
        return;
      }
      pursuitAge+=dt;
      cooldown=Math.max(0,cooldown-dt);
      const target=nextPursuitTarget(player);
      const dx=player.x-root.position.x,dz=player.z-root.position.z;
      const distance=Math.hypot(dx,dz);
      const inReach=enemyLocation===location&&Math.abs(player.y-root.position.y-1.72)<.36;
      const canAttack=inReach&&distance<1.01;
      let moving=false;
      if(swing===0 && canAttack && cooldown===0){
        root.rotation.y=Math.atan2(dx,dz);
        swing=.001;
      }
      if(swing===0 && (!inReach||distance>.86)){
        moving=moveToward(target,dt);
        if(moving)step+=dt*9.5;
      }else if(inReach && (swing===0||swing<.23)){
        root.rotation.y=Math.atan2(dx,dz);
      }
      if(swing>0){
        const previous=swing;
        swing+=dt;
        if(previous<strikeTime && swing>=strikeTime && inReach && distance<1.20){
          const facing=(dx*Math.sin(root.rotation.y)+dz*Math.cos(root.rotation.y))/Math.max(.001,distance);
          if(facing>.62)onHit();
        }
        if(swing>=attackDuration){swing=0;cooldown=.34;}
      }

      // Anticipation, a quick forward strike, then a slower return to balance.
      const ease=(from,to)=>T.MathUtils.smoothstep(swing,from,to);
      const windup=ease(0,.24)*(1-ease(.24,.39));
      const strike=ease(.24,.39)*(1-ease(.41,.69));
      const recovery=ease(.41,.56)*(1-ease(.60,.91));
      const stride=moving?1:0;
      const left=Math.sin(step)*stride,right=-left;
      impact=T.MathUtils.damp(impact,0,8,dt);
      model.position.copy(restingPosition);
      model.position.z+=strike*.16-windup*.035;
      model.position.y-=windup*.044+strike*.023+recovery*.046;
      pose(1,windup*.11-strike*.075,windup*.055,-windup*.13+strike*.11);
      pose(2,.064-windup*.14+strike*.33+recovery*.11,
        impact+windup*.10-strike*.16,-windup*.26+strike*.33);
      pose(6,-.065+windup*.085-strike*.15,.044*Math.sin(step*.6)-strike*.09);
      pose(33,left*.34+windup*.09-strike*.24);
      pose(37,right*.29-windup*.13+strike*.095);
      pose(34,Math.max(0,-left)*.33+windup*.17+recovery*.20);
      pose(38,Math.max(0,-right)*.28+windup*.19+strike*.12);
      pose(8,-left*.15-windup*.21-strike*.35,windup*.13);
      pose(9,-windup*.44-strike*.32);
      pose(21,-right*.19+windup*.50-strike*1.04,-windup*.15+strike*.12,-windup*.21+strike*.22);
      pose(22,-windup*.64+strike*.12-recovery*.19);
      pose(23,-windup*.08+strike*.22);
    }
  };
}
const hallInfected=createHallInfected();
let playerHealth=100, hurtUntil=0;
const healthDisplay=document.getElementById("health");
const damageOverlay=document.getElementById("damage-overlay");
function takeDamage(){
  playerHealth=Math.max(0,playerHealth-25);
  hurtUntil=performance.now()+360;
  if(playerHealth>0)return;
  hallInfected.reset();
  encounterTime=0;
  scarePlayed=false;
  playerHealth=100;
  rounds=capacity;
  reloadLeft=0;
  updateAmmo();
  goThrough({to:"apartment"});
}

function stairSurface(x,z,previous){
  const local=x-hallX;
  if(Math.abs(local)>1.61||Math.abs(z)>3.02)return null;
  const levels=[];
  for(let f=0;f<5;f++){
    const y=f*floorRise;
    if(z>=stairEnd)levels.push(y);
    else if(z<=-stairEnd&&f<4)levels.push(y+floorRise/2);
    else if(z>-stairEnd&&z<stairEnd&&f<4&&Math.abs(local)>.24){
      const rise=(z+stairEnd)/(2*stairEnd)*floorRise/2;
      levels.push(local<0?y+floorRise/2-rise:y+floorRise/2+rise);
    }
  }
  const next=levels.find(level=>Math.abs(level-previous)<.29);
  return next??null;
}
const carTrunk=buildBurntLada(scene,obstacles);
function createPlayerBody(){
  const body=new T.Group();
  body.name="Главный герой";
  scene.add(body);
  const coat=weatheredMaterial(0x59604e), denim=weatheredMaterial(0x484e50);
  const boots=weatheredMaterial(0x40382e), sole=new T.MeshStandardMaterial({color:0x282926,roughness:.96});
  const stitching=new T.MeshStandardMaterial({color:0x777762,roughness:1});
  const skin=new T.MeshStandardMaterial({color:0xb78a76,roughness:.75});
  const joint=(parent,x,y,z)=>{
    const part=new T.Group();part.position.set(x,y,z);parent.add(part);return part;
  };
  function piece(parent,g,mat,x,y,z){
    const mesh=new T.Mesh(g,mat);
    mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function oval(parent,mat,x,y,z,w,h,d){
    const mesh=piece(parent,new T.SphereGeometry(1,20,16),mat,x,y,z);
    mesh.scale.set(w,h,d);return mesh;
  }
  function capsule(parent,mat,x,y,z,r,length,depth=1){
    const mesh=piece(parent,new T.CapsuleGeometry(r,length,8,16),mat,x,y,z);
    mesh.scale.z=depth;return mesh;
  }
  const upper=joint(body,0,.92,0);
  oval(upper,denim,0,-.015,.007,.21,.139,.135);
  capsule(upper,coat,0,.244,0,.20,.21,.66);
  oval(upper,coat,0,.414,-.004,.244,.157,.129);
  oval(upper,coat,0,.034,.003,.195,.076,.135);
  const zipper=piece(upper,new T.CylinderGeometry(.006,.006,.42,8),stitching,0,.239,-.128);
  zipper.rotation.x=.06;
  for(const side of [-1,1]){
    const flap=oval(upper,coat,side*.116,.15,-.105,.075,.09,.028);
    flap.rotation.z=side*.19;
  }

  // The head and world-space arms are available for an external camera.
  // First person uses the hands already attached to the weapon.
  const head=joint(upper,0,.64,0);
  oval(head,skin,0,-.115,0,.061,.101,.063);
  oval(head,skin,0,0,-.015,.086,.117,.091);
  oval(head,boots,0,.056,-.006,.087,.069,.089);
  oval(head,skin,0,-.023,-.101,.022,.033,.027);
  const legs=[];
  for(const side of [-1,1]){
    const shoulder=joint(upper,side*.222,.409,0);
    shoulder.rotation.z=side*.14;
    capsule(shoulder,coat,0,-.115,0,.076,.19);
    const elbow=joint(shoulder,0,-.245,0);
    capsule(elbow,coat,0,-.097,-.006,.058,.146);
    oval(elbow,skin,0,-.23,-.01,.047,.077,.034);
    shoulder.traverse(object=>object.layers.set(1));
    const thigh=joint(body,side*.104,.89,.008);
    capsule(thigh,denim,0,-.168,0,.091,.224,.89);
    const knee=joint(thigh,0,-.396,0);
    capsule(knee,denim,0,-.163,0,.071,.232,.90);
    capsule(knee,boots,0,-.317,-.005,.074,.09,.98);
    oval(knee,boots,0,-.414,-.079,.088,.072,.149);
    oval(knee,sole,0,-.464,-.083,.089,.024,.153);
    for(let i=0;i<4;i++){
      const lace=piece(knee,new T.CylinderGeometry(.0035,.0035,.073,6),stitching,0,-.363+i*.010,-.152+i*.014);
      lace.rotation.z=Math.PI/2;
    }
    legs.push({thigh,knee});
  }
  head.traverse(object=>object.layers.set(1));

  let cycle=0, motion=0;
  return {
    update(dt,position,yaw,pitch,speed){
      body.visible=pitch<-.34;
      body.position.set(position.x+Math.sin(yaw)*.21,position.y-1.72,position.z+Math.cos(yaw)*.21);
      body.rotation.y=yaw;
      cycle+=dt*(speed>4?12:8);
      motion=T.MathUtils.damp(motion,Math.min(1,speed/3.2),12,dt);
      const gait=Math.sin(cycle)*motion;
      upper.rotation.z=gait*.028;
      for(const [i,leg] of legs.entries()){
        const stride=i===0?gait:-gait;
        leg.thigh.rotation.x=stride*.40;
        leg.knee.rotation.x=.035+Math.max(0,-stride)*.39;
      }
    }
  };
}
const playerBody=createPlayerBody();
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
const keys=new Set();let active=false,pitch=0,yaw=.91,shotAge=1,bob=0;
const capacity=8, reloadDuration=1.83;
let reloadFromEmpty=false;
const ammoDisplay=document.getElementById('ammo');
let rounds=capacity, reloadLeft=0, weaponEquipped=true;
let audio, shotSound, shotLoading, shotOutput, roomEffects, reloadSounds;
function updateAmmo(){
  ammoDisplay.textContent=!weaponEquipped?'—':reloadLeft>0?'Перезарядка…':rounds===0?'0 / ∞ · R — перезарядить':rounds+' / ∞';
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
function panFromHall(dx,dz,angle){
  const right=dx*Math.cos(angle)-dz*Math.sin(angle);
  return T.MathUtils.clamp(right/Math.max(.25,Math.hypot(dx,dz)),-.85,.85);
}
let hallwaySounds;
function playHallCue(index,pan,volume=1){
  if(!audio||audio.state!=="running")return;
  if(!hallwaySounds){
    hallwaySounds=[.32,.56,.63,.54,.24].map((length,kind)=>{
      const rate=audio.sampleRate;
      const buffer=audio.createBuffer(1,Math.ceil(rate*length),rate);
      const samples=buffer.getChannelData(0);
      let muffled=0,grain=0,phase=0;
      for(let i=0;i<samples.length;i++){
        const t=i/rate,n=Math.random()*2-1;
        muffled+=.032*(n-muffled);
        grain+=.17*(n-grain);
        const grit=grain-muffled;
        phase+=(91-51*t+9*Math.sin(t*41)+muffled*28)*Math.PI*2/rate;
        const voice=Math.tanh(2.4*(Math.sin(phase)+.47*Math.sin(phase*2)+
          .29*Math.sin(phase*4.02)+.13*Math.sin(phase*6.13)));
        const throat=voice*(.52+.48*Math.sin(t*83+phase*.14)**2)+(n-grain)*.19;
        if(kind===0){
          const thud=Math.sin(t*2*Math.PI*62)*.19*Math.exp(-t*36);
          const scrape=grit*(.68+.26*Math.cos(t*118))*Math.exp(-t*18)*.62;
          samples[i]=(thud+scrape)*Math.min(1,t/.004);
        }else if(kind===1||kind===2){
          const close=kind===2;
          const fade=Math.min(1,t/(close?.012:.13))*Math.max(0,1-t/length)**(close?1.7:1.2);
          const strike=close?(grit*.30+Math.sin(t*2*Math.PI*74)*.32)*Math.exp(-t*29):0;
          samples[i]=Math.tanh(strike+throat*fade*(close?.63:.22));
        }else if(kind===3){
          const tail=Math.max(0,t-.039);
          const slam=Math.sin(t*2*Math.PI*84)*Math.exp(-t*33)*.46+grit*Math.exp(-t*23)*.46;
          const latch=t>.039?Math.sin(tail*2*Math.PI*485)*Math.exp(-tail*58)*.15:0;
          samples[i]=(slam+latch)*Math.min(1,t/.004);
        }else{
          const flicker=.28+.72*(Math.sin(t*233)**4);
          samples[i]=(n-grain)*flicker*.31*Math.exp(-t*15)*Math.min(1,t/.005);
        }
      }
      return buffer;
    });
  }
  const source=audio.createBufferSource(),stereo=audio.createStereoPanner();
  source.buffer=hallwaySounds[index];
  stereo.pan.value=pan;
  const level=audio.createGain();level.gain.value=volume;
  source.connect(stereo).connect(level).connect(shotOutput);
  if(roomEffects?.[1]){
    const reflections=audio.createGain();reflections.gain.value=.18;
    level.connect(reflections).connect(roomEffects[1]);
  }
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
  const indoors=location!=="street"||(position.x>8.6 && position.x<22.6 && Math.abs(position.z+8)<6.25);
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
const sensitivitySlider=document.getElementById("mouse-sensitivity");
const sensitivityValue=document.getElementById("sensitivity-value");
const sensitivityKey="fps-game.mouse-sensitivity";
let mouseSensitivity=100;
try{
  const saved=localStorage.getItem(sensitivityKey);
  const number=Number(saved);
  if(saved!==null&&Number.isFinite(number))mouseSensitivity=T.MathUtils.clamp(number,25,250);
}catch{}
sensitivitySlider.value=mouseSensitivity;
sensitivityValue.textContent=mouseSensitivity+"%";
sensitivitySlider.addEventListener("input",()=>{
  mouseSensitivity=sensitivitySlider.valueAsNumber;
  sensitivityValue.textContent=mouseSensitivity+"%";
  try{localStorage.setItem(sensitivityKey,String(mouseSensitivity));}catch{}
});
function setPlaying(value){
  active=value;
  viewportMouse=null;
  if(value&&!introStarted){introStarted=true;introUntil=performance.now()+12500;}
  keys.clear();
  resetTouch();
  document.body.classList.toggle('play',value);
  document.body.classList.toggle('paused',introStarted&&!value);
  start.textContent='Продолжить';
}
let hadPointerLock=false;
let viewportMouse=null;
const fullscreenButton=document.getElementById("fullscreen");
const viewStatus=document.getElementById("view-status");
let viewStatusUntil=0;
function viewMessage(text){
  viewStatus.textContent=text;
  viewStatusUntil=performance.now()+4000;
}
async function captureMouse(){
  if(!view.requestPointerLock)return;
  try { await view.requestPointerLock(); }
  catch { /* Continue without pointer lock. */ }
}
fullscreenButton.onclick=async ()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
    else viewMessage("Полноэкранный режим недоступен в этом окне.");
  }catch{viewMessage("Полноэкранный режим недоступен в этом окне.");}
};
document.addEventListener("fullscreenchange",()=>{
  const fullscreen=Boolean(document.fullscreenElement);
  document.body.classList.toggle("game-fullscreen",fullscreen);
  fullscreenButton.textContent=fullscreen?"Выйти из полного экрана":"На весь экран";
  viewportMouse=null;
  resize();
});
start.onclick=async event=>{
  if(event.pointerType==="touch")document.body.classList.add("touch-input");
  setPlaying(true);
  try { enableAudio(); } catch(error) { console.warn(error); }
  if(!document.body.classList.contains("touch-input"))await captureMouse();
};
document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===view;
  if(hadPointerLock && !locked)setPlaying(false);
  hadPointerLock=locked;
  viewportMouse=null;
});
const inventory=document.getElementById("inventory");
const inventoryGrid=document.getElementById("inventory-grid");
const inventoryItem=document.getElementById("inventory-item");
const weaponSlot=document.getElementById("weapon-slot");
const weaponSlotValue=document.getElementById("weapon-slot-value");
const inventoryLocation=document.getElementById("inventory-location");
const inventoryTransfer=document.getElementById("inventory-transfer");
let resumeAfterInventory=false;
for(let i=0;i<24;i++){
  const cell=document.createElement("span");
  cell.className="inventory-cell";
  cell.setAttribute("aria-hidden","true");
  inventoryGrid.append(cell);
}
function refreshInventory(){
  weaponSlotValue.textContent=weaponEquipped?"ПМ":"Пусто";
  weaponSlot.disabled=!weaponEquipped;
  inventoryItem.hidden=weaponEquipped;
  inventoryLocation.textContent=weaponEquipped?"В руках":"В рюкзаке";
  inventoryTransfer.textContent=weaponEquipped?"Убрать в рюкзак":"Экипировать";
}
function openInventory(){
  resumeAfterInventory=active;
  setPlaying(false);
  if(document.pointerLockElement===view){
    hadPointerLock=false;
    document.exitPointerLock();
  }
  refreshInventory();
  document.body.classList.add("inventory-open");
  inventory.showModal();
}
function closeInventory(){
  inventory.close();
  document.body.classList.remove("inventory-open");
  if(resumeAfterInventory){
    setPlaying(true);
    if(!document.body.classList.contains("touch-input"))captureMouse();
  }
  resumeAfterInventory=false;
}
document.getElementById("inventory-close").onclick=closeInventory;
inventory.addEventListener("cancel",event=>{
  event.preventDefault();
  closeInventory();
});
weaponSlot.onclick=()=>inventoryTransfer.focus();
inventoryItem.onclick=()=>inventoryTransfer.focus();
inventoryTransfer.onclick=()=>{
  weaponEquipped=!weaponEquipped;
  arm.visible=weaponEquipped;
  if(!weaponEquipped){
    reloadLeft=0;
    shotAge=1;
  }
  updateAmmo();
  refreshInventory();
};
function availableDoor(){
  const p=camera.position;
  if(location==="street"){
    const z=entrance.doors.find(z=>p.x<=entrance.x &&
      Math.hypot(p.x-entrance.x,p.z-z)<entrance.range);
    return z===undefined?null:{to:"hall",label:"Войти в подъезд",z};
  }
  if(location==="apartment"){
    return Math.abs(p.x-apartmentX)<.88&&p.z>3.32?{to:"hall",label:"Выйти в подъезд"}:null;
  }
  if(Math.abs(p.x-hallX)>.79||p.z<2.10)return null;
  if(Math.abs(hallFeet)<.15)return {to:"street",label:"Выйти на улицу"};
  if(Math.abs(hallFeet-floorRise)<.15)return {to:"apartment",label:"Войти в квартиру № "+apartmentNumbers[1][2]};
  return null;
}
function goThrough(door){
  const from=location;
  location=door.to;
  if(door.z!==undefined)streetDoor=door.z;
  if(location==="street"){
    camera.position.set(7.43,1.72,streetDoor);
    yaw=Math.PI/2;
  }else if(location==="apartment"){
    camera.position.set(apartmentX,1.72,3.68);
    yaw=0;
  }else if(from==="street"){
    hallFeet=0;
    camera.position.set(hallX,1.72,2.65);
    yaw=0;
  }else{
    hallFeet=floorRise;
    camera.position.set(hallX,1.72+hallFeet,2.65);
    yaw=0;
  }
  pitch=0;
  keys.clear();
  resetTouch();
  document.querySelector("header h1").textContent={
    apartment:"Квартира",hall:"Подъезд",street:"Городская улица"
  }[location];
}
onkeydown=e=>{
  if(e.code==="KeyI" && !e.repeat && introStarted){
    e.preventDefault?.();
    if(inventory.open)closeInventory();
    else openInventory();
    return;
  }
  if(inventory.open)return;
  if(active && e.code==="KeyE" && !e.repeat){
    const door=availableDoor();
    if(door)goThrough(door);
    else if(location==="street" && carTrunk.nearby(camera.position))carTrunk.toggle();
    return;
  }
  if(e.code==='Escape' && active){
    setPlaying(false);
    if(document.pointerLockElement===view)document.exitPointerLock();
  }
  else if(active && weaponEquipped && e.code==='KeyR' && !e.repeat && rounds<capacity && reloadLeft===0){
    reloadFromEmpty=rounds===0;
    reloadLeft=reloadDuration;
    updateAmmo();
  } else if(active) keys.add(e.code);
};
onkeyup=e=>keys.delete(e.code);onblur=()=>keys.clear();

function shoot(){
  if(!active || !weaponEquipped || shotAge<.2 || rounds===0 || reloadLeft>0)return;
  rounds--;
  shotAge=0;
  hallInfected.hit(camera);
  playShot();
  updateAmmo();
}
view.addEventListener('pointerdown',event=>{
  if(!active)return;
  if(event.pointerType==='mouse'){
    if(event.button===2&&document.pointerLockElement!==view)captureMouse();
    if(event.button===0)shoot();
    return;
  }
  if(lookTouch)return;
  document.body.classList.add('touch-input');
  lookTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
  view.setPointerCapture(event.pointerId);
});
view.addEventListener('contextmenu',event=>{if(active)event.preventDefault();});
view.addEventListener('pointerleave',()=>{viewportMouse=null;});
view.addEventListener('pointermove',event=>{
  if(!active)return;
  if(event.pointerType==='mouse'){
    if(document.fullscreenElement && document.pointerLockElement!==view){
      viewportMouse={x:event.clientX,y:event.clientY};
    }
    lookBy(event.movementX,event.movementY,.002*mouseSensitivity/100);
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
function free(x,z){
  if(location==="street")return Math.abs(x)<29&&Math.abs(z)<32&&!blocked(x,z);
  return Math.abs(x-apartmentX)<apartmentWidth-.29&&Math.abs(z)<apartmentDepth-.29&&!blocked(x,z);
}
function resize(){
  const width=Math.max(1,view.clientWidth),height=Math.max(1,view.clientHeight);
  const maxRenderPixels=2304000;
  const scale=Math.min(window.devicePixelRatio||1,1.35,Math.sqrt(maxRenderPixels/(width*height)));
  renderer.setPixelRatio(scale);
  renderer.setSize(width,height,false);
  camera.aspect=width/height;
  arm.position.x=.15*Math.min(1,camera.aspect/1.35);
  camera.updateProjectionMatrix();
}
// First-person geometry moves with the camera and must not enter the cached world shadows.
arm.traverse(object=>{object.castShadow=false;});
onresize=resize;resize();
const clock=new T.Clock();
renderer.setAnimationLoop(()=>{
  const dt=Math.min(.04,clock.getDelta());
  const previousX=camera.position.x,previousZ=camera.position.z;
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
    if(location==="hall"){
      const alongX=stairSurface(x,p.z,hallFeet);
      if(alongX!==null){p.x=x;hallFeet=alongX;}
      const alongZ=stairSurface(p.x,z,hallFeet);
      if(alongZ!==null){p.z=z;hallFeet=alongZ;}
      p.y=1.72+hallFeet;
    }else{
      if(free(x,p.z))p.x=x;
      if(free(p.x,z))p.z=z;
    }
    if(dx||dz)bob+=dt*(running?14:9);
    
  }
  const inHall=location==="hall";
  if(active && inHall && (encounterTime>0||Math.abs(hallFeet-floorRise)<.3)){
    const previous=encounterTime;
    encounterTime=Math.min(60,encounterTime+dt);
    if(previous<.10 && encounterTime>=.10)playHallCue(3,.58,.68);
    if(previous<.34 && encounterTime>=.34)playHallCue(4,.10,.46);
  }
  if(active&&encounterTime>=chaseBegins)hallInfected.update(dt,camera.position,takeDamage);
  const stairBlackout=T.MathUtils.smoothstep(encounterTime,.26,.54);
  encounterLamp.intensity=12-stairBlackout*11.05;
  const darkHall=inHall?stairBlackout:0;
  sky.intensity=1.65-darkHall*1.19;
  sun.intensity=1.25-darkHall*1.16;
  if(healthDisplay.value!==playerHealth)healthDisplay.value=playerHealth;
  const hurt=active&&performance.now()<hurtUntil;
  if(damageOverlay.hidden===hurt)damageOverlay.hidden=!hurt;
  if(viewStatus.textContent&&performance.now()>viewStatusUntil)viewStatus.textContent="";
  if(active && viewportMouse && document.fullscreenElement && document.pointerLockElement!==view){
    const edge=40;
    const edgeFactor=(coordinate,size)=>Math.max(0,1-(size-coordinate)/edge)-Math.max(0,1-coordinate/edge);
    const rate=dt*560;
    lookBy(edgeFactor(viewportMouse.x,innerWidth)*rate,edgeFactor(viewportMouse.y,innerHeight)*rate,.002*mouseSensitivity/100);
  }
  const scarePan=active && inHall && encounterTime>=chaseBegins && !scarePlayed
    ?hallInfected.scareDistance(camera.position,yaw):null;
  if(scarePan!==null){
    scarePlayed=true;

    playHallCue(2,scarePan,.92);
  }
  camera.rotation.set(pitch,yaw,0,'YXZ');
  const travelled=Math.hypot(camera.position.x-previousX,camera.position.z-previousZ);
  playerBody.update(dt,camera.position,yaw,pitch,travelled<.45?travelled/Math.max(dt,.001):0);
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
  if(carTrunk.update(dt))renderer.shadowMap.needsUpdate=true;
  const door=active?availableDoor():null;
  const hint=door?"E  ·  "+door.label:
    active && location==="street" && carTrunk.nearby(camera.position)?carTrunk.hint:"";
  document.getElementById("radio-caption").hidden=
    !(active && location==="apartment" && performance.now()<introUntil);
  if(entranceHint.textContent!==hint)entranceHint.textContent=hint;
  cloudDome.position.copy(camera.position);
  try {
    renderer.render(scene,camera);
  } catch(error) {
    renderer.setAnimationLoop(null);
    reportGameStartup(error);
    return;
  }
  if(start.disabled){
    start.disabled=false;
    startupStatus.textContent="";
  }
});
} catch(error) {
  reportGameStartup(error);
}
