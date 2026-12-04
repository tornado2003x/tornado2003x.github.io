function buildBurntLada(scene,obstacles){
  const T=THREE;
  const car=new T.Group();
  car.name='Сгоревший ВАЗ-2106';
  car.position.set(1.7,-.015,9.3);
  car.rotation.y=-.23;
  scene.add(car);
  obstacles.push([1.7,9.3,1.10,2.38,car.rotation.y]);

  const map=new T.TextureLoader().load(wreckPaint);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  map.colorSpace=T.SRGBColorSpace;
  function material(color,map=null){
    return new T.MeshStandardMaterial({color,map,roughness:.89,metalness:.06,side:T.DoubleSide});
  }
  const shell=material(0xd0c6b5,map);
  const soot=material(0x605447,map);
  const rubber=material(0x282723);
  const rim=material(0x82715d,map);
  const dark=material(0x34312b);
  const reflector=material(0x93806b,map);
  const interior=material(0x595048);
  const finishes=[soot,rubber,soot,dark,reflector,interior,shell,dark,dark,reflector,rim,rim,rubber,shell,dark];

  function decode(data,ArrayType){
    return new ArrayType(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
  }
  const orientation=new T.Matrix4().set(
    .01035,0,0,0,
    0,0,.0116,.588,
    0,-.01035,0,0,
    0,0,0,1
  );
  const hinge=new T.Group();
  hinge.position.set(0,.99,1.31);
  car.add(hinge);
  for(const part of ladaAsset){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(decode(part.position,Float32Array),3));
    geometry.setAttribute('normal',new T.BufferAttribute(decode(part.normal,Float32Array),3));
    geometry.setIndex(new T.BufferAttribute(decode(part.index,Uint32Array),1));
    geometry.applyMatrix4(orientation);
    const positions=geometry.attributes.position,normals=geometry.attributes.normal;
    const uv=new Float32Array(positions.count*2);
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      const top=Math.abs(normals.getY(i)),side=Math.abs(normals.getX(i));
      uv[2*i]=(side>.65?z:x)*.62+.51;
      uv[2*i+1]=(top>.65?z:y)*.66+.23;
    }
    geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    if(part.trunkLid)geometry.translate(-hinge.position.x,-hinge.position.y,-hinge.position.z);
    const mesh=new T.Mesh(geometry,finishes[part.material]||shell);
    mesh.castShadow=mesh.receiveShadow=true;
    (part.trunkLid?hinge:car).add(mesh);
  }
  const carpet=material(0x42413a);
  const cloth=material(0x77756b);
  const bolsters=material(0x4d4d47);
  const piping=material(0x65645a);
  const trim=material(0x3c3b35);
  const satin=material(0x9b988e);
  function detail(geometry,finish,x,y,z){
    const piece=new T.Mesh(geometry,finish);
    piece.position.set(x,y,z);
    car.add(piece);
    return piece;
  }
  function panel(x,y,z,w,h,d,finish,r=.016){
    const a=w/2,b=h/2,profile=new T.Shape();
    profile.moveTo(-a+r,-b);
    profile.lineTo(a-r,-b);profile.quadraticCurveTo(a,-b,a,-b+r);
    profile.lineTo(a,b-r);profile.quadraticCurveTo(a,b,a-r,b);
    profile.lineTo(-a+r,b);profile.quadraticCurveTo(-a,b,-a,b-r);
    profile.lineTo(-a,-b+r);profile.quadraticCurveTo(-a,-b,-a+r,-b);
    const geometry=new T.ExtrudeGeometry(profile,{depth:d,bevelEnabled:true,
      bevelSize:.004,bevelThickness:.004,bevelSegments:2,curveSegments:5});
    geometry.translate(0,0,-d/2);
    return detail(geometry,finish,x,y,z);
  }
  // An empty luggage well. The original lid and its underside move as one.
  panel(0,.655,1.65,1.15,.036,.69,carpet);
  panel(0,.767,1.302,1.15,.211,.027,carpet);
  panel(0,.727,1.990,1.15,.135,.021,carpet);
  for(const s of [-1,1]){
    panel(s*.561,.736,1.65,.025,.146,.66,carpet);
  }

  // Floor and parcel shelf hide the exposed running gear in the source mesh.
  panel(0,.659,.13,1.35,.052,1.88,carpet);
  panel(0,.72,-.03,.22,.115,1.34,trim);
  panel(0,.924,.985,1.21,.035,.23,carpet);
  for(const s of [-1,1]){
    panel(s*.678,.793,-.385,.029,.258,.73,trim);
    panel(s*.678,.801,.43,.029,.249,.70,trim);
    for(const z of [-.38,.43]){
      for(let i=0;i<5;i++)panel(s*.657,.718+i*.025,z,.009,.009,.63,bolsters,.004);
      panel(s*.633,.829,z,.066,.043,.33,piping);
      panel(s*.644,.878,z-.18,.028,.022,.104,satin,.008);
    }
    const x=s*.318;
    panel(x,.789,-.245,.456,.126,.461,bolsters,.059).rotation.x=.075;
    panel(x,.852,-.272,.323,.022,.353,cloth,.010).rotation.x=.075;
    const back=panel(x,1.025,.008,.465,.454,.103,bolsters,.075);
    back.rotation.x=.21;
    panel(x,1.017,-.052,.330,.355,.020,cloth,.010).rotation.x=.21;
    for(const inset of [-.092,0,.092]){
      panel(x+inset,1.016,-.065,.009,.334,.005,piping,.004).rotation.x=.21;
    }
    panel(x,1.281,.052,.258,.133,.105,bolsters,.042).rotation.x=.21;
  }
  panel(0,.787,.509,1.23,.131,.40,bolsters,.055);
  panel(0,.851,.498,1.10,.026,.316,cloth,.012).rotation.x=.085;
  panel(0,.988,.716,1.22,.342,.109,bolsters,.068).rotation.x=.27;
  panel(0,.991,.658,1.10,.273,.018,cloth,.008).rotation.x=.27;
  for(const x of [-.42,-.22,0,.22,.42])
    panel(x,.991,.645,.009,.255,.006,piping,.003).rotation.x=.27;

  panel(0,.957,-.83,1.27,.146,.225,trim,.034);
  panel(-.325,1.018,-.72,.49,.108,.103,bolsters,.030);
  for(const [x,r] of [[-.48,.039],[-.374,.042],[-.27,.038],[-.175,.028]]){
    const gauge=detail(new T.CylinderGeometry(r,r,.017,24),satin,x,1.009,-.661);
    gauge.rotation.x=Math.PI/2;
    const face=detail(new T.CylinderGeometry(r*.83,r*.83,.012,24),trim,x,1.009,-.65);
    face.rotation.x=Math.PI/2;
    panel(x,1.009,-.642,.003,r*1.05,.004,satin,.001).rotation.z=.73;
  }
  const steering=detail(new T.TorusGeometry(.144,.012,10,36),trim,-.327,.989,-.542);
  steering.rotation.x=-.19;
  for(const angle of [-1.17,1.17,Math.PI]){
    panel(-.327+Math.sin(angle)*.069,.989+Math.cos(angle)*.069,-.537,
      .020,.128,.018,satin,.008).rotation.set(-.19,0,-angle);
  }
  panel(-.327,.989,-.526,.101,.060,.038,trim,.024);
  panel(0,.787,-.35,.017,.115,.019,satin,.007).rotation.x=.28;
  detail(new T.SphereGeometry(.027,12,8),trim,0,.849,-.366);
  let open=false;
  return {
    nearby(position){
      const p=car.worldToLocal(position.clone());
      return p.z>2.25 && p.z<4 && Math.abs(p.x)<1.25;
    },
    toggle(){open=!open;},
    update(dt){
      const target=open?-1.17:0;
      const previous=hinge.rotation.x;
      if(previous===target)return false;
      const next=T.MathUtils.damp(previous,target,7,dt);
      hinge.rotation.x=Math.abs(next-target)<.002?target:next;
      return hinge.rotation.x!==previous;
    },
    get hint(){return open?'E  ·  Закрыть багажник':'E  ·  Открыть багажник';}
  };
}
