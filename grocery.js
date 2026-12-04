// Shop coordinates follow the player entering from the street: x is depth,
// z runs along the displays. The doorway is centred at the local origin.
function buildGrocery(scene, obstacles) {
  const T = THREE;
  const shop = new T.Group();
  shop.position.set(8.6, 0, -8);
  scene.add(shop);
  let seed = 227;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const materials = new Map(), batches = new Map();
  const block = new T.BoxGeometry(), round = new T.CylinderGeometry(.5,.5,1,16);
  const oval = new T.SphereGeometry(.5,12,8), matrix = new T.Object3D();
  function paint(color) {
    if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.72}));
    return materials.get(color);
  }
  function part(x,y,z,w,h,d,material,shape=block,angle=0,tilt=0) {
    if (typeof material==='number') material=paint(material);
    const key=shape.uuid+material.uuid;
    if (!batches.has(key)) batches.set(key,{shape,material,instances:[]});
    matrix.position.set(x,y,z); matrix.rotation.set(tilt,angle,0); matrix.scale.set(w,h,d);
    matrix.updateMatrix();
    batches.get(key).instances.push(matrix.matrix.clone());
  }
  function barrier(x,z,w,d) {
    obstacles.push([shop.position.x+x,shop.position.z+z,w/2+.24,d/2+.24]);
  }
  function canvasMap(w,h,draw) {
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h; draw(canvas.getContext('2d'),w,h);
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=4;
    return texture;
  }
  function panel(x,y,z,w,h,angle,map,lit=false) {
    const material=lit?new T.MeshBasicMaterial({map}):new T.MeshStandardMaterial({map,roughness:.78});
    const p=new T.Mesh(new T.PlaneGeometry(w,h),material);
    p.rotation.y=angle; p.position.set(x,y,z); shop.add(p);
  }
  const front=-Math.PI/2, cream=0xd4cbb9, anthracite=0x323837, wine=0x9b3738;
  const stainless=new T.MeshStandardMaterial({color:0xbfc4c1,roughness:.36,metalness:.3});
  const luminous=paint(0x807d72);
  function lettering(text,bg,fg,size=83) {
    return canvasMap(768,128,(c,w,h)=>{
      c.fillStyle=bg;c.fillRect(0,0,w,h);
      c.fillStyle=fg;c.font='bold '+size+'px Arial';c.textAlign='center';c.textBaseline='middle';
      c.fillText(text,w/2,h/2+3,w*.93);
    });
  }
  // Clay brick with staggered courses, pitted faces, and a mortar lip.
  const masonry=canvasMap(512,512,c=>{
    c.fillStyle='#9c9585';c.fillRect(0,0,512,512);
    for(let row=0;row<16;row++)for(let col=-1;col<6;col++){
      const x=col*104+(row%2)*52,y=row*32;
      const tone=Math.floor(110+random()*35);
      c.fillStyle='rgb('+tone+','+(tone-12)+','+(tone-25)+')';
      c.fillRect(x+1,y+2,101,28);
      c.fillStyle='#51483b55';c.fillRect(x+1,y+29,100,2);
    }
    for(let i=0;i<19000;i++){
      c.fillStyle=i%2?'#36281822':'#f1e4c522';c.fillRect(random()*512,random()*512,2,1.5);
    }
  });
  function wall(x,z,w,d){
    const geometry=new T.BoxGeometry(w,3.8,d),uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++){
      const face=Math.floor(i/4);
      uv.setXY(i,uv.getX(i)*(face<2?d:w)/1.9,uv.getY(i)*3.8/1.9);
    }
    masonry.wrapS=masonry.wrapT=T.RepeatWrapping;
    const m=new T.Mesh(geometry,new T.MeshStandardMaterial({map:masonry,bumpMap:masonry,bumpScale:.023}));
    m.position.set(x,1.94,z);m.castShadow=m.receiveShadow=true;shop.add(m);barrier(x,z,w,d);
  }
  wall(14,0,.24,12.7);wall(7,-6.25,14,.23);wall(7,6.25,14,.23);
  const terrazzo=canvasMap(256,256,c=>{
    c.fillStyle='#b8b2a1';c.fillRect(0,0,256,256);
    for(let row=0;row<2;row++)for(let col=0;col<2;col++){
      c.save();c.translate(col*128+64,row*128+64);
      c.rotate((row+col)%2*Math.PI/2);
      c.beginPath();c.rect(-63,-63,126,126);c.clip();
      c.fillStyle='#6d6c61';
      for(let i=-128;i<=128;i+=19){
        c.beginPath();c.moveTo(i,-64);c.lineTo(i+9,-64);
        c.lineTo(i+73,0);c.lineTo(i+9,64);
        c.lineTo(i,64);c.lineTo(i+64,0);c.closePath();c.fill();
      }
      c.restore();
    }
    for(let i=0;i<6200;i++){
      c.fillStyle=i%2?'#50463922':'#b8aa9822';
      c.fillRect(random()*256,random()*256,2,1.3);
    }
  });
  terrazzo.wrapS=terrazzo.wrapT=T.RepeatWrapping;terrazzo.repeat.set(13,12);
  const floor=new T.Mesh(new T.PlaneGeometry(14.2,12.7),new T.MeshStandardMaterial({map:terrazzo,roughness:.56}));
  floor.rotation.x=-Math.PI/2;floor.position.set(7,.058,0);floor.receiveShadow=true;shop.add(floor);
  part(7,3.83,0,14.48,.24,12.95,cream);
  part(7,3.98,0,14.58,.075,13.04,anthracite);
  for(const z of [-5.8,-3.9,-2,0,2,3.9,5.8])part(7,3.696,z,13.95,.016,.018,0xa69f91);
  for(const x of [1.8,5.05,8.35,11.65])for(const z of [-3.35,1.65]){
    part(x,3.63,z,.36,.115,1.9,0x93968f);
    part(x,3.564,z,.31,.025,1.84,luminous);
  }
  for(const z of [-3.15,3.3]){
    part(7.5,3.48,z,12.05,.23,.46,0x94948b);
    for(let x=2;x<13.45;x+=1.17)part(x,3.477,z,.03,.245,.47,0x757970);
  }
  for(const x of [3.15,9.7]){
    part(x,3.43,-3.15,.42,.06,.36,anthracite);
    for(let i=0;i<7;i++)part(x,3.39,-3.295+i*.047,.36,.015,.013,0x94968d);
  }
  // Glazed street wall, continuous fascia, recessed and hinged entry.
  const glass=new T.MeshStandardMaterial({color:0x9abbc0,transparent:true,opacity:.23,side:T.DoubleSide,roughness:.17,depthWrite:false});
  for(const side of [-1,1]){
    const z=side*3.69;
    part(0,.27,z,.27,.46,5.05,0x888b84);barrier(0,z,.23,5.05);
    for(const offset of [-1.665,0,1.665]){
      const pane=new T.Shape();
      pane.moveTo(-.8,0);
      for(let i=0;i<9;i++)pane.lineTo(-.8+i*.2,.04+random()*.32);
      pane.lineTo(.8,0);pane.closePath();
      const shards=new T.Mesh(new T.ShapeGeometry(pane),glass);
      shards.rotation.y=front;shards.position.set(0,.52,z+offset);shop.add(shards);
    }
    part(-.03,.49,z,.13,.074,5.1,stainless);
    for(let i=0;i<5;i++){
      part(-.14,.28,z-2+i,.016,.43,.018,0x6a6d65);
      part(-.144,.61,z-1.82+i*.83,.14,.012,.14,
        i%2?0x7d983f:0xa34137,round,0,Math.PI/2);
    }
    for(const offset of [-2.5,-.83,.83,2.5])part(-.005,1.62,z+offset,.12,2.23,.066,anthracite);
    part(-.02,2.39,z,.11,.053,5.06,anthracite);
  }
  for(const z of [-6.18,6.18])part(-.04,1.43,z,.36,2.84,.20,cream);
  part(.02,3.17,0,.39,.99,12.58,0x457a43);
  part(-.19,3.69,0,.11,.045,12.66,cream);
  part(-.49,2.71,0,1.35,.14,12.86,anthracite);
  part(-1.12,2.715,0,.085,.15,12.89,wine);
  for(const z of [-5,-2,1,4])part(-.85,2.63,z,.08,.019,.54,luminous);
  const fascia=canvasMap(2048,192,(c,w,h)=>{
    c.fillStyle='#458349';c.fillRect(0,0,w,h);
    c.fillStyle='#3c7342';c.fillRect(0,h-12,w,12);
    c.fillStyle='#315d37';for(let x=112;x<w;x+=192)c.fillRect(x,0,2,h);
    c.fillStyle='#af3335';c.beginPath();c.arc(135,85,56,0,Math.PI*2);c.fill();
    c.fillStyle='#ede8dc';c.font='bold 92px Arial';c.textAlign='center';c.fillText('5',135,117);
    c.fillStyle='#426b45';c.beginPath();c.ellipse(163,33,23,10,-.58,0,Math.PI*2);c.fill();
    c.textAlign='left';c.fillStyle='#f0eee3';c.font='bold 109px Arial';c.fillText('Пятёрочка',225,120);
    c.font='36px Arial';c.textAlign='right';c.fillText('ЕЖЕДНЕВНО',1980,77);
    c.font='bold 40px Arial';c.fillText('08 — 22',1980,126);
    for(let i=0;i<950;i++){
      c.fillStyle=i%2?'#73685717':'#d3c8b011';c.fillRect(random()*w,random()*h,2+random()*11,1+random()*3);
    }
  });
  panel(-.182,3.18,0,12.42,.97,front,fascia);
  // Side elevation facing the crossing.
  part(7,3.13,6.39,14.4,.91,.12,0x477d45);
  panel(4.5,3.15,6.456,4.1,.64,0,lettering('Пятёрочка','#477d45','#f0eee3'));
  // Delivery access and an exterior cooling unit on the side street.
  part(7.76,1.14,6.382,1.18,2.18,.065,anthracite);
  part(7.76,1.14,6.426,1.07,2.05,.05,0x646a60);
  part(8.13,1.09,6.467,.11,.035,.05,stainless);
  part(7.77,.10,6.53,1.32,.095,.34,0x989387);
  part(5.89,2.24,6.56,1.32,.69,.34,0xb5b7a9);
  for(let i=0;i<13;i++)part(5.36+i*.05,2.24,6.74,.026,.51,.025,0x5b625b);
  for(let i=0;i<8;i++)part(6.26,2.03+i*.05,6.738,.31,.022,.018,0x767d73);
  for(const x of [5.43,6.26])part(x,1.83,6.51,.072,.10,.46,0x68706e);
  part(9.50,1.79,6.44,.098,3.54,.098,stainless,round);
  for(const z of [-1.12,1.12])part(0,1.36,z,.14,2.60,.085,anthracite);
  part(.56,1.32,-1.06,1.08,2.43,.035,glass);
  for(const x of [.04,1.07])part(x,1.32,-1.06,.062,2.48,.065,anthracite);
  for(const y of [.12,2.54])part(.56,y,-1.06,1.08,.065,.065,anthracite);
  part(.92,1.16,-.995,.035,.43,.045,stainless);
  barrier(.55,-1.06,1.04,.05);
  for(const side of [-1,1]){
    for(const x of [-1.08,-.24])part(x,.40,side*1.03,.038,.76,.038,stainless,round);
    for(const y of [.34,.74])part(-.66,y,side*1.03,.89,.036,.036,stainless);
  }
  part(.36,.065,0,1.28,.014,1.7,0x303536);
  for(let i=0;i<16;i++)part(-.22+i*.078,.075,0,.021,.009,1.65,0x585852);
  const ads=canvasMap(512,640,(c,w,h)=>{
    c.fillStyle='#e9e0ca';c.fillRect(0,0,w,h);c.fillStyle='#9a302b';c.fillRect(0,0,w,115);
    c.fillStyle='#fff1d3';c.font='bold 60px Arial';c.fillText('СЕГОДНЯ',40,78);
    c.fillStyle='#313c31';c.font='bold 49px Georgia';c.fillText('Яблоки',39,196);
    c.fillStyle='#768348';c.beginPath();c.ellipse(258,336,101,88,-.1,0,7);c.fill();
    c.fillStyle='#c55638';c.beginPath();c.ellipse(200,350,89,85,.12,0,7);c.fill();
    c.fillStyle='#4b4b30';c.fillRect(207,252,9,35);
    c.fillStyle='#9a302b';c.font='bold 98px Arial';c.fillText('119 ₽',37,560);
    c.fillStyle='#414138';c.font='25px Arial';c.fillText('ЗА КИЛОГРАММ',41,608);
  });
  panel(-.06,1.59,2.03,.58,.76,front,ads);
  // Closed refrigerator bank with lit shelves, under-kick vents and pulls.
  const coolStrip=paint(0x737b77);
  const atlas=new T.TextureLoader().load(groceryLabels);
  atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
  const printed=new T.MeshStandardMaterial({map:atlas,roughness:.69});
  const cartons=[], tins=[];
  for(let id=0;id<16;id++){
    const shape=block.clone(),uv=shape.attributes.uv;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,((id%4)+.012+.976*uv.getX(i))/4,(3-Math.floor(id/4)+.012+.976*uv.getY(i))/4);
    }
    cartons.push(shape);
    const can=round.clone(),wrap=can.attributes.uv;
    for(let i=0;i<wrap.count;i++){
      wrap.setXY(i,((id%4)+.015+.97*wrap.getX(i))/4,(3-Math.floor(id/4)+.015+.97*wrap.getY(i))/4);
    }
    tins.push(can);
  }
  function stock(x,y,z,id,width,height,depth,angle=0){
    if(id===12 || id===13){
      const size=width*.94, h=height*.68;
      part(x,y+h/2,z,size,h,size,printed,tins[id],angle);
      part(x,y+h,z,size,.008,size,stainless,round);
    }else if(id===5 || id===6){
      const size=width*.79;
      const tint=id===5?0x879149:0x903839;
      part(x,y+height*.31,z,size,height*.62,size,printed,tins[id],angle);
      part(x,y+height*.64,z,size,height*.25,size,tint,oval);
      part(x,y+height*.77,z,size*.39,height*.13,size*.39,tint,round);
      part(x,y+height*.855,z,size*.46,height*.053,size*.46,cream,round);
    }else{
      part(x,y+height/2,z,depth,height,width,printed,cartons[id],angle);
    }
  }
  const ticket=canvasMap(256,96,c=>{
    c.fillStyle='#f6edd1';c.fillRect(0,0,256,96);c.fillStyle='#333732';
    c.font='bold 47px Arial';c.fillText('89,90',8,67);
    for(let i=0;i<26;i++)c.fillRect(153+i*3,40,1+i%2,31);
    c.font='14px Arial';c.fillText('Цена за единицу',8,19);
  });
  const priceMat=new T.MeshStandardMaterial({map:ticket,roughness:.83});
  const labelPlane=new T.PlaneGeometry();
  for(let bay=0;bay<5;bay++){
    const z=-4.85+bay*1.28,x=13.38;
    part(x,1.34,z,.79,2.53,1.29,0x3e4948);barrier(x,z,.8,1.28);
    part(x-.412,1.34,z,.04,1.94,1.19,0xa8babc);
    part(x-.65,.24,z,.54,.24,1.27,anthracite);
    for(let i=0;i<4;i++)part(x-.925,.175+i*.043,z,.018,.017,1.16,0x697371);
    for(let row=0;row<4;row++){
      const y=.44+row*.43;
      part(x-.57,y,z,.48,.032,1.21,cream);
      for(let j=0;j<7;j++){
        if(random()<.91)continue;
        const id=(bay+Math.floor(j/3)+row)%8;
        stock(x-.59,y+.02,z-.51+j*.17,id,.148,.27+(id%3)*.035,.13);
      }
    }
    part(x-.84,1.38,z-.607,.034,1.99,.018,coolStrip);
    const brokenDoor=new T.Shape();
    brokenDoor.moveTo(-.60,0);
    brokenDoor.lineTo(-.59,.78);
    brokenDoor.lineTo(-.36,.40);
    brokenDoor.lineTo(-.21,.56);
    brokenDoor.lineTo(.12,.21);
    brokenDoor.lineTo(.35,.29);
    brokenDoor.lineTo(.60,.09);
    brokenDoor.lineTo(.60,0);
    brokenDoor.closePath();
    const glassRemnant=new T.Mesh(new T.ShapeGeometry(brokenDoor),glass);
    glassRemnant.rotation.y=front;
    glassRemnant.position.set(x-.87,.39,z);
    shop.add(glassRemnant);
    for(const edge of [-.62,.62])part(x-.86,1.38,z+edge,.042,2.04,.035,anthracite);
    part(x-.91,1.34,z+.49,.033,.42,.033,stainless);
  }
  panel(12.949,2.47,-2.29,4.05,.27,front,lettering('МОЛОКО   •   НАПИТКИ','#405953','#f2ecdc',74));
  // Double-sided grocery gondolas. Both stock and shelf edges are instanced.
  for(const x of [5.45,9.12])for(const zCenter of [-3.08,2.95]){
    const length=3.12;
    part(x,.19,zCenter,.95,.25,length,0x52564e);barrier(x,zCenter,1.08,length+.12);
    part(x,.94,zCenter,.075,1.57,length,0xb7b6a9);
    for(const z of [zCenter-length/2,zCenter,zCenter+length/2])
      part(x,.96,z,.09,1.72,.054,0xb18a43);
    for(const face of [-1,1])for(let row=0;row<4;row++){
      const y=.34+row*.38;
      part(x+face*.26,y,zCenter,.53,.035,length,cream);
      part(x+face*.522,y-.019,zCenter,.036,.074,length,0x525751);
      for(let j=0;j<16;j++){
        if(random()<.89)continue;
        const id=8+(Math.floor(j/4)+row+(face>0?2:0)+(zCenter>0?3:0))%8;
        const h=.205+(id%3)*.032;
        const z=zCenter-length/2+.115+j*.193;
        stock(x+face*(.35+random()*.035),y+.025,z,id,.166,h,.13,(random()-.5)*.42);

      }
      for(let j=0;j<4;j++)part(x+face*.543,y-.013,zCenter-1.17+j*.78,.16,.058,1,priceMat,labelPlane,face*Math.PI/2);
    }
  }
  // Low produce crates visible through the street display.
  for(let bin=0;bin<3;bin++){
    const z=-4.83+bin*.91;
    const x=1.27;
    part(x,.34,z,.84,.52,.86,0x605141);barrier(x,z,.85,.85);
    for(const edge of [-.4,.4])for(let i=0;i<3;i++)part(x+edge,.54+i*.073,z,.035,.05,.86,0xa88152);
    for(const edge of [-.43,.43])part(x,.67,z+edge,.84,.24,.036,0x977448);
    for(let i=0;i<5;i++)for(let j=0;j<5;j++){
      if(random()<.88)continue;
      const shade=[[0x9a4438,0x99432e],[0x9ba04f,0x899444],[0xd28a38,0xc17a2f]][bin][(i+j)%2];
      const size=.13+random()*.025;
      part(x-.29+i*.14+random()*.02,.73+random()*.042,z-.29+j*.14,size,size*.94,size,shade,oval);
    }
  }
  // Checkout with conveyor belt, customer display, keypad and paper roll.
  barrier(2.35,3.45,1.12,2.14);
  part(2.35,.54,3.45,1.08,.94,2.14,wine);
  part(2.35,1.035,3.45,1.18,.082,2.23,stainless);
  part(2.35,1.084,3.04,.87,.018,1.16,0x363937);
  part(2.32,1.20,4,.065,.24,.07,anthracite);
  part(2.29,1.43,4,.10,.36,.55,anthracite);
  panel(2.235,1.43,4,.48,.25,front,lettering('КАССА  01','#304641','#d4e5cf',68));
  part(2.03,1.13,3.62,.17,.072,.10,anthracite);
  part(2.41,1.14,3.58,.17,.13,.16,0x777977);
  part(2.41,1.214,3.57,.087,.007,.084,0xe4ddcd);
  // Directional shelf contact shadows in addition to the scene shadow map.
  const shadowMap=canvasMap(128,128,(c,w,h)=>{
    const g=c.createRadialGradient(w/2,h/2,16,w/2,h/2,64);
    g.addColorStop(0,'rgba(24,18,14,.60)');g.addColorStop(1,'rgba(24,18,14,0)');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  const shadeMat=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false});
  for(const [x,z,w,d] of [[5.45,-3.08,2.3,4.4],[5.45,2.95,2.3,4.4],[2.35,3.45,2.1,3.1],[1.27,-3.9,1.6,3.8],[13,-2.3,2.5,7.8],[9.12,-3.08,2.3,4.4],[9.12,2.95,2.3,4.4]]){
    const shade=new T.Mesh(new T.PlaneGeometry(w,d),shadeMat);
    shade.position.set(x,.064,z);shade.rotation.x=-Math.PI/2;shop.add(shade);
  }
  // Lightweight floor debris stays below the player's walking clearance.
  for(let i=0;i<100;i++){
    const x=.65+random()*12.6,z=(random()-.5)*11.5;
    if(obstacles.some(([a,b,w,d])=>Math.abs(a-shop.position.x-x)<w && Math.abs(b-shop.position.z-z)<d))continue;
    const id=Math.floor(random()*16);
    const empty=i%10!==0;
    part(x,empty?.081:.122,z,.14+random()*.09,.18+random()*.09,
      empty?.014+random()*.023:.10,printed,cartons[id],random()*Math.PI*2,Math.PI/2);
  }
  const floorShard=new T.BufferGeometry();
  floorShard.setAttribute('position',new T.Float32BufferAttribute([-.5,0,-.3,.25,.02,.5,.5,0,-.5],3));
  floorShard.computeVertexNormals();
  for(let i=0;i<132;i++){
    const z=(random()<.5?-1:1)*(1.4+random()*4.6),size=.04+random()*.12;
    const byFridge=i>=98;
    part(byFridge?12.45-random()*.93:(random()-.42)*2,.078,
      byFridge?-5.42+random()*6.5:z,size,size,size,glass,floorShard,random()*7);
  }
  // Footprints and dirt accrued on the tiles around the entrance.
  const grime=canvasMap(1024,512,(c,w,h)=>{
    for(let i=0;i<320;i++){
      const x=random()*w,y=h/2+(random()-.5)*h*(.35+.5*x/w);
      const r=3+random()*34,g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(61,48,33,'+(.03+random()*.15)+')');
      g.addColorStop(1,'rgba(61,48,33,0)');
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    for(let i=0;i<14;i++){
      c.save();c.translate(45+i*66,248+Math.sin(i*.62)*65+(i%2?-18:18));
      c.rotate((random()-.5)*.52);c.fillStyle='rgba(53,45,34,'+(.11+random()*.19)+')';
      for(let tread=0;tread<5;tread++)c.fillRect(4+tread*4,-7+tread%2,2.5,14-tread%2);
      c.fillRect(-13,-5,9,10);c.fillRect(-17,-4,2,8);
      c.restore();
    }
  });
  const dirt=new T.Mesh(new T.PlaneGeometry(7.5,2.35),
    new T.MeshStandardMaterial({map:grime,transparent:true,depthWrite:false,roughness:1}));
  dirt.rotation.set(-Math.PI/2,0,-Math.PI/2);
  dirt.position.set(3.55,.0595,-.35);dirt.receiveShadow=true;shop.add(dirt);
  // Open till drawer and loose receipt beside the monitor.
  part(1.58,.91,4.14,.47,.045,.53,anthracite);
  part(1.35,.951,4.14,.05,.10,.55,stainless);
  for(const z of [3.88,4.40])part(1.58,.944,z,.48,.046,.026,anthracite);
  for(const z of [4.015,4.145,4.275])part(1.56,.943,z,.38,.034,.013,0x676863);
  part(2.16,1.091,3.38,.22,.006,.064,0xc0b6a0,block,.52);
  // A shelf ripped free from its uprights lies alongside the rear gondola.
  part(9.46,.27,2.94,.53,.045,2.72,0x969185,block,-.11,.16);
  part(9.68,.22,2.96,.032,.066,2.69,0x713b33,block,-.11,.16);
  part(9.61,.108,3.43,.052,.044,.51,0x706d64,block,.63);
  part(9.40,.102,2.31,.074,.042,.38,0x706d64,block,-.70);
  for(const {shape,material,instances} of batches.values()){
    const m=new T.InstancedMesh(shape,material,instances.length);
    instances.forEach((v,i)=>m.setMatrixAt(i,v));
    m.castShadow=!material.transparent && !material.isMeshBasicMaterial;
    m.receiveShadow=true;
    shop.add(m);
  }
}
