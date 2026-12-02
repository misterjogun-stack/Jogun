"use strict";
(function(){
  // ============================================================
  //  유틸
  // ============================================================
  const $ = s => document.querySelector(s);
  const clamp = (v,a,b)=> v<a?a:(v>b?b:v);
  const lerp = (a,b,t)=> a+(b-a)*t;
  const rnd = (a,b)=> a+Math.random()*(b-a);
  const damp = (a,b,l,dt)=> lerp(a,b,1-Math.exp(-l*dt));
  const TAU = Math.PI*2;
  const ss = (e0,e1,x)=>{ const t=clamp((x-e0)/(e1-e0),0,1); return t*t*(3-2*t); };
  const angDiff = (a,b)=>{ let d=(b-a)%TAU; if(d>Math.PI) d-=TAU; if(d<-Math.PI) d+=TAU; return d; };
  const dampAng = (a,b,l,dt)=> a+angDiff(a,b)*(1-Math.exp(-l*dt));
  let seed=20261201;
  const srnd=()=>{ seed=(seed*16807)%2147483647; return (seed-1)/2147483646; };
  const sr=(a,b)=> a+srnd()*(b-a);

  const canvas=$('#c');
  const renderer=new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.0;

  const scene=new THREE.Scene();
  const FOG_AIR=new THREE.Color(0xcfeaff), FOG_WATER=new THREE.Color(0x1a9fb0);
  scene.fog=new THREE.Fog(FOG_AIR.getHex(), 70, 280);
  const camera=new THREE.PerspectiveCamera(60, 1, 0.1, 1500);

  function makeCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
  const glowTex=(()=>{
    const c=makeCanvas(128,128), x=c.getContext('2d');
    const g=x.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.25,'rgba(255,255,255,.6)');
    g.addColorStop(.6,'rgba(255,255,255,.15)'); g.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=g; x.fillRect(0,0,128,128); return new THREE.CanvasTexture(c);
  })();
  const dotTex=(()=>{
    const c=makeCanvas(64,64), x=c.getContext('2d');
    const g=x.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.45,'rgba(255,255,255,.7)'); g.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=g; x.beginPath(); x.arc(32,32,32,0,TAU); x.fill(); return new THREE.CanvasTexture(c);
  })();
  const shadowTex=(()=>{
    const c=makeCanvas(64,64), x=c.getContext('2d');
    const g=x.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'rgba(0,0,0,.55)'); g.addColorStop(.6,'rgba(0,0,0,.25)'); g.addColorStop(1,'rgba(0,0,0,0)');
    x.fillStyle=g; x.fillRect(0,0,64,64); return new THREE.CanvasTexture(c);
  })();
  const rippleTex=(()=>{
    const c=makeCanvas(256,256), x=c.getContext('2d');
    x.fillStyle='#ffffff'; x.fillRect(0,0,256,256);
    for(let i=0;i<60;i++){
      x.strokeStyle=`rgba(${Math.random()<.5?'200,245,255':'120,200,230'},${rnd(.25,.6).toFixed(2)})`;
      x.lineWidth=rnd(1,3.2); x.beginPath();
      const px=rnd(0,256), py=rnd(0,256), w=rnd(14,40);
      x.ellipse(px,py,w,w*.35,0,0,TAU); x.stroke();
    }
    const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(70,70); t.anisotropy=4; return t;
  })();
  function emojiTex(ch, size){
    const c=makeCanvas(size||128,size||128), x=c.getContext('2d');
    x.font=`${(size||128)*.78}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    x.textAlign='center'; x.textBaseline='middle'; x.fillText(ch,(size||128)/2,(size||128)/2+6);
    return new THREE.CanvasTexture(c);
  }
  const heartTex=(()=>{
    const c=makeCanvas(128,128), x=c.getContext('2d');
    x.fillStyle='#ff5f98'; x.strokeStyle='#fff'; x.lineWidth=8;
    x.beginPath(); x.moveTo(64,108); x.bezierCurveTo(8,70,14,22,48,22); x.bezierCurveTo(58,22,64,30,64,38);
    x.bezierCurveTo(64,30,70,22,80,22); x.bezierCurveTo(114,22,120,70,64,108); x.closePath(); x.stroke(); x.fill();
    x.fillStyle='rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(44,42,10,6,-.6,0,TAU); x.fill();
    return new THREE.CanvasTexture(c);
  })();
  const zzzTex=(()=>{
    const c=makeCanvas(128,128), x=c.getContext('2d');
    x.font='900 46px sans-serif'; x.fillStyle='#fff'; x.strokeStyle='#5a7bd8'; x.lineWidth=8; x.lineJoin='round';
    for(const [t,px,py,s] of [['Z',30,96,1],['z',66,62,.8],['z',96,32,.62]]){ x.save(); x.translate(px,py); x.scale(s,s); x.strokeText(t,0,0); x.fillText(t,0,0); x.restore(); }
    return new THREE.CanvasTexture(c);
  })();
  const qTex=(()=>{
    const c=makeCanvas(128,128), x=c.getContext('2d');
    x.fillStyle='#fff'; x.beginPath(); x.arc(64,58,46,0,TAU); x.fill();
    x.beginPath(); x.moveTo(52,96); x.lineTo(64,122); x.lineTo(76,96); x.fill();
    x.font='900 64px sans-serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillStyle='#ff5f98'; x.fillText('?',64,62);
    return new THREE.CanvasTexture(c);
  })();
  function sprite(tex, size, opts){
    const m=new THREE.SpriteMaterial(Object.assign({map:tex,transparent:true,depthWrite:false},opts||{}));
    const s=new THREE.Sprite(m); s.scale.set(size,size,1); return s;
  }

  // ============================================================
  //  하늘, 구름, 조명
  // ============================================================
  const sky=new THREE.Mesh(new THREE.SphereGeometry(900,24,16), new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{uTop:{value:new THREE.Color(0x3f97ee)}, uMid:{value:new THREE.Color(0xa9dcff)}, uBot:{value:new THREE.Color(0xeaf8ff)}},
    vertexShader:`varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; varying vec3 vP;
      void main(){ float h=normalize(vP).y; vec3 c=mix(uBot,uMid,smoothstep(-0.05,0.18,h)); c=mix(c,uTop,smoothstep(0.12,0.75,h)); gl_FragColor=vec4(c,1.0); }`
  }));
  scene.add(sky);

  const hemi=new THREE.HemisphereLight(0xe8f6ff, 0x6f9e5a, .95); scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xfff0d4, 1.25); sun.position.set(50,90,40); scene.add(sun);
  const fill=new THREE.DirectionalLight(0xb9d8ff, .3); fill.position.set(-40,30,-50); scene.add(fill);

  const cloudMat=new THREE.MeshLambertMaterial({color:0xffffff, emissive:0xdfefff, emissiveIntensity:.45, flatShading:true});
  const clouds=[];
  for(let i=0;i<14;i++){
    const g=new THREE.Group();
    const n=4+Math.floor(srnd()*3);
    for(let k=0;k<n;k++){
      const m=new THREE.Mesh(new THREE.IcosahedronGeometry(sr(5,9),1), cloudMat);
      m.position.set((k-n/2)*sr(5,7), sr(-1,3), sr(-3,3)); m.scale.y=.7; g.add(m);
    }
    const a=srnd()*TAU, r=sr(140,300);
    g.position.set(Math.cos(a)*r, sr(55,95), Math.sin(a)*r);
    g.userData.speed=sr(.6,1.6);
    scene.add(g); clouds.push(g);
  }

  // ============================================================
  //  지형
  // ============================================================
  const WATER_Y=0;
  const POND={x:17,z:0,r:16};
  const HILL={x:-26,z:-22,r:23,h:11.5};
  const ISLET={x:66,z:-62,r:11,h:7};
  const PIER={x0:5.6,x1:9.4,z0:55,z1:82,y:1.5};
  const BOUND=112;
  function terrainH(x,z){
    const r=Math.hypot(x,z);
    const t=ss(54,76,r);
    let h=lerp(1.3,-2.2,t);
    h=lerp(h,-7.5,ss(76,104,r));
    h+=(1-t)*(0.45*Math.sin(x*.085)*Math.cos(z*.075)+0.22*Math.sin(x*.21+z*.17)+0.14*Math.cos(z*.31-x*.12));
    let d=Math.hypot(x-HILL.x,z-HILL.z);
    if(d<HILL.r) h+=HILL.h*(0.5+0.5*Math.cos(Math.PI*d/HILL.r));
    d=Math.hypot(x-ISLET.x,z-ISLET.z);
    if(d<ISLET.r) h+=ISLET.h*(0.5+0.5*Math.cos(Math.PI*d/ISLET.r));
    d=Math.hypot(x-POND.x,z-POND.z);
    if(d<POND.r+2) h=lerp(h,-6.5,1-ss(5,POND.r+2,d));
    return h;
  }
  function groundAt(x,z){
    let h=terrainH(x,z);
    if(x>PIER.x0&&x<PIER.x1&&z>PIER.z0&&z<PIER.z1) h=Math.max(h,PIER.y);
    return h;
  }

  {
    const SIZE=300, SEG=170;
    const geo=new THREE.PlaneGeometry(SIZE,SIZE,SEG,SEG);
    geo.rotateX(-Math.PI/2);
    const pos=geo.attributes.position, cols=new Float32Array(pos.count*3);
    const cSand=new THREE.Color(0xf7e4b2), cWet=new THREE.Color(0xe0c98e), cDeep=new THREE.Color(0x4fa9a0),
          cG1=new THREE.Color(0x86dc5c), cG2=new THREE.Color(0x5fc24c), cHill=new THREE.Color(0xb3e872), tmp=new THREE.Color();
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), z=pos.getZ(i);
      const h=terrainH(x,z); pos.setY(i,h);
      const r=Math.hypot(x,z);
      const n=0.5+0.5*Math.sin(x*.13+Math.cos(z*.11)*2.0)*Math.cos(z*.09);
      if(h<-0.15){ tmp.copy(cWet).lerp(cDeep, clamp((-h-0.2)/6.5,0,1)); }
      else {
        tmp.copy(cG1).lerp(cG2,n);
        const hd=Math.hypot(x-HILL.x,z-HILL.z);
        if(hd<HILL.r) tmp.lerp(cHill, ss(HILL.r*.8,HILL.r*.2,hd));
        const sandK=Math.max(ss(.95,.45,h), ss(50,57,r));
        tmp.lerp(cSand, sandK);
      }
      cols[i*3]=tmp.r; cols[i*3+1]=tmp.g; cols[i*3+2]=tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols,3));
    geo.computeVertexNormals();
    const terrain=new THREE.Mesh(geo, new THREE.MeshLambertMaterial({vertexColors:true}));
    scene.add(terrain);
    // 먼 바다 바닥
    const farFloor=new THREE.Mesh(new THREE.RingGeometry(140,1200,48,1), new THREE.MeshLambertMaterial({color:0x3f9a96}));
    farFloor.rotation.x=-Math.PI/2; farFloor.position.y=-7.6; scene.add(farFloor);
  }

  const waterMat=new THREE.MeshPhongMaterial({color:0x3cc6dc, specular:0xffffff, shininess:80, transparent:true, opacity:.6,
    map:rippleTex, side:THREE.DoubleSide, depthWrite:false, emissive:0x0a5a70, emissiveIntensity:.25});
  const water=new THREE.Mesh(new THREE.PlaneGeometry(2400,2400), waterMat);
  water.rotation.x=-Math.PI/2; water.position.y=WATER_Y; water.renderOrder=-1; scene.add(water);

  // ============================================================
  //  재질
  // ============================================================
  const M={
    trunk:new THREE.MeshLambertMaterial({color:0x8a5a35, flatShading:true}),
    palmTrunk:new THREE.MeshLambertMaterial({color:0xb98a55, flatShading:true}),
    leaf:new THREE.MeshLambertMaterial({color:0xffffff, flatShading:true}),
    palmLeaf:new THREE.MeshLambertMaterial({color:0x3fae4a, flatShading:true, side:THREE.DoubleSide}),
    stem:new THREE.MeshLambertMaterial({color:0x4fae3c}),
    petal:new THREE.MeshLambertMaterial({color:0xffffff}),
    rock:new THREE.MeshLambertMaterial({color:0xa3adb8, flatShading:true}),
    cream:new THREE.MeshLambertMaterial({color:0xfff2dc}),
    capRed:new THREE.MeshLambertMaterial({color:0xff4d63}),
    white:new THREE.MeshLambertMaterial({color:0xffffff}),
    wood:new THREE.MeshLambertMaterial({color:0xc08a52}),
    woodDark:new THREE.MeshLambertMaterial({color:0x7d5230}),
    gold:new THREE.MeshStandardMaterial({color:0xffcf3d, roughness:.3, metalness:.5, emissive:0xff9d00, emissiveIntensity:.55}),
    glowWin:new THREE.MeshBasicMaterial({color:0xffe08a}),
    coral1:new THREE.MeshLambertMaterial({color:0xff7f9e, flatShading:true}),
    coral2:new THREE.MeshLambertMaterial({color:0xffa94d, flatShading:true}),
    kelp:new THREE.MeshLambertMaterial({color:0x2fae7a, flatShading:true, side:THREE.DoubleSide}),
    black:new THREE.MeshStandardMaterial({color:0x1b1420, roughness:.4}),
    eyeWhite:new THREE.MeshStandardMaterial({color:0xffffff, roughness:.5})
  };

  // 정적 인스턴스 묶음
  const _o=new THREE.Object3D(), _m=new THREE.Matrix4(), _c=new THREE.Color();
  function instanced(parts, list){
    for(const p of parts){
      const im=new THREE.InstancedMesh(p.geo, p.mat, list.length);
      const lm=new THREE.Matrix4().compose(new THREE.Vector3(...(p.pos||[0,0,0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot||[0,0,0]))), new THREE.Vector3(...(p.scale||[1,1,1])));
      list.forEach((it,i)=>{
        _o.position.set(it.x,it.y,it.z); _o.rotation.set(0,it.ry||0,0); _o.scale.setScalar(it.s||1); _o.updateMatrix();
        _m.multiplyMatrices(_o.matrix,lm); im.setMatrixAt(i,_m);
        if(p.color) im.setColorAt(i,_c.setHex(p.color(it,i)));
      });
      im.instanceMatrix.needsUpdate=true; if(im.instanceColor) im.instanceColor.needsUpdate=true;
      scene.add(im);
    }
  }

  const colliders=[];  // {x,z,r,top}
  const keepouts=[];   // {x,z,r}
  const free=(x,z,pad)=>{ for(const k of keepouts){ if(Math.hypot(x-k.x,z-k.z)<k.r+(pad||0)) return false; } return true; };

  // ============================================================
  //  레이아웃: 시작점, 버섯, 집, 아기들, 별
  // ============================================================
  const START={x:0,z:54,yaw:0};
  keepouts.push({x:START.x,z:START.z,r:6});
  keepouts.push({x:HILL.x,z:HILL.z,r:7});
  keepouts.push({x:7.5,z:68,r:15});

  const MUSH=[
    {x:-4,z:8,h:.8,r:1.7},{x:-10,z:0,h:.8,r:1.7},{x:-15,z:-7,h:.8,r:1.8},
    {x:20,z:30,h:.8,r:1.7},{x:-34,z:16,h:.8,r:1.7},{x:4,z:-36,h:.8,r:1.7},
    {x:33,z:15.5,h:.8,r:1.7},{x:37,z:11,h:3.4,r:2.1},{x:-44,z:-6,h:.8,r:1.7}
  ];
  const HOUSE={x:17,z:40};
  keepouts.push({x:HOUSE.x,z:HOUSE.z,r:6});
  for(const m of MUSH) keepouts.push({x:m.x,z:m.z,r:m.r+1.6});

  const PALETTES={
    pink:  {name:'분홍',  body:0xff8fb4, soft:0xffb6cc, deep:0xf9628f, f1:0xff7fa8, f2:0xff9dbb},
    gold:  {name:'노랑',  body:0xffc94d, soft:0xffe39a, deep:0xff9f1c, f1:0xffad33, f2:0xffd166},
    blue:  {name:'파랑',  body:0x78b8ff, soft:0xb3d7ff, deep:0x3d7bff, f1:0x4f8cff, f2:0x8fc1ff},
    mint:  {name:'초록',  body:0x6ee0b8, soft:0xb2f3dc, deep:0x1fb58a, f1:0x2cc596, f2:0x7fe8c4},
    purple:{name:'보라',  body:0xb894ff, soft:0xdac8ff, deep:0x8a5cff, f1:0x9b6dff, f2:0xc6a8ff},
    white: {name:'하양',  body:0xf6f3ff, soft:0xffffff, deep:0xffa6c2, f1:0xff8fb4, f2:0xffb6cc},
    rainbow:{name:'무지개',body:0xff8fb4, soft:0xffe39a, deep:0x8a5cff, f1:0x4f8cff, f2:0x2cc596}
  };
  const COLOR_ORDER=['pink','gold','blue','mint','purple','white','rainbow'];

  const BABY_DEF=[
    {id:'white', name:'솜사탕', x:-11, z:40, sleep:true, where:'시작한 곳 근처 바닷가'},
    {id:'gold',  name:'반짝이', x:POND.x+2.6, z:POND.z+1.2, water:true, where:'연못 깊은 곳 보물상자 옆'},
    {id:'blue',  name:'퐁당이', x:HILL.x, z:HILL.z, where:'커다란 언덕 꼭대기'},
    {id:'purple',name:'포도',   x:37, z:11, onMush:7, where:'키 큰 버섯 위 (옆 작은 버섯을 밟고 점프!)'},
    {id:'mint',  name:'새싹이', x:ISLET.x, z:ISLET.z, where:'바다 건너 작은 섬'}
  ];
  for(const b of BABY_DEF) keepouts.push({x:b.x,z:b.z,r:4});

  // 별 위치
  const STAR_POS=[];
  function addStar(x,y,z){ STAR_POS.push({x,y,z}); keepouts.push({x,z,r:2.2}); }
  [[0,46],[0,40],[-1,34],[-3,28],[-5,22],[-7,16]].forEach(([x,z])=>addStar(x,groundAt(x,z)+1.1,z));
  [0,1,2,4,5,8].forEach(i=>{ const m=MUSH[i]; addStar(m.x, terrainH(m.x,m.z)+m.h+m.r*.55+4.0, m.z); });
  { const hy=terrainH(HILL.x,HILL.z); for(let i=0;i<5;i++){ const a=i/5*TAU+.3; const x=HILL.x+Math.cos(a)*4.2, z=HILL.z+Math.sin(a)*4.2; addStar(x,groundAt(x,z)+1.1,z); } }
  for(let i=0;i<4;i++){ const a=i/4*TAU+1.0; const x=HILL.x+Math.cos(a)*12.5, z=HILL.z+Math.sin(a)*12.5; addStar(x,groundAt(x,z)+1.1,z); }
  for(let i=0;i<8;i++){ const a=i/8*TAU+.2, rr=i%2?8.5:4.5; const x=POND.x+Math.cos(a)*rr, z=POND.z+Math.sin(a)*rr; addStar(x,terrainH(x,z)+1.3,z); }
  const RINGS=[{x:POND.x-7,y:-2.8,z:POND.z+1,ry:Math.PI/2},{x:POND.x+1,y:-3.2,z:POND.z-8,ry:0},{x:POND.x+8,y:-2.1,z:POND.z+5,ry:Math.PI/2.6}];
  RINGS.forEach(r=>addStar(r.x,r.y,r.z));
  for(let i=0;i<8;i++){ const a=-Math.PI/2+ (i+0.5)/8*TAU; const x=Math.cos(a)*61, z=Math.sin(a)*61; addStar(x,Math.max(groundAt(x,z),WATER_Y)+1.1,z); }
  [62,68,74].forEach(z=>addStar(7.5,PIER.y+1.1,z));
  for(let i=0;i<3;i++){ const a=i/3*TAU; const x=ISLET.x+Math.cos(a)*4.5, z=ISLET.z+Math.sin(a)*4.5; addStar(x,groundAt(x,z)+1.1,z); }
  for(let i=0;i<4;i++){ const a=i/4*TAU+.7; const x=ISLET.x+Math.cos(a)*16, z=ISLET.z+Math.sin(a)*16; addStar(x,terrainH(x,z)+1.4,z); }

  // ============================================================
  //  나무 / 야자수 / 꽃 / 바위
  // ============================================================
  {
    const trees=[];
    let tries=0;
    while(trees.length<56 && tries<4000){
      tries++;
      const a=srnd()*TAU, r=Math.sqrt(srnd())*50;
      const x=Math.cos(a)*r, z=Math.sin(a)*r;
      if(Math.hypot(x-POND.x,z-POND.z)<POND.r+3) continue;
      if(!free(x,z,1)) continue;
      if(trees.some(t=>Math.hypot(t.x-x,t.z-z)<5)) continue;
      const g=terrainH(x,z); if(g<0.4) continue;
      trees.push({x,y:g-.1,z,ry:srnd()*TAU,s:sr(.85,1.25),pink:srnd()<.28,v:srnd()});
    }
    const leafCol=(it)=> it.pink ? [0xffb7d5,0xffc8e0,0xff9fc6][Math.floor(it.v*3)] : [0x4cc35a,0x5fd16a,0x3fae55,0x72d65e][Math.floor(it.v*4)];
    instanced([
      {geo:new THREE.CylinderGeometry(.24,.36,2.4,6), mat:M.trunk, pos:[0,1.2,0]},
      {geo:new THREE.IcosahedronGeometry(1.7,1), mat:M.leaf, pos:[0,3.3,0], color:leafCol},
      {geo:new THREE.IcosahedronGeometry(1.2,1), mat:M.leaf, pos:[1.0,2.8,.3], color:leafCol},
      {geo:new THREE.IcosahedronGeometry(1.1,1), mat:M.leaf, pos:[-.9,3.0,-.4], color:leafCol},
      {geo:new THREE.IcosahedronGeometry(.9,1), mat:M.leaf, pos:[.1,4.5,.1], color:leafCol}
    ], trees);
    for(const t of trees){ colliders.push({x:t.x,z:t.z,r:.5*t.s,top:t.y+5*t.s}); keepouts.push({x:t.x,z:t.z,r:1.6}); }

    // 야자수
    const palms=[];
    tries=0;
    while(palms.length<18 && tries<3000){
      tries++;
      const a=srnd()*TAU, r=sr(52,62);
      const x=Math.cos(a)*r, z=Math.sin(a)*r;
      if(!free(x,z,0)) continue;
      if(palms.some(t=>Math.hypot(t.x-x,t.z-z)<7)) continue;
      const g=terrainH(x,z); if(g<0.3) continue;
      palms.push({x,y:g-.1,z,ry:srnd()*TAU,s:sr(.9,1.15)});
    }
    palms.push({x:ISLET.x+3.2,y:terrainH(ISLET.x+3.2,ISLET.z-2.5)-.1,z:ISLET.z-2.5,ry:2.2,s:1.05});
    const palmParts=[];
    for(let i=0;i<6;i++) palmParts.push({geo:new THREE.CylinderGeometry(.2-i*.015,.24-i*.015,1.22,6), mat:M.palmTrunk, pos:[i*i*.035,.6+i*1.12,0], rot:[0,0,-i*.06]});
    const top=[1.25,7.1,0];
    for(let k=0;k<7;k++){
      const a=k/7*TAU;
      const dir=[Math.cos(a)*.93,-.37,Math.sin(a)*.93];
      palmParts.push({geo:new THREE.ConeGeometry(.55,3.4,4), mat:M.palmLeaf,
        pos:[top[0]+dir[0]*1.6, top[1]+dir[1]*1.6+.1, top[2]+dir[2]*1.6], rot:[0,-a,-(Math.PI/2+.38)], scale:[1,1,.22]});
    }
    for(let k=0;k<3;k++){ const a=k/3*TAU; palmParts.push({geo:new THREE.SphereGeometry(.24,7,6), mat:M.woodDark, pos:[top[0]+Math.cos(a)*.3, top[1]-.35, Math.sin(a)*.3]}); }
    instanced(palmParts, palms);
    for(const t of palms){ colliders.push({x:t.x,z:t.z,r:.35,top:t.y+7.5}); keepouts.push({x:t.x,z:t.z,r:1.2}); }

    // 꽃
    const flowers=[];
    tries=0;
    while(flowers.length<260 && tries<6000){
      tries++;
      const a=srnd()*TAU, r=Math.sqrt(srnd())*52;
      const x=Math.cos(a)*r, z=Math.sin(a)*r;
      const g=terrainH(x,z); if(g<0.7) continue;
      if(Math.hypot(x-HOUSE.x,z-HOUSE.z)<4.5) continue;
      flowers.push({x,y:g-.05,z,ry:srnd()*TAU,s:sr(.8,1.3),c:[0xff6fa8,0xffd23f,0xffffff,0xb38cff,0xff8a4c,0x6fc8ff][Math.floor(srnd()*6)]});
    }
    // 포도 아기 근처 꽃밭
    for(let i=0;i<40;i++){ const a=srnd()*TAU, r=sr(3,8); const x=37+Math.cos(a)*r, z=11+Math.sin(a)*r; flowers.push({x,y:terrainH(x,z)-.05,z,ry:srnd()*TAU,s:sr(1,1.4),c:[0xb38cff,0xd6b8ff,0xffffff][i%3]}); }
    instanced([
      {geo:new THREE.CylinderGeometry(.035,.04,.55,4), mat:M.stem, pos:[0,.27,0]},
      {geo:new THREE.IcosahedronGeometry(.17,0), mat:M.petal, pos:[0,.6,0], scale:[1,.6,1], color:it=>it.c},
      {geo:new THREE.SphereGeometry(.07,5,4), mat:new THREE.MeshLambertMaterial({color:0xffc22e}), pos:[0,.68,0]}
    ], flowers);

    // 바위
    const rocks=[];
    tries=0;
    while(rocks.length<22 && tries<3000){
      tries++;
      const a=srnd()*TAU, r=sr(20,66);
      const x=Math.cos(a)*r, z=Math.sin(a)*r;
      if(!free(x,z,0)) continue;
      if(Math.hypot(x-POND.x,z-POND.z)<POND.r+2) continue;
      if(rocks.some(t=>Math.hypot(t.x-x,t.z-z)<6)) continue;
      rocks.push({x,y:terrainH(x,z),z,ry:srnd()*TAU,s:sr(.6,1.3)});
    }
    instanced([{geo:new THREE.DodecahedronGeometry(1,0), mat:M.rock, pos:[0,.35,0], scale:[1.3,.85,1.1]}], rocks);
    for(const r of rocks) colliders.push({x:r.x,z:r.z,r:1.25*r.s,top:r.y+1.1*r.s});

    // 덤불
    const bushes=[];
    tries=0;
    while(bushes.length<30 && tries<3000){
      tries++;
      const a=srnd()*TAU, r=Math.sqrt(srnd())*48;
      const x=Math.cos(a)*r, z=Math.sin(a)*r;
      if(!free(x,z,0)) continue;
      const g=terrainH(x,z); if(g<0.6) continue;
      if(Math.hypot(x-POND.x,z-POND.z)<POND.r+2) continue;
      bushes.push({x,y:g,z,ry:srnd()*TAU,s:sr(.7,1.1),v:srnd()});
      keepouts.push({x,z,r:1});
    }
    instanced([
      {geo:new THREE.IcosahedronGeometry(.9,1), mat:M.leaf, pos:[0,.45,0], color:it=>[0x3fae55,0x4cc35a,0x2f9c4a][Math.floor(it.v*3)]},
      {geo:new THREE.IcosahedronGeometry(.65,1), mat:M.leaf, pos:[.7,.35,.2], color:it=>[0x4cc35a,0x5fd16a,0x3fae55][Math.floor(it.v*3)]},
      {geo:new THREE.SphereGeometry(.12,5,4), mat:new THREE.MeshLambertMaterial({color:0xff4d63}), pos:[.2,1.05,.55]}
    ], bushes);

    // 물속: 산호와 수초
    const corals=[], kelps=[];
    for(let i=0;i<46;i++){
      let x,z;
      if(i<26){ const a=srnd()*TAU, r=sr(3,12); x=POND.x+Math.cos(a)*r; z=POND.z+Math.sin(a)*r; }
      else { const a=srnd()*TAU, r=sr(70,96); x=Math.cos(a)*r; z=Math.sin(a)*r; }
      const g=terrainH(x,z); if(g>-1.5) continue;
      if(i%2) corals.push({x,y:g,z,ry:srnd()*TAU,s:sr(.7,1.3),c:[0xff7f9e,0xffa94d,0xb38cff,0xff5f7e][Math.floor(srnd()*4)]});
      else kelps.push({x,y:g,z,ry:srnd()*TAU,s:sr(.8,1.5)});
    }
    instanced([
      {geo:new THREE.CylinderGeometry(.12,.2,1.4,5), mat:M.leaf, pos:[0,.7,0], color:it=>it.c},
      {geo:new THREE.CylinderGeometry(.1,.15,1.0,5), mat:M.leaf, pos:[.35,.9,0], rot:[0,0,-.6], color:it=>it.c},
      {geo:new THREE.CylinderGeometry(.1,.15,.9,5), mat:M.leaf, pos:[-.3,.8,.1], rot:[0,0,.7], color:it=>it.c},
      {geo:new THREE.SphereGeometry(.18,6,5), mat:M.leaf, pos:[0,1.45,0], color:it=>it.c}
    ], corals);
    instanced([
      {geo:new THREE.ConeGeometry(.28,3.2,5), mat:M.kelp, pos:[0,1.6,0]},
      {geo:new THREE.ConeGeometry(.22,2.3,5), mat:M.kelp, pos:[.4,1.15,-.2], rot:[0,0,-.25]},
      {geo:new THREE.ConeGeometry(.2,2.0,5), mat:M.kelp, pos:[-.35,1.0,.25], rot:[.2,0,.3]}
    ], kelps);
  }

  // ============================================================
  //  버섯 (트램펄린)
  // ============================================================
  for(const m of MUSH){
    const g=new THREE.Group();
    const gy=terrainH(m.x,m.z);
    const stemR=m.r*.32;
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(stemR*.85,stemR*1.15,m.h,10), M.cream);
    stem.position.y=m.h/2; g.add(stem);
    const cap=new THREE.Group(); cap.position.y=m.h; g.add(cap);
    const capM=new THREE.Mesh(new THREE.SphereGeometry(m.r,18,10,0,TAU,0,Math.PI/2), M.capRed);
    capM.scale.y=.62; cap.add(capM);
    const under=new THREE.Mesh(new THREE.CircleGeometry(m.r,18), M.cream); under.rotation.x=Math.PI/2; cap.add(under);
    for(let k=0;k<7;k++){
      const a=k/7*TAU+.4, el=k===0?Math.PI/2:.62;
      const dot=new THREE.Mesh(new THREE.SphereGeometry(m.r*.16,8,6), M.white);
      const rr=m.r*(k===0?0:Math.cos(el)*1.0);
      dot.position.set(Math.cos(a)*rr*.95, Math.sin(el)*m.r*.62*(k===0?1:1)+(k===0?0:-.02), Math.sin(a)*rr*.95);
      dot.scale.y=.55; cap.add(dot);
    }
    g.position.set(m.x,gy,m.z); scene.add(g);
    m.gy=gy; m.cap=cap; m.capTop=gy+m.h+m.r*.62; m.squash=0;
    colliders.push({x:m.x,z:m.z,r:m.r*.85,top:m.capTop-.9});
  }

  // ============================================================
  //  버섯 집, 부두, 보물상자, 링
  // ============================================================
  {
    const g=new THREE.Group();
    const gy=terrainH(HOUSE.x,HOUSE.z);
    const body=new THREE.Mesh(new THREE.CylinderGeometry(2.7,3.1,4.2,18), M.cream); body.position.y=2.1; g.add(body);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(4.6,22,12,0,TAU,0,Math.PI/2), M.capRed); cap.scale.y=.75; cap.position.y=4.0; g.add(cap);
    const under=new THREE.Mesh(new THREE.CircleGeometry(4.6,22), M.cream); under.rotation.x=Math.PI/2; under.position.y=4.0; g.add(under);
    for(let k=0;k<9;k++){
      const a=k/9*TAU, el=k===0?1.45:.55+((k%2)*.35);
      const dot=new THREE.Mesh(new THREE.SphereGeometry(.62,8,6), M.white);
      dot.position.set(Math.cos(a)*Math.cos(el)*4.4, 4.0+Math.sin(el)*4.6*.75, Math.sin(a)*Math.cos(el)*4.4); dot.scale.y=.5; g.add(dot);
    }
    const door=new THREE.Mesh(new THREE.CylinderGeometry(.85,.85,.2,14,1,false,0,Math.PI), M.woodDark);
    door.rotation.x=Math.PI/2; door.rotation.z=Math.PI/2; door.scale.set(1,1,1);
    const doorBox=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.6,.2), M.woodDark); doorBox.position.set(0,.8,0);
    const doorG=new THREE.Group(); doorG.add(doorBox); door.position.set(0,1.6,0); doorG.add(door);
    doorG.position.set(0,0,3.0); g.add(doorG);
    const knob=new THREE.Mesh(new THREE.SphereGeometry(.1,6,5), M.gold); knob.position.set(.5,1.0,3.12); g.add(knob);
    for(const [a,y] of [[-.9,2.6],[.9,2.6],[Math.PI-.5,2.4],[Math.PI+.6,2.8]]){
      const w=new THREE.Mesh(new THREE.CircleGeometry(.45,14), M.glowWin);
      w.position.set(Math.sin(a)*2.86, y, Math.cos(a)*2.86); w.lookAt(Math.sin(a)*10, y, Math.cos(a)*10); g.add(w);
      const fr=new THREE.Mesh(new THREE.TorusGeometry(.48,.08,6,14), M.woodDark); fr.position.copy(w.position); fr.quaternion.copy(w.quaternion); g.add(fr);
    }
    const ch=new THREE.Mesh(new THREE.CylinderGeometry(.35,.4,1.6,8), new THREE.MeshLambertMaterial({color:0x9a8f88})); ch.position.set(1.6,7.4,-1); g.add(ch);
    const sign=new THREE.Mesh(new THREE.BoxGeometry(1.4,.8,.12), M.wood); sign.position.set(2.6,1.4,3.6); sign.rotation.y=-.4; g.add(sign);
    const post=new THREE.Mesh(new THREE.BoxGeometry(.15,1.4,.15), M.woodDark); post.position.set(2.6,.7,3.55); g.add(post);
    g.position.set(HOUSE.x,gy-.1,HOUSE.z); g.rotation.y=-.35; scene.add(g);
    colliders.push({x:HOUSE.x,z:HOUSE.z,r:3.3,top:gy+9});
  }
  // 부두
  {
    const g=new THREE.Group();
    for(let z=PIER.z0+.5; z<PIER.z1; z+=.9){
      const p=new THREE.Mesh(new THREE.BoxGeometry(PIER.x1-PIER.x0,.2,.78), (Math.round(z*1.1)%2)?M.wood:new THREE.MeshLambertMaterial({color:0xb27c47}));
      p.position.set((PIER.x0+PIER.x1)/2, PIER.y-.1, z); g.add(p);
    }
    for(let z=PIER.z0+3; z<PIER.z1; z+=4.5){
      for(const x of [PIER.x0+.1,PIER.x1-.1]){
        const post=new THREE.Mesh(new THREE.CylinderGeometry(.16,.18,PIER.y+4,6), M.woodDark);
        post.position.set(x,(PIER.y-4)/2+.3,z); g.add(post);
      }
    }
    scene.add(g);
  }
  // 보물상자
  const chest={x:POND.x, z:POND.z-.5, open:false, t:0};
  {
    const g=new THREE.Group();
    const gy=terrainH(chest.x,chest.z);
    const base=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.0,1.2), M.woodDark); base.position.y=.5; g.add(base);
    for(const x of [-.6,.6]){ const b=new THREE.Mesh(new THREE.BoxGeometry(.16,1.04,1.24), M.gold); b.position.set(x,.5,0); g.add(b); }
    const lid=new THREE.Group(); lid.position.set(0,1.0,-.6); g.add(lid);
    const lm=new THREE.Mesh(new THREE.CylinderGeometry(.6,.6,1.8,12,1,false,0,Math.PI), M.woodDark); lm.rotation.z=Math.PI/2; lm.position.set(0,0,.6); lid.add(lm);
    for(const x of [-.6,.6]){ const b=new THREE.Mesh(new THREE.CylinderGeometry(.63,.63,.16,12,1,false,0,Math.PI), M.gold); b.rotation.z=Math.PI/2; b.position.set(x,0,.6); lid.add(b); }
    const lock=new THREE.Mesh(new THREE.BoxGeometry(.3,.36,.1), M.gold); lock.position.set(0,.9,.64); g.add(lock);
    const glow=sprite(glowTex,4,{color:0xffd86a,blending:THREE.AdditiveBlending,opacity:.0}); glow.position.y=1.4; g.add(glow);
    g.position.set(chest.x,gy,chest.z); g.rotation.y=.3; scene.add(g);
    chest.obj=g; chest.lid=lid; chest.glow=glow; chest.y=gy;
    colliders.push({x:chest.x,z:chest.z,r:1.1,top:gy+1.6});
  }
  // 물방울 링
  const ringMat=new THREE.MeshStandardMaterial({color:0xbff7ff, emissive:0x5fe0ff, emissiveIntensity:.9, transparent:true, opacity:.75, roughness:.2});
  for(const r of RINGS){
    const m=new THREE.Mesh(new THREE.TorusGeometry(1.7,.16,8,28), ringMat);
    m.position.set(r.x,r.y,r.z); m.rotation.y=r.ry; scene.add(m); r.obj=m; r.cd=0;
  }
  // 빛줄기 (물속)
  const shafts=new THREE.Group();
  for(let i=0;i<8;i++){
    const m=new THREE.Mesh(new THREE.PlaneGeometry(rnd(2,4),9),
      new THREE.MeshBasicMaterial({color:0xd8fff8, transparent:true, opacity:.08, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide, fog:false}));
    m.position.set(POND.x+rnd(-9,9), -3.6, POND.z+rnd(-9,9)); m.rotation.set(.15,rnd(0,TAU),rnd(-.15,.15)); shafts.add(m);
  }
  scene.add(shafts);

  // 무지개 (완료 보상)
  const rainbow=new THREE.Group();
  {
    const cols=[0xff4d4d,0xff9a3d,0xffe14d,0x5fd36a,0x4fa8ff,0x5b6bff,0xa86bff];
    cols.forEach((c,i)=>{
      const m=new THREE.Mesh(new THREE.TorusGeometry(70-i*2.4,1.25,6,80,Math.PI), new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.55,fog:false,depthWrite:false}));
      rainbow.add(m);
    });
    rainbow.position.set(-5,-6,-30); rainbow.rotation.y=.25; rainbow.scale.setScalar(.001); rainbow.visible=false; scene.add(rainbow);
  }

  // ============================================================
  //  우파루파 모델
  // ============================================================
  function makeAxo(palKey, opts){
    opts=opts||{};
    const pal=PALETTES[palKey];
    const mk=(c)=>new THREE.MeshStandardMaterial({color:c,roughness:.6,flatShading:true});
    const mats={body:mk(pal.body), soft:mk(pal.soft), deep:mk(pal.deep), f1:mk(pal.f1), f2:mk(pal.f2)};
    const root=new THREE.Group();
    const model=new THREE.Group(); root.add(model);
    const axo=new THREE.Group(); axo.position.y=-.06; model.add(axo);
    const P={faces:{}, gills:[], legs:[], mats, root, model, axo};

    const body=new THREE.Mesh(new THREE.SphereGeometry(.52,14,10), mats.body);
    body.scale.set(1.02,.92,1.32); body.position.set(0,.6,.02); axo.add(body);
    const belly=new THREE.Mesh(new THREE.SphereGeometry(.44,12,10), mats.soft);
    belly.scale.set(.92,.7,1.02); belly.position.set(0,.44,-.02); axo.add(belly);
    const headG=new THREE.Group(); headG.position.set(0,1.0,-.2); axo.add(headG); P.head=headG;
    const head=new THREE.Mesh(new THREE.SphereGeometry(.53,14,12), mats.body);
    head.position.set(0,.28,-.14); headG.add(head);

    const faceRoot=new THREE.Group(); faceRoot.position.set(0,-1.0+.22,.2+.06); headG.add(faceRoot);
    function faceGroup(name){ const g=new THREE.Group(); g.visible=false; faceRoot.add(g); P.faces[name]=g; return g; }
    const eyeGeo=new THREE.SphereGeometry(.088,10,10);
    const smileMat=new THREE.MeshStandardMaterial({color:0xc4456a,roughness:.6});
    const mouthMat=new THREE.MeshStandardMaterial({color:0x8e2a48,roughness:.6});
    {
      const g=faceGroup('normal');
      for(const s of [-1,1]){
        const e=new THREE.Mesh(eyeGeo, M.black); e.position.set(s*.29,1.11,-.90); g.add(e);
        const sh=new THREE.Mesh(new THREE.SphereGeometry(.028,6,6), M.eyeWhite); sh.position.set(s*.29-.03,1.15,-.965); g.add(sh);
        const ck=new THREE.Mesh(new THREE.SphereGeometry(.10,8,8), mats.deep); ck.scale.set(1,.7,.5); ck.position.set(s*.40,.95,-.86); g.add(ck);
      }
      const mo=new THREE.Mesh(new THREE.TorusGeometry(.095,.022,5,12,Math.PI), smileMat);
      mo.position.set(0,1.0,-1.015); mo.rotation.z=Math.PI; g.add(mo);
    }
    {
      const g=faceGroup('happy');
      for(const s of [-1,1]){
        const e=new THREE.Mesh(new THREE.TorusGeometry(.075,.026,5,10,Math.PI), M.black); e.position.set(s*.29,1.1,-.93); g.add(e);
        const ck=new THREE.Mesh(new THREE.SphereGeometry(.11,8,8), mats.deep); ck.scale.set(1,.65,.5); ck.position.set(s*.40,.95,-.86); g.add(ck);
      }
      const mo=new THREE.Mesh(new THREE.SphereGeometry(.15,10,8), mouthMat);
      mo.scale.set(1.1,.85,.4); mo.position.set(0,.93,-1.0); g.add(mo);
      const tongue=new THREE.Mesh(new THREE.SphereGeometry(.08,8,6), new THREE.MeshStandardMaterial({color:0xff8fa8,roughness:.6}));
      tongue.scale.set(1.2,.6,.4); tongue.position.set(0,.885,-1.03); g.add(tongue);
    }
    {
      const g=faceGroup('water');
      for(const s of [-1,1]){
        const e=new THREE.Mesh(eyeGeo, M.black); e.position.set(s*.29,1.12,-.90); e.scale.set(1,.85,.7); g.add(e);
        const sh=new THREE.Mesh(new THREE.SphereGeometry(.03,6,6), M.eyeWhite); sh.position.set(s*.29-.03,1.16,-.965); g.add(sh);
        const ck=new THREE.Mesh(new THREE.SphereGeometry(.155,10,8), mats.deep); ck.scale.set(1,.9,.6); ck.position.set(s*.41,.93,-.82); g.add(ck);
      }
      const mo=new THREE.Mesh(new THREE.TorusGeometry(.06,.026,6,12), mouthMat); mo.position.set(0,.98,-1.01); g.add(mo);
    }
    {
      const g=faceGroup('wow');
      for(const s of [-1,1]){
        const w=new THREE.Mesh(new THREE.SphereGeometry(.135,10,10), M.eyeWhite); w.position.set(s*.27,1.12,-.895); w.scale.set(1,1.05,.8); g.add(w);
        const p=new THREE.Mesh(new THREE.SphereGeometry(.06,8,8), M.black); p.position.set(s*.27,1.10,-1.0); g.add(p);
      }
      const mo=new THREE.Mesh(new THREE.TorusGeometry(.075,.03,6,14), mouthMat); mo.position.set(0,.93,-1.0); mo.scale.set(1,1.15,1); g.add(mo);
    }
    {
      const g=faceGroup('sleep');
      for(const s of [-1,1]){
        const e=new THREE.Mesh(new THREE.TorusGeometry(.075,.022,5,10,Math.PI), M.black); e.rotation.z=Math.PI; e.position.set(s*.29,1.14,-.93); g.add(e);
        const ck=new THREE.Mesh(new THREE.SphereGeometry(.10,8,8), mats.deep); ck.scale.set(1,.7,.5); ck.position.set(s*.40,.95,-.86); g.add(ck);
      }
      const mo=new THREE.Mesh(new THREE.SphereGeometry(.05,8,6), mouthMat); mo.position.set(0,.96,-1.0); mo.scale.set(1,1,.5); g.add(mo);
    }
    // 아가미
    for(const s of [-1,1]){
      for(let k=0;k<3;k++){
        const gill=new THREE.Group();
        const len=.92-k*.15;
        const stalk=new THREE.Mesh(new THREE.CylinderGeometry(.028,.05,len,5), mats.deep);
        stalk.position.y=len/2; gill.add(stalk);
        for(let f=0;f<3;f++){
          const frond=new THREE.Mesh(new THREE.SphereGeometry(.075-f*.012,7,6), f%2?mats.f2:mats.f1);
          frond.scale.set(.6,.6,1.5); frond.position.set(0,len*(.35+f*.28),.02); gill.add(frond);
        }
        gill.position.set(s*.46,.40-k*.05,-.10+k*.07);
        gill.rotation.z=-s*(1.24+k*.16); gill.rotation.x=-.12-k*.1;
        headG.add(gill); P.gills.push({obj:gill,base:gill.rotation.z,baseX:gill.rotation.x,side:s,k});
      }
    }
    const tail=new THREE.Group();
    const t1=new THREE.Mesh(new THREE.SphereGeometry(.30,10,8), mats.body); t1.scale.set(.5,.8,1.55); t1.position.set(0,0,.34); tail.add(t1);
    const fin=new THREE.Mesh(new THREE.SphereGeometry(.24,10,8), mats.deep); fin.scale.set(.16,.95,2.1); fin.position.set(0,.06,.74); tail.add(fin);
    tail.position.set(0,.62,.82); tail.rotation.x=-.18; axo.add(tail); P.tail=tail;
    for(const s of [-1,1]){
      for(const zz of [-.34,.38]){
        const leg=new THREE.Mesh(new THREE.SphereGeometry(.15,8,6), mats.soft);
        leg.scale.set(1,.55,1.3); leg.position.set(s*.5,.17,zz); axo.add(leg);
        P.legs.push({obj:leg,base:leg.position.clone(),side:s,front:zz<0});
      }
    }
    if(opts.scarf){
      const red=new THREE.MeshStandardMaterial({color:0xe23b4a,roughness:.7});
      const sc=new THREE.Group();
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.52,.10,7,16), red); ring.position.set(0,.99,-.10); ring.rotation.x=Math.PI/2-.05; sc.add(ring);
      for(let i=0;i<3;i++){
        const seg=new THREE.Mesh(new THREE.BoxGeometry(.26,.055,.26), i%2?red:new THREE.MeshStandardMaterial({color:0xff6b7a,roughness:.7}));
        seg.position.set(.14+i*.04,.99-i*.11,.52+i*.18); sc.add(seg);
      }
      axo.add(sc); P.scarf=sc;
    }
    if(opts.crown){
      const cr=new THREE.Group();
      const band=new THREE.Mesh(new THREE.CylinderGeometry(.3,.33,.2,10,1,true), M.gold); cr.add(band);
      for(let i=0;i<5;i++){
        const a=i/5*TAU;
        const sp=new THREE.Mesh(new THREE.ConeGeometry(.08,.26,5), M.gold); sp.position.set(Math.cos(a)*.3,.2,Math.sin(a)*.3); cr.add(sp);
        const gem=new THREE.Mesh(new THREE.SphereGeometry(.045,6,5), new THREE.MeshStandardMaterial({color:[0xff3d7a,0x3dc8ff,0x5fe07a,0xffe14d,0xb07bff][i],emissive:0x331122})); gem.position.set(Math.cos(a)*.32,.04,Math.sin(a)*.32); cr.add(gem);
      }
      cr.position.set(0,.84,-.12); cr.rotation.x=-.12; cr.visible=false; headG.add(cr); P.crown=cr;
    }
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.9), new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:.5}));
    shadow.rotation.x=-Math.PI/2; P.shadow=shadow; scene.add(shadow);
    P.face='';
    P.setFace=(n)=>{ if(P.face===n) return; P.face=n; for(const k in P.faces) P.faces[k].visible=(k===n); };
    P.setFace('normal');
    P.setPalette=(key)=>{ const p=PALETTES[key]; mats.body.color.setHex(p.body); mats.soft.color.setHex(p.soft); mats.deep.color.setHex(p.deep); mats.f1.color.setHex(p.f1); mats.f2.color.setHex(p.f2); };
    return P;
  }
  // 걷기/헤엄 애니메이션
  function animAxo(P, t, move, swim, air, scaleSpeed){
    const sp=scaleSpeed||1;
    for(const g of P.gills){
      const w=Math.sin(t*(swim?6:4)*sp+g.k*.9+g.side)*(swim?.2:.1)*(1+move*.6);
      g.obj.rotation.z=g.base+g.side*w;
      g.obj.rotation.x=g.baseX+Math.sin(t*3+g.k)*.06+(swim?.35:0)+(air?.25:0);
    }
    P.tail.rotation.y=Math.sin(t*(swim?9:6)*sp)*(swim?.55:(.15+.4*move));
    P.tail.rotation.x=-.18+(swim?.15:0);
    for(const l of P.legs){
      const ph=(l.side*(l.front?1:-1)>0)?0:Math.PI;
      if(swim){
        l.obj.position.set(l.base.x*.8, l.base.y+.05, l.base.z+(l.front?.12:-.1)+Math.sin(t*9*sp+ph)*.08);
        l.obj.rotation.x=0;
      } else if(air){
        l.obj.position.set(l.base.x*1.12, l.base.y-.04, l.base.z+(l.front?-.1:.1));
      } else {
        const c=Math.sin(t*13*sp+ph);
        l.obj.position.set(l.base.x, l.base.y+Math.max(0,c)*.1*move, l.base.z+c*.16*move);
      }
    }
    P.axo.position.y=-.06+(air||swim?0:Math.abs(Math.sin(t*13*sp))*.07*move);
    P.axo.rotation.z=swim?0:Math.sin(t*13*sp)*.05*move;
    P.axo.rotation.y=swim?Math.sin(t*9*sp)*.12:0;
  }

  // ============================================================
  //  플레이어
  // ============================================================
  const player=makeAxo('pink',{scarf:true,crown:true});
  player.root.scale.setScalar(.95);
  scene.add(player.root);
  const S={
    mode:'title', x:START.x, y:groundAt(START.x,START.z), z:START.z, vx:0, vz:0, vy:0, yaw:START.yaw,
    grounded:true, swim:false, lastInput:0, idleT:0, dance:0, faceT:0, faceTmp:'',
    camYaw:0, camPitch:.36, camDist:8, camDragT:-10, coyote:0, jumpBuf:0, bounceT:0,
    starCombo:0, starComboT:0, stepT:0, bubbleT:0, trailAcc:0, hintT:0, hintTarget:null, tipT:0, muted:false
  };
  // 저장
  const SAVE_KEY='axo_island_v1';
  let SAVE={stars:[], babies:[], color:'pink', scarf:true, crown:false, done:false, rainbowSeen:false};
  try{ const raw=localStorage.getItem(SAVE_KEY); if(raw) SAVE=Object.assign(SAVE, JSON.parse(raw)); }catch(e){}
  function save(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); }catch(e){} }

  // ============================================================
  //  별
  // ============================================================
  const starGeo=(()=>{
    const s=new THREE.Shape();
    for(let i=0;i<10;i++){
      const a=i/10*TAU+Math.PI/2, r=i%2?.26:.6;
      const x=Math.cos(a)*r, y=Math.sin(a)*r;
      if(i===0) s.moveTo(x,y); else s.lineTo(x,y);
    }
    s.closePath();
    const g=new THREE.ExtrudeGeometry(s,{depth:.18,bevelEnabled:true,bevelThickness:.08,bevelSize:.06,bevelSegments:1});
    g.center(); return g;
  })();
  const starMesh=new THREE.InstancedMesh(starGeo, M.gold, STAR_POS.length);
  starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); starMesh.frustumCulled=false; scene.add(starMesh);
  const STARS=STAR_POS.map((p,i)=>{
    const glow=sprite(glowTex,2.2,{color:0xffd45a,blending:THREE.AdditiveBlending,opacity:.55});
    glow.position.set(p.x,p.y,p.z); scene.add(glow);
    return {x:p.x,y:p.y,z:p.z,id:i,taken:SAVE.stars.includes(i),pop:0,glow};
  });

  // ============================================================
  //  아기 우파루파
  // ============================================================
  const BABIES=BABY_DEF.map((d,i)=>{
    const P=makeAxo(d.id,{});
    P.root.scale.setScalar(.5);
    scene.add(P.root);
    let y;
    if(d.onMush!==undefined) y=MUSH[d.onMush].capTop-.1;
    else y=groundAt(d.x,d.z);
    if(d.water) y=terrainH(d.x,d.z);
    const beacon=new THREE.Mesh(new THREE.CylinderGeometry(.8,.8,46,14,1,true),
      new THREE.MeshBasicMaterial({color:PALETTES[d.id].body,transparent:true,opacity:.16,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false}));
    beacon.position.set(d.x,y+23,d.z); scene.add(beacon);
    const mark=sprite(d.sleep?zzzTex:qTex,1.3); mark.position.set(d.x,y+1.9,d.z); scene.add(mark);
    const b={def:d, P, i, home:{x:d.x,y,z:d.z}, x:d.x,y,z:d.z, yaw:Math.PI+i, found:SAVE.babies.includes(d.id), order:-1, beacon, mark, hop:0, celebrate:0, swim:false};
    if(d.sleep) P.setFace('sleep');
    P.root.position.set(d.x,y,d.z);
    return b;
  });
  let followOrder=[];
  BABIES.forEach(b=>{ if(b.found){ b.order=followOrder.length; followOrder.push(b); b.beacon.visible=false; b.mark.visible=false; b.P.setFace('normal'); } });
  const trail=[];

  // ============================================================
  //  물고기 / 나비
  // ============================================================
  const fishes=[];
  {
    const bodyGeo=new THREE.SphereGeometry(.3,8,6), tailGeo=new THREE.ConeGeometry(.22,.4,4), finGeo=new THREE.ConeGeometry(.1,.25,3);
    const cols=[0xff8a3d,0xffd23f,0x4fc3ff,0xff5f98,0x8f7bff,0x3fe0a0];
    for(let i=0;i<30;i++){
      const g=new THREE.Group();
      const mat=new THREE.MeshLambertMaterial({color:cols[i%cols.length], flatShading:true});
      const b=new THREE.Mesh(bodyGeo,mat); b.scale.set(.6,1,1.4); g.add(b);
      const t=new THREE.Mesh(tailGeo,mat); t.rotation.x=Math.PI/2; t.position.z=.55; t.scale.set(.3,1,1); g.add(t);
      const f=new THREE.Mesh(finGeo,mat); f.position.set(0,.3,0); g.add(f);
      for(const s of [-1,1]){ const e=new THREE.Mesh(new THREE.SphereGeometry(.05,5,4), M.black); e.position.set(s*.16,.06,-.28); g.add(e); }
      let cx,cz,cy,r;
      if(i<14){ cx=POND.x+rnd(-3,3); cz=POND.z+rnd(-3,3); r=rnd(3,9); cy=rnd(-5,-1.5); }
      else { const a=rnd(0,TAU), rr=rnd(66,90); cx=Math.cos(a)*rr; cz=Math.sin(a)*rr; r=rnd(4,10); cy=rnd(-5,-1.5); }
      const s=rnd(.8,1.3); g.scale.setScalar(s);
      scene.add(g);
      fishes.push({g,tail:t,cx,cz,cy,r,a:rnd(0,TAU),sp:rnd(.4,.8)*(Math.random()<.5?-1:1),scare:0,ph:rnd(0,TAU),heart:0});
    }
  }
  const butterflies=[];
  {
    const wingGeo=new THREE.CircleGeometry(.32,10);
    const cols=[0xffd23f,0xff8fc8,0x8fd3ff,0xffffff,0xffa94d,0xc9a2ff];
    for(let i=0;i<16;i++){
      const g=new THREE.Group();
      const mat=new THREE.MeshBasicMaterial({color:cols[i%cols.length],side:THREE.DoubleSide});
      const wl=new THREE.Group(), wr=new THREE.Group();
      const ml=new THREE.Mesh(wingGeo,mat); ml.position.x=-.3; ml.rotation.x=-Math.PI/2; wl.add(ml);
      const mr=new THREE.Mesh(wingGeo,mat); mr.position.x=.3; mr.rotation.x=-Math.PI/2; wr.add(mr);
      const body=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.4,4), M.black); body.rotation.x=Math.PI/2;
      g.add(wl,wr,body);
      const a=rnd(0,TAU), r=Math.sqrt(Math.random())*44;
      const bx=Math.cos(a)*r, bz=Math.sin(a)*r;
      g.position.set(bx, Math.max(terrainH(bx,bz),0)+rnd(1.2,3), bz);
      scene.add(g);
      butterflies.push({g,wl,wr,tx:bx,tz:bz,ty:2,ph:rnd(0,TAU),retarget:0});
    }
  }

  // ============================================================
  //  비눗방울 / 파티클 / 하트
  // ============================================================
  const bubbleMat=new THREE.MeshStandardMaterial({color:0xe8f9ff, emissive:0x8fe4ff, emissiveIntensity:.5, transparent:true, opacity:.48, roughness:.05, metalness:.2, depthWrite:false});
  const bubbleGeo=new THREE.SphereGeometry(1,14,10);
  const bubbles=[];
  for(let i=0;i<30;i++){
    const m=new THREE.Mesh(bubbleGeo,bubbleMat); m.visible=false; scene.add(m);
    const hl=sprite(dotTex,.3,{color:0xffffff,opacity:.85}); hl.visible=false; scene.add(hl);
    bubbles.push({m,hl,life:0,vx:0,vy:0,vz:0,r:.3});
  }
  let bubbleCursor=0;
  function blowBubble(x,y,z,dx,dz,big){
    const b=bubbles[bubbleCursor++%bubbles.length];
    b.life=rnd(1.6,2.8); b.max=b.life; b.r=big?rnd(.35,.55):rnd(.18,.34);
    b.x=x; b.y=y; b.z=z; b.vx=dx*rnd(2.5,4.5)+rnd(-.6,.6); b.vz=dz*rnd(2.5,4.5)+rnd(-.6,.6); b.vy=rnd(.6,1.6);
    b.m.visible=true; b.hl.visible=true;
  }

  const P_MAX=600;
  const pPos=new Float32Array(P_MAX*3), pCol=new Float32Array(P_MAX*3);
  const pVel=new Float32Array(P_MAX*3), pLife=new Float32Array(P_MAX), pGrav=new Float32Array(P_MAX);
  for(let i=0;i<P_MAX;i++) pPos[i*3+1]=-999;
  const pGeo=new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos,3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol,3));
  const particles=new THREE.Points(pGeo, new THREE.PointsMaterial({map:dotTex,size:.45,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  particles.frustumCulled=false; scene.add(particles);
  let pCursor=0; const _pc=new THREE.Color();
  function spawnP(x,y,z,vx,vy,vz,life,color,grav){
    const i=pCursor++%P_MAX;
    pPos[i*3]=x; pPos[i*3+1]=y; pPos[i*3+2]=z; pVel[i*3]=vx; pVel[i*3+1]=vy; pVel[i*3+2]=vz;
    _pc.setHex(color); pCol[i*3]=_pc.r; pCol[i*3+1]=_pc.g; pCol[i*3+2]=_pc.b;
    pLife[i]=life; pGrav[i]=grav===undefined?6:grav;
  }
  function burst(x,y,z,color,n,spread,up,grav){
    for(let i=0;i<n;i++) spawnP(x+rnd(-.3,.3),y+rnd(-.2,.3),z+rnd(-.3,.3), rnd(-spread,spread), rnd(up*.3,up), rnd(-spread,spread), rnd(.4,.9), Array.isArray(color)?color[i%color.length]:color, grav);
  }
  const hearts=[];
  for(let i=0;i<24;i++){ const s=sprite(heartTex,.8); s.visible=false; scene.add(s); hearts.push({s,life:0}); }
  let heartCursor=0;
  function heartAt(x,y,z,n){
    for(let k=0;k<(n||1);k++){
      const h=hearts[heartCursor++%hearts.length];
      h.s.visible=true; h.life=1.4; h.x=x+rnd(-.5,.5); h.y=y+rnd(0,.4); h.z=z+rnd(-.5,.5); h.vy=rnd(1.2,2.2); h.sz=rnd(.6,1.0);
    }
  }
  // 힌트 화살표
  const arrow=new THREE.Group();
  {
    const mat=new THREE.MeshStandardMaterial({color:0xffe14d, emissive:0xffa000, emissiveIntensity:.8});
    const cone=new THREE.Mesh(new THREE.ConeGeometry(.42,.9,10), mat); cone.rotation.x=-Math.PI/2; cone.position.z=-.75; arrow.add(cone);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.16,.16,.8,8), mat); shaft.rotation.x=Math.PI/2; arrow.add(shaft);
  }
  arrow.visible=false; scene.add(arrow);

  // ============================================================
  //  소리
  // ============================================================
  const SFX=(()=>{
    let ctx=null, master=null, music=null, musicFilter=null, noiseBuf=null, muted=false, musicOn=false, nextT=0, step=0, timer=null;
    function init(){
      if(ctx) return;
      const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
      ctx=new AC();
      master=ctx.createGain(); master.gain.value=.6; master.connect(ctx.destination);
      musicFilter=ctx.createBiquadFilter(); musicFilter.type='lowpass'; musicFilter.frequency.value=9000;
      music=ctx.createGain(); music.gain.value=.5; music.connect(musicFilter); musicFilter.connect(master);
      const len=ctx.sampleRate; noiseBuf=ctx.createBuffer(1,len,ctx.sampleRate);
      const d=noiseBuf.getChannelData(0); for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
    }
    function tone(freq,dur,type,vol,slideTo,delay,dest,at){
      if(!ctx) return;
      const t0=(at||ctx.currentTime)+(delay||0);
      const o=ctx.createOscillator(); o.type=type||'sine'; o.frequency.setValueAtTime(freq,t0);
      if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30,slideTo),t0+dur);
      const g=ctx.createGain(); g.gain.setValueAtTime(0,t0);
      g.gain.linearRampToValueAtTime(vol||.2,t0+Math.min(.015,dur*.3));
      g.gain.exponentialRampToValueAtTime(.0008,t0+dur);
      o.connect(g); g.connect(dest||master); o.start(t0); o.stop(t0+dur+.05);
    }
    function noise(dur,vol,freq,type,delay){
      if(!ctx) return;
      const t0=ctx.currentTime+(delay||0);
      const s=ctx.createBufferSource(); s.buffer=noiseBuf;
      const f=ctx.createBiquadFilter(); f.type=type||'lowpass'; f.frequency.setValueAtTime(freq||800,t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(100,(freq||800)*.4),t0+dur);
      const g=ctx.createGain(); g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(vol||.2,t0+.012);
      g.gain.exponentialRampToValueAtTime(.0008,t0+dur);
      s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0+dur+.05);
    }
    const mf=m=>440*Math.pow(2,(m-69)/12);
    const CHORDS=[[60,64,67],[57,60,64],[53,57,60],[55,59,62],[60,64,67],[57,60,64],[53,57,60],[55,59,67]];
    const MEL=[
      76,null,79,null,76,74,72,null,  72,null,76,null,74,72,69,null,
      69,72,74,null,77,null,76,74,    74,null,71,null,74,76,79,null,
      79,null,76,79,81,null,79,76,    77,null,76,null,74,72,69,72,
      72,74,76,null,77,76,74,72,      74,null,null,null,72,null,null,null
    ];
    const SPB=60/112/2;
    function schedule(){
      if(!ctx||!musicOn) return;
      while(nextT<ctx.currentTime+.35){
        const bar=Math.floor(step/8)%8, s8=step%8, ch=CHORDS[bar];
        if(s8===0||s8===4) tone(mf(ch[0]-12),SPB*3.2,'triangle',.16,null,0,music,nextT);
        tone(mf(ch[[0,1,2,1,0,2,1,2][s8]]+12),SPB*1.6,'sine',.045,null,0,music,nextT);
        const m=MEL[step%64];
        if(m) { tone(mf(m),SPB*1.9,'triangle',.075,null,0,music,nextT); tone(mf(m+12),SPB*1.2,'sine',.02,null,0,music,nextT); }
        if(s8===2||s8===6){ /* 살짝 흔드는 소리 */
          const s=ctx.createBufferSource(); s.buffer=noiseBuf; const f=ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=6000;
          const g=ctx.createGain(); g.gain.setValueAtTime(0,nextT); g.gain.linearRampToValueAtTime(.025,nextT+.005); g.gain.exponentialRampToValueAtTime(.0005,nextT+.06);
          s.connect(f); f.connect(g); g.connect(music); s.start(nextT); s.stop(nextT+.08);
        }
        nextT+=SPB; step++;
      }
    }
    return {
      init, get ctx(){return ctx;},
      resume(){ if(ctx&&ctx.state==='suspended') ctx.resume(); },
      startMusic(){ if(!ctx||musicOn) return; musicOn=true; nextT=ctx.currentTime+.1; timer=setInterval(schedule,90); },
      setUnder(v){ if(!musicFilter) return; musicFilter.frequency.setTargetAtTime(v?650:9000,ctx.currentTime,.12); },
      setMuted(v){ muted=v; if(master) master.gain.setTargetAtTime(v?0:.6,ctx.currentTime,.05); },
      jump(){ tone(320,.2,'sine',.2,640); },
      boing(){ tone(180,.42,'sine',.28,720); tone(360,.3,'triangle',.12,1100,.04); },
      land(){ noise(.12,.12,500,'lowpass'); },
      star(p){ const b=880*Math.pow(2,(p||0)/12); tone(b,.12,'triangle',.18); tone(b*1.5,.16,'sine',.14,null,.06); tone(b*2,.2,'sine',.08,null,.12); },
      found(){ [523,659,784,1047].forEach((f,i)=>tone(f,.35,'triangle',.2,null,i*.12)); tone(1568,.6,'sine',.12,null,.5); },
      unlock(){ [1047,1319,1568,2093].forEach((f,i)=>tone(f,.25,'sine',.12,null,i*.07)); },
      splash(){ noise(.5,.35,1600,'lowpass'); tone(260,.3,'sine',.14,90); },
      plop(){ noise(.18,.12,1200,'lowpass'); },
      pop(){ tone(rnd(900,1300),.08,'sine',.12,1800); },
      blow(){ noise(.25,.1,2400,'bandpass'); tone(500,.2,'sine',.06,800); },
      ring(){ tone(500,.4,'sine',.15,1200); noise(.4,.15,1800,'bandpass'); },
      chest(){ [784,988,1175,1568,1976].forEach((f,i)=>tone(f,.4,'sine',.13,null,i*.09)); noise(.5,.1,4000,'highpass',.1); },
      giggle(){ [900,1100,950,1200].forEach((f,i)=>tone(f,.09,'triangle',.1,f*1.2,i*.09)); },
      firework(){ noise(.6,.22,900,'lowpass'); tone(1400,.3,'sine',.06,600,.05); }
    };
  })();

  // ============================================================
  //  UI
  // ============================================================
  const ui={hud:$('#hud'), starVal:$('#starVal'), starLine:$('#starLine'), babyRow:$('#babyRow'), banner:$('#banner'), tip:$('#tip'), toast:$('#toast'),
    title:$('#title'), win:$('#win'), colors:$('#colors'), swatches:$('#swatches'), joy:$('#joy'), knob:$('#knob'), joyHint:$('#joyHint'), jumpLab:$('#jumpLab')};
  const hex=n=>'#'+n.toString(16).padStart(6,'0');
  function babySVG(key, got){
    const p=PALETTES[key];
    const b=got?hex(p.body):'#c9d6e6', d=got?hex(p.deep):'#a9b8cc', f=got?hex(p.f1):'#b8c6d8';
    let gills='';
    for(const s of [-1,1]) for(let k=0;k<3;k++){
      const y=26+k*5, len=11-k*2;
      gills+=`<path d="M${32+s*13} ${y} q ${s*len} ${-2+k*3} ${s*(len+4)} ${-4+k*5}" stroke="${d}" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="${32+s*(13+len+3)}" cy="${y-4+k*5}" r="2.6" fill="${f}"/>`;
    }
    const face=got?`<circle cx="26" cy="32" r="3.2" fill="#20131c"/><circle cx="38" cy="32" r="3.2" fill="#20131c"/><circle cx="25" cy="30.8" r="1" fill="#fff"/><circle cx="37" cy="30.8" r="1" fill="#fff"/><path d="M28.5 38 q3.5 3 7 0" stroke="#a83f60" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="20" cy="37" rx="3" ry="2" fill="${d}" opacity=".6"/><ellipse cx="44" cy="37" rx="3" ry="2" fill="${d}" opacity=".6"/>`
      :`<text x="32" y="41" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" font-family="sans-serif">?</text>`;
    return `<svg viewBox="0 0 64 64"><ellipse cx="32" cy="34" rx="17" ry="14.5" fill="${b}"/>${gills}${face}</svg>`;
  }
  function renderBabyRow(){
    ui.babyRow.innerHTML=BABIES.map(b=>`<div class="b ${b.found?'got':''}">${babySVG(b.def.id,b.found)}</div>`).join('');
  }
  function starCount(){ return STARS.filter(s=>s.taken).length; }
  function babyCount(){ return BABIES.filter(b=>b.found).length; }
  function updateHUD(){ ui.starVal.textContent=starCount(); }
  function popup(text,color){
    const el=document.createElement('div'); el.className='pop'; el.textContent=text; el.style.color=color||'#fff';
    ui.toast.appendChild(el); setTimeout(()=>el.remove(),1000);
  }
  let bannerT=0;
  function showBanner(text,dur){ ui.banner.textContent=text; ui.banner.classList.add('show'); bannerT=dur||2.6; }
  function showTip(text,dur){ ui.tip.textContent=text; ui.tip.classList.add('show'); S.tipT=dur||3; }
  function flash(){ const f=$('#flash'); f.style.transition='none'; f.style.opacity=.6; requestAnimationFrame(()=>{ f.style.transition='opacity .5s'; f.style.opacity=0; }); }
  function titleProgress(){ $('#titleProg').textContent=`⭐ ${starCount()} / ${STARS.length} · 🐣 ${babyCount()} / ${BABIES.length}`; }

  // 색깔 고르기
  function unlocked(key){
    if(key==='pink') return true;
    if(key==='rainbow') return babyCount()===BABIES.length;
    return SAVE.babies.includes(key);
  }
  function renderSwatches(){
    ui.swatches.innerHTML=COLOR_ORDER.map(k=>{
      const p=PALETTES[k], u=unlocked(k);
      const bg=k==='rainbow'?'conic-gradient(#ff4d4d,#ffe14d,#5fd36a,#4fa8ff,#a86bff,#ff4d4d)':`radial-gradient(circle at 40% 35%,${hex(p.soft)},${hex(p.body)} 60%,${hex(p.deep)})`;
      return `<button class="sw ${SAVE.color===k?'on':''} ${u?'':'lock'}" data-k="${k}"><span class="dot" style="background:${u?bg:'#d5dde8'}">${u?'':'🔒'}</span>${u?p.name:'???'}</button>`;
    }).join('');
    $('#scarfBtn').classList.toggle('on',!!SAVE.scarf);
    $('#crownBtn').classList.toggle('on',!!SAVE.crown&&crownUnlocked());
    $('#crownBtn').classList.toggle('lock',!crownUnlocked());
    $('#crownBtn').textContent=crownUnlocked()?'👑 왕관':'👑 별 50개 모으면!';
  }
  function crownUnlocked(){ return starCount()===STARS.length; }
  function applyLook(){
    if(SAVE.color!=='rainbow') player.setPalette(SAVE.color);
    player.scarf.visible=!!SAVE.scarf;
    player.crown.visible=!!SAVE.crown&&crownUnlocked();
  }
  ui.swatches.addEventListener('click',e=>{
    const b=e.target.closest('.sw'); if(!b) return;
    const k=b.dataset.k;
    if(!unlocked(k)){ SFX.pop(); showTip(k==='rainbow'?'아기를 모두 찾으면 열려요!':'아기 우파루파를 찾으면 열려요!',2.2); return; }
    SAVE.color=k; save(); applyLook(); renderSwatches(); SFX.unlock();
    heartAt(S.x,S.y+2,S.z,3);
  });
  $('#scarfBtn').onclick=()=>{ SAVE.scarf=!SAVE.scarf; save(); applyLook(); renderSwatches(); SFX.pop(); };
  $('#crownBtn').onclick=()=>{ if(!crownUnlocked()){ SFX.pop(); return; } SAVE.crown=!SAVE.crown; save(); applyLook(); renderSwatches(); SFX.unlock(); };
  $('#colorBtn').onclick=()=>{ renderSwatches(); ui.colors.classList.add('show'); SFX.pop(); };
  $('#colorsClose').onclick=()=>{ ui.colors.classList.remove('show'); };
  ui.colors.addEventListener('pointerdown',e=>{ if(e.target===ui.colors) ui.colors.classList.remove('show'); });
  $('#muteBtn').onclick=()=>{ S.muted=!S.muted; SFX.setMuted(S.muted); $('#muteBtn').textContent=S.muted?'🔇':'🔊'; };
  $('#hintBtn').onclick=()=>{
    const left=BABIES.filter(b=>!b.found);
    let target=null;
    if(left.length){
      let best=1e9; for(const b of left){ const d=Math.hypot(b.home.x-S.x,b.home.z-S.z); if(d<best){best=d;target=b;} }
      S.hintTarget={x:target.home.x,z:target.home.z}; S.hintT=7;
      showTip(`💡 ${target.def.name}: ${target.def.where}`,5);
    } else {
      const ls=STARS.filter(s=>!s.taken);
      if(ls.length){ let best=1e9; for(const s of ls){ const d=Math.hypot(s.x-S.x,s.z-S.z); if(d<best){best=d;target=s;} }
        S.hintTarget={x:target.x,z:target.z}; S.hintT=7; showTip(`💡 남은 별 ${ls.length}개! 화살표를 따라가요`,4);
      } else showTip('🎉 모두 찾았어요! 마음껏 놀아요',3);
    }
    SFX.pop();
  };

  // ============================================================
  //  입력
  // ============================================================
  const input={jx:0,jy:0,jump:false,jumpEdge:false,bubble:false,dive:false};
  const keys={};
  let joyId=null, joyX=0, joyY=0, camId=null, camLX=0, camLY=0;
  const JOY_R=56;
  function isUI(el){ return !!(el && el.closest && el.closest('button,.sheet,#colors.show')); }
  const app=$('#app');
  app.addEventListener('pointerdown',e=>{
    SFX.init(); SFX.resume();
    if(S.mode!=='play' || isUI(e.target)) return;
    if(e.clientX < window.innerWidth*.45 && joyId===null){
      joyId=e.pointerId; joyX=e.clientX; joyY=e.clientY;
      ui.joy.style.left=joyX+'px'; ui.joy.style.top=joyY+'px'; ui.joy.classList.add('on');
      ui.knob.style.transform='translate(0,0)';
      ui.joyHint.style.opacity=0;
    } else if(camId===null){
      camId=e.pointerId; camLX=e.clientX; camLY=e.clientY;
    }
  });
  window.addEventListener('pointermove',e=>{
    if(e.pointerId===joyId){
      let dx=e.clientX-joyX, dy=e.clientY-joyY; const d=Math.hypot(dx,dy);
      if(d>JOY_R){ dx*=JOY_R/d; dy*=JOY_R/d; }
      input.jx=dx/JOY_R; input.jy=dy/JOY_R;
      ui.knob.style.transform=`translate(${dx}px,${dy}px)`;
    } else if(e.pointerId===camId){
      S.camYaw-= (e.clientX-camLX)*.0085; S.camPitch=clamp(S.camPitch+(e.clientY-camLY)*.005,-.1,1.15);
      camLX=e.clientX; camLY=e.clientY; S.camDragT=elapsed;
    }
  });
  function endPtr(e){
    if(e.pointerId===joyId){ joyId=null; input.jx=0; input.jy=0; ui.joy.classList.remove('on'); }
    if(e.pointerId===camId){ camId=null; }
  }
  window.addEventListener('pointerup',endPtr); window.addEventListener('pointercancel',endPtr);
  function holdBtn(el, on, off){
    el.addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation(); SFX.init(); SFX.resume(); el.classList.add('down'); on(); try{el.setPointerCapture(e.pointerId);}catch(_){} });
    const up=()=>{ el.classList.remove('down'); off&&off(); };
    el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up); el.addEventListener('lostpointercapture',up);
  }
  holdBtn($('#jumpBtn'),()=>{ input.jump=true; input.jumpEdge=true; },()=>{ input.jump=false; });
  holdBtn($('#bubbleBtn'),()=>{ input.bubble=true; },()=>{ input.bubble=false; });
  holdBtn($('#diveBtn'),()=>{ input.dive=true; },()=>{ input.dive=false; });
  window.addEventListener('keydown',e=>{
    if(e.repeat) { keys[e.code]=true; return; }
    keys[e.code]=true;
    if(e.code==='Space'){ input.jump=true; input.jumpEdge=true; e.preventDefault(); }
    if(e.code==='KeyE'||e.code==='KeyF') input.bubble=true;
    if(e.code==='ShiftLeft'||e.code==='ShiftRight'||e.code==='KeyC') input.dive=true;
    if(e.code==='Enter' && S.mode==='title') startGame();
    SFX.init(); SFX.resume();
  });
  window.addEventListener('keyup',e=>{
    keys[e.code]=false;
    if(e.code==='Space') input.jump=false;
    if(e.code==='KeyE'||e.code==='KeyF') input.bubble=false;
    if(e.code==='ShiftLeft'||e.code==='ShiftRight'||e.code==='KeyC') input.dive=false;
  });
  function readMove(){
    let x=input.jx, y=input.jy;
    if(keys.KeyA||keys.ArrowLeft) x-=1; if(keys.KeyD||keys.ArrowRight) x+=1;
    if(keys.KeyW||keys.ArrowUp) y-=1; if(keys.KeyS||keys.ArrowDown) y+=1;
    const l=Math.hypot(x,y); if(l>1){ x/=l; y/=l; }
    return {x,y,mag:Math.min(1,l)};
  }

  // ============================================================
  //  게임 흐름
  // ============================================================
  function startGame(){
    $('#homeLink').style.display='none';
    SFX.init(); SFX.resume(); SFX.startMusic();
    S.mode='play';
    ui.title.classList.add('hide'); ui.hud.classList.add('on');
    renderBabyRow(); updateHUD(); applyLook();
    S.camYaw=S.yaw;
    if(babyCount()===0) setTimeout(()=>showBanner('아기 우파루파 5마리를 찾아줘!',3.4),400);
    else showBanner(`다시 왔구나! 🐣 ${babyCount()} / 5`,2.4);
    setTimeout(()=>{ if(S.mode==='play'&&babyCount()===0) showTip('💡 빛기둥이 있는 곳에 아기가 있어요!',4); },4200);
  }
  $('#startBtn').onclick=()=>{ $('#homeLink').style.display='none'; startGame(); };
  if(/axolotl-(slide|island)/.test(location.pathname)) $('#homeLink').style.display='flex';
  let resetArmed=0;
  $('#resetBtn').onclick=()=>{
    const btn=$('#resetBtn');
    if(Date.now()-resetArmed>4000){
      resetArmed=Date.now(); btn.textContent='한 번 더 누르면 모은 별과 아기가 지워져요';
      setTimeout(()=>{ if(Date.now()-resetArmed>=3900) btn.textContent='처음부터 다시 하기'; },4000);
      return;
    }
    try{ localStorage.removeItem(SAVE_KEY); }catch(e){}
    location.reload();
  };
  $('#winBtn').onclick=()=>{ ui.win.classList.add('hide'); };

  function collectStar(s){
    s.taken=true; s.pop=.35;
    if(!SAVE.stars.includes(s.id)) SAVE.stars.push(s.id);
    save();
    S.starCombo = S.starComboT>0 ? Math.min(S.starCombo+1,12) : 0; S.starComboT=1.6;
    SFX.star(S.starCombo);
    burst(s.x,s.y,s.z,[0xffe14d,0xffffff,0xffb347],18,3,4);
    updateHUD(); ui.starLine.classList.remove('bump'); void ui.starLine.offsetWidth; ui.starLine.classList.add('bump');
    tempFace('happy',.9);
    if(navigator.vibrate) try{ navigator.vibrate(15); }catch(e){}
    const n=starCount();
    if(n===STARS.length){
      setTimeout(()=>{
        SFX.unlock(); showBanner('⭐ 별을 모두 모았어요! 👑 왕관 획득!',3.6);
        SAVE.crown=true; save(); applyLook(); fireworks(4); checkWin();
      },500);
    } else if(n%10===0) popup(`⭐ ${n}개!`,'#ffe14d');
  }
  function findBaby(b){
    b.found=true; b.order=followOrder.length; followOrder.push(b); b.celebrate=2.2;
    if(!SAVE.babies.includes(b.def.id)) SAVE.babies.push(b.def.id);
    save();
    b.P.setFace('happy');
    SFX.found(); flash();
    heartAt(b.x,b.y+1,b.z,6);
    burst(b.x,b.y+1,b.z,[PALETTES[b.def.id].body,0xffffff,0xffe14d],40,4,6);
    renderBabyRow();
    const n=babyCount();
    showBanner(`🎉 ${b.def.name}를 찾았어요! (${n}/5)`,3);
    setTimeout(()=>{ if(n<5){ SFX.unlock(); popup(`🎨 ${PALETTES[b.def.id].name}색 옷이 생겼어요!`, hex(PALETTES[b.def.id].body)); } },1300);
    tempFace('happy',2);
    if(n===BABIES.length){
      setTimeout(()=>{
        showBanner('🌈 아기들을 모두 찾았어요!',4); SFX.unlock(); fireworks(8);
        rainbow.visible=true; S.rainbowGrow=0; SAVE.rainbowSeen=true; save(); checkWin();
      },2200);
    }
  }
  function checkWin(){
    const b=babyCount()===BABIES.length, s=starCount()===STARS.length;
    if(b&&s&&!SAVE.done){
      SAVE.done=true; save();
      setTimeout(()=>{
        $('#winIcon').textContent='🏆'; $('#winTitle').textContent='섬 대모험 완료!';
        $('#winText').innerHTML='아기 우파루파 5마리와 별 50개를<br>전부 찾았어요. 정말 대단해요!<br>무지개 옷과 왕관을 입어 봐요 🌈👑';
        ui.win.classList.remove('hide'); fireworks(10);
      },3200);
    } else if(b && !s && !SAVE.winBabiesShown){
      SAVE.winBabiesShown=true; save();
      setTimeout(()=>{
        $('#winIcon').textContent='🌈'; $('#winTitle').textContent='아기들을 다 찾았어요!';
        $('#winText').innerHTML=`아기들이 졸졸 따라와요.<br>🎨 무지개 옷이 생겼어요!<br>남은 별 ${STARS.length-starCount()}개도 찾아볼까요?`;
        ui.win.classList.remove('hide');
      },3600);
    }
  }
  let fwQueue=0, fwT=0;
  function fireworks(n){ fwQueue+=n; }
  function tempFace(name,t){ S.faceTmp=name; S.faceT=t; }

  // ============================================================
  //  플레이어 업데이트
  // ============================================================
  const G=28, WALK=7.6, SWIM=6.2;
  function updatePlayer(dt){
    const mv=S.mode==='play'?readMove():{x:0,y:0,mag:0};
    const fwdX=-Math.sin(S.camYaw), fwdZ=-Math.cos(S.camYaw);
    const rgtX=Math.cos(S.camYaw), rgtZ=-Math.sin(S.camYaw);
    let dx=rgtX*mv.x+fwdX*(-mv.y), dz=rgtZ*mv.x+fwdZ*(-mv.y);
    const spd=(S.swim?SWIM:WALK)*mv.mag;
    const dl=Math.hypot(dx,dz); if(dl>0){ dx/=dl; dz/=dl; }
    const acc=S.grounded||S.swim?10:6;
    S.vx=damp(S.vx,dx*spd,acc,dt); S.vz=damp(S.vz,dz*spd,acc,dt);
    if(mv.mag>.1){ S.yaw=dampAng(S.yaw,Math.atan2(-dx,-dz),10,dt); S.lastInput=elapsed; }

    // 점프 입력 버퍼
    if(input.jumpEdge){ S.jumpBuf=.15; input.jumpEdge=false; }
    else S.jumpBuf=Math.max(0,S.jumpBuf-dt);

    let nx=S.x+S.vx*dt, nz=S.z+S.vz*dt;
    // 충돌
    for(const c of colliders){
      if(S.y>c.top) continue;
      const ddx=nx-c.x, ddz=nz-c.z, d=Math.hypot(ddx,ddz), min=c.r+.55;
      if(d<min&&d>0.0001){ nx=c.x+ddx/d*min; nz=c.z+ddz/d*min; }
    }
    const r=Math.hypot(nx,nz);
    if(r>BOUND){ nx*=BOUND/r; nz*=BOUND/r; }
    S.x=nx; S.z=nz;
    const gy=groundAt(S.x,S.z);
    const depth=WATER_Y-gy;

    if(S.swim){
      let want=0;
      if(input.jump||keys.Space) want+=1;
      if(input.dive) want-=1;
      S.vy=damp(S.vy,want*5,4,dt);
      S.y+=S.vy*dt;
      const top=WATER_Y-.45;
      if(S.y>top){
        S.y=top; if(S.vy>0) S.vy=0;
        if(S.jumpBuf>0){ S.vy=10.5; S.y=WATER_Y; S.swim=false; S.grounded=false; S.jumpBuf=0; SFX.splash(); splashFx(); }
      }
      if(S.y<gy+.15){ S.y=gy+.15; if(S.vy<0) S.vy=0; }
      if(depth<1.0){ S.swim=false; S.y=Math.max(S.y,gy); S.grounded=true; S.vy=0; }
      if(S.y<WATER_Y-1 && Math.random()<dt*2.2) spawnP(S.x+rnd(-.2,.2),S.y+1.2,S.z+rnd(-.2,.2),0,rnd(1.5,2.5),0,1.2,0xe8ffff,-1.5);
    } else {
      // 지상/공중
      if(S.grounded){ S.coyote=.12; } else S.coyote=Math.max(0,S.coyote-dt);
      if(S.jumpBuf>0 && S.coyote>0){ S.vy=10.5; S.grounded=false; S.coyote=0; S.jumpBuf=0; SFX.jump(); burst(S.x,S.y+.1,S.z,0xffffff,6,1.2,1.5,4); }
      S.vy-=G*dt;
      if(!(input.jump||keys.Space) && S.vy>4 && S.bounceT<=0) S.vy-=G*.6*dt;   // 짧게 누르면 낮은 점프
      S.y+=S.vy*dt;
      S.bounceT=Math.max(0,S.bounceT-dt);
      // 버섯 튕기기
      if(S.vy<0){
        for(const m of MUSH){
          const hd=Math.hypot(S.x-m.x,S.z-m.z);
          if(hd<m.r*.95 && S.y<=m.capTop+.15 && S.y>m.capTop-.9){
            S.y=m.capTop; S.vy=(input.jump||keys.Space)?21:17.5; S.grounded=false; S.bounceT=.5;
            m.squash=1; SFX.boing(); burst(m.x,m.capTop,m.z,[0xff4d63,0xffffff],14,3,4);
            tempFace('wow',.8);
            break;
          }
        }
      }
      // 물에 들어감
      if(depth>1.0 && S.y<WATER_Y-.3){
        S.swim=true; S.grounded=false; S.vy*=.25;
        if(S.vy<-3) S.vy=-3;
        SFX.splash(); splashFx();
      } else if(S.y<=gy){
        if(!S.grounded && S.vy<-6){ SFX.land(); burst(S.x,gy+.1,S.z,gy<.3?0xbff4ff:0xf2ffe0,8,1.6,1.4,5); }
        S.y=gy; S.vy=0; S.grounded=true;
      } else if(S.grounded && S.y-gy<.45 && S.vy<=0){
        S.y=gy; S.vy=0;
      } else S.grounded=false;
      // 얕은 물에서 첨벙
      if(S.grounded && gy<WATER_Y && mv.mag>.3 && Math.random()<dt*10) spawnP(S.x+rnd(-.4,.4),WATER_Y+.05,S.z+rnd(-.4,.4),rnd(-1,1),rnd(1.5,3),rnd(-1,1),.5,0xdffcff,8);
    }

    // 비눗방울
    S.bubbleT-=dt;
    if(input.bubble && S.bubbleT<=0 && S.mode==='play'){
      S.bubbleT=.16;
      const fx=-Math.sin(S.yaw), fz=-Math.cos(S.yaw);
      blowBubble(S.x+fx*1.1, S.y+1.1, S.z+fz*1.1, fx, fz, Math.random()<.3);
      if(Math.random()<.4) SFX.blow();
      tempFace('water',.3);
    }

    // 춤 (가만히 있으면)
    const idle=elapsed-S.lastInput;
    if(S.mode==='play' && idle>7 && S.grounded && S.dance<=0 && !S.swim){ S.dance=2.2; S.lastInput=elapsed-2; SFX.giggle(); heartAt(S.x,S.y+2,S.z,2); }
    if(S.dance>0){ S.dance-=dt; if(mv.mag>.1||!S.grounded) S.dance=0; }

    // 표정
    if(S.faceT>0){ S.faceT-=dt; player.setFace(S.faceTmp); }
    else if(S.dance>0) player.setFace('happy');
    else if(S.swim && S.y<WATER_Y-.8) player.setFace('water');
    else if(!S.grounded && !S.swim && S.vy<-14) player.setFace('wow');
    else player.setFace('normal');

    // 모델 배치
    const moveAmt=clamp(Math.hypot(S.vx,S.vz)/WALK,0,1);
    player.root.position.set(S.x,S.y,S.z);
    let ry=S.yaw;
    if(S.dance>0) ry+=(1-S.dance/2.2)*TAU*2;
    player.root.rotation.y=ry;
    const tiltX=S.swim?clamp(S.vy*.09,-.5,.5):(!S.grounded?clamp(S.vy*.025,-.35,.3):0);
    player.model.rotation.x=damp(player.model.rotation.x,tiltX,8,dt);
    player.model.position.y=S.dance>0?Math.abs(Math.sin(S.dance*7))*.5:0;
    const sq=S.bounceT>0?1+S.bounceT*.3:1;
    player.model.scale.set(1/Math.sqrt(sq),sq,1/Math.sqrt(sq));
    animAxo(player, elapsed, moveAmt, S.swim, !S.grounded&&!S.swim);
    // 그림자
    const sh=player.shadow; sh.position.set(S.x,gy+.04,S.z);
    const hAbove=S.y-gy; sh.material.opacity=clamp(.5-hAbove*.05,.1,.5); sh.scale.setScalar(clamp(1-hAbove*.04,.5,1));

    // 발자국 기록 (아기들이 따라옴)
    const last=trail[trail.length-1];
    if(!last || Math.hypot(last.x-S.x,last.z-S.z)+Math.abs(last.y-S.y)>.22){
      trail.push({x:S.x,y:S.y,z:S.z,swim:S.swim}); if(trail.length>500) trail.shift();
    }
    SFX.setUnder&&SFX.setUnder(camera.position.y<WATER_Y);
  }
  function splashFx(){
    for(let i=0;i<26;i++){ const a=rnd(0,TAU), sp=rnd(1,3.5); spawnP(S.x+Math.cos(a)*.4,WATER_Y+.1,S.z+Math.sin(a)*.4,Math.cos(a)*sp,rnd(3,7),Math.sin(a)*sp,rnd(.5,.9),0xe6ffff,12); }
  }

  // ============================================================
  //  세계 업데이트
  // ============================================================
  const _q=new THREE.Quaternion(), _e=new THREE.Euler(), _v=new THREE.Vector3(), _s=new THREE.Vector3();
  function updateWorld(dt){
    // 별
    for(const s of STARS){
      let sc=1;
      if(s.taken){
        if(s.pop>0){ s.pop-=dt; sc=1+(.35-s.pop)*3; } else sc=0;
        s.glow.visible=false;
      } else if(S.mode==='play'){
        const d=Math.hypot(S.x-s.x,S.y+.8-s.y,S.z-s.z);
        if(d<1.45) collectStar(s);
      }
      _e.set(0,elapsed*2.2+s.id,0); _q.setFromEuler(_e);
      _v.set(s.x, s.y+Math.sin(elapsed*2+s.id)*.15+(s.taken?(.35-s.pop)*2:0), s.z);
      _s.setScalar(Math.max(0,sc));
      _m.compose(_v,_q,_s); starMesh.setMatrixAt(s.id,_m);
    }
    starMesh.instanceMatrix.needsUpdate=true;
    if(S.starComboT>0) S.starComboT-=dt;

    // 버섯
    for(const m of MUSH){
      if(m.squash>0){ m.squash=Math.max(0,m.squash-dt*3); }
      const k=m.squash, w=Math.sin((1-k)*Math.PI*3)*k;
      m.cap.scale.set(1+w*.25,1-w*.35,1+w*.25);
    }
    // 보물상자
    if(!chest.open && S.mode==='play' && Math.hypot(S.x-chest.x,S.z-chest.z)<3.2 && S.y<chest.y+3){
      chest.open=true; SFX.chest(); burst(chest.x,chest.y+1.2,chest.z,[0xffe14d,0xffffff,0x7fe8ff],40,3,5,1); showTip('💰 보물상자를 열었어요!',2.5);
    }
    if(chest.open){ chest.t=Math.min(1,chest.t+dt*1.5); chest.lid.rotation.x=-chest.t*1.9; chest.glow.material.opacity=.7*chest.t*(0.8+0.2*Math.sin(elapsed*4));
      if(Math.random()<dt*3) spawnP(chest.x+rnd(-.6,.6),chest.y+1.1,chest.z+rnd(-.4,.4),0,rnd(1,2),0,1.4,0xffe680,-1);
    }
    // 링
    for(const r of RINGS){
      r.obj.rotation.z=elapsed*.6; r.cd=Math.max(0,r.cd-dt);
      const s=1+Math.sin(elapsed*3+r.x)*.05; r.obj.scale.setScalar(s+(r.cd>0?r.cd*.4:0));
      if(S.mode==='play' && r.cd<=0 && Math.hypot(S.x-r.x,S.y+.6-r.y,S.z-r.z)<1.9){
        r.cd=1.2; SFX.ring(); burst(r.x,r.y,r.z,[0xbff7ff,0xffffff],24,3,3,0);
        const fx=-Math.sin(S.yaw), fz=-Math.cos(S.yaw); S.vx+=fx*10; S.vz+=fz*10;
      }
    }
    shafts.visible=camera.position.y<WATER_Y;
    for(const sh of shafts.children){ sh.material.opacity=.06+.04*Math.sin(elapsed*1.3+sh.position.x); }

    // 아기들
    for(const b of BABIES){
      const P=b.P;
      if(!b.found){
        const t=elapsed+b.i;
        if(b.def.sleep){ P.axo.position.y=-.06+Math.sin(t*1.5)*.03; P.root.rotation.y=b.yaw; animAxo(P,t*.4,0,false,false); }
        else if(b.def.water){ P.root.position.y=b.home.y+.6+Math.sin(t*2)*.25; P.root.rotation.y=b.yaw+Math.sin(t*.5)*.6; animAxo(P,t,0,true,false); }
        else { // 제자리 깡총
          const hop=Math.max(0,Math.sin(t*3.2)); P.root.position.y=b.home.y+hop*.45; P.root.rotation.y=b.yaw+Math.sin(t*.7)*.8;
          animAxo(P,t,0,false,hop>.05);
          if(Math.random()<dt*.3){ P.setFace('happy'); setTimeout(()=>{ if(!b.found) P.setFace('normal'); },600); }
        }
        b.mark.position.y=b.home.y+(b.def.water?2.4:2.0)+Math.sin(elapsed*3+b.i)*.15;
        b.beacon.material.opacity=.12+.06*Math.sin(elapsed*2+b.i);
        // 발견!
        if(S.mode==='play'){
          const d=Math.hypot(S.x-P.root.position.x,S.z-P.root.position.z), dy=S.y-P.root.position.y;
          if(d<(b.def.onMush!==undefined?3.0:2.5) && dy>-2 && dy<4.5) findBaby(b);
          else if(b.def.onMush!==undefined && d<11 && S.tipT<=0 && !S.swim) showTip('🍄 옆에 작은 버섯을 밟고 높이 뛰어 봐!',3);
        }
        b.x=P.root.position.x; b.y=P.root.position.y; b.z=P.root.position.z;
      } else {
        // 따라오기
        if(b.celebrate>0){
          b.celebrate-=dt;
          P.root.position.y=b.y+Math.abs(Math.sin(b.celebrate*6))*.9;
          P.root.rotation.y+=dt*8;
          animAxo(P,elapsed,0,false,true);
          b.beacon.material.opacity=Math.max(0,b.beacon.material.opacity-dt*.2);
          b.mark.visible=false;
          if(b.celebrate<=0){ b.beacon.visible=false; P.setFace('normal'); }
          continue;
        }
        b.beacon.visible=false; b.mark.visible=false;
        const idx=trail.length-1-(b.order+1)*6;
        let tx=S.x, ty=S.y, tz=S.z, tswim=S.swim;
        if(idx>=0){ const p=trail[idx]; tx=p.x; ty=p.y; tz=p.z; tswim=p.swim; }
        else { const fx=-Math.sin(S.yaw), fz=-Math.cos(S.yaw); tx=S.x-fx*(b.order+1)*1.3; tz=S.z-fz*(b.order+1)*1.3; ty=groundAt(tx,tz); if(ty<WATER_Y-1){ty=WATER_Y-.6;} }
        const ddx=tx-b.x, ddz=tz-b.z, dist=Math.hypot(ddx,ddz);
        if(dist>25){ b.x=tx; b.z=tz; b.y=ty; }
        const near=Math.hypot(S.x-b.x,S.z-b.z);
        const sp=dist>1.0||near>3?Math.min(dist*5,13):0;
        if(dist>.05){ b.x+=ddx/dist*Math.min(dist,sp*dt); b.z+=ddz/dist*Math.min(dist,sp*dt); }
        b.y=damp(b.y,ty,10,dt);
        b.swim=tswim;
        const moving=sp>0.5;
        if(moving) b.yaw=dampAng(b.yaw,Math.atan2(-ddx,-ddz),9,dt);
        else b.yaw=dampAng(b.yaw,Math.atan2(-(S.x-b.x),-(S.z-b.z)),3,dt);
        b.hop=moving&&!b.swim ? b.hop+dt*11 : 0;
        const hopY=b.swim?Math.sin(elapsed*3+b.i)*.1:Math.abs(Math.sin(b.hop))*.35;
        let ry=b.yaw;
        if(S.dance>0){ ry+=(1-S.dance/2.2)*TAU*2+b.i; }
        P.root.position.set(b.x,b.y+hopY+(S.dance>0?Math.abs(Math.sin(S.dance*7+b.i))*.4:0),b.z);
        P.root.rotation.y=ry;
        P.model.rotation.x=b.swim?clamp((ty-b.y)*.4,-.4,.4):0;
        animAxo(P,elapsed+b.i,moving?1:0,b.swim,!b.swim&&Math.abs(Math.sin(b.hop))>.3,1.2);
        P.setFace(S.dance>0||S.faceTmp==='happy'&&S.faceT>0?'happy':(b.swim&&b.y<WATER_Y-.8?'water':'normal'));
      }
      const sg=b.swim?terrainH(b.x,b.z):groundAt(b.x,b.z);
      P.shadow.position.set(P.root.position.x,(b.found?sg:Math.min(sg,P.root.position.y))+.04,P.root.position.z);
      P.shadow.scale.setScalar(.5);
    }

    // 물고기
    for(const f of fishes){
      const dP=Math.hypot(S.x-f.g.position.x,S.y-f.g.position.y,S.z-f.g.position.z);
      if(dP<3.2) f.scare=1;
      f.scare=Math.max(0,f.scare-dt*.6);
      const spd=f.sp*(1+f.scare*3);
      f.a+=spd*dt/Math.max(1,f.r)*4;
      const rr=f.r+f.scare*2.5;
      const x=f.cx+Math.cos(f.a)*rr, z=f.cz+Math.sin(f.a)*rr;
      let y=f.cy+Math.sin(f.a*2+f.ph)*.4;
      const g=terrainH(x,z); y=clamp(y,g+.5,WATER_Y-.5);
      const ox=f.g.position.x, oz=f.g.position.z;
      f.g.position.set(x,y,z);
      f.g.rotation.y=Math.atan2(-(x-ox),-(z-oz));
      f.tail.rotation.y=Math.sin(elapsed*(10+f.scare*14)+f.ph)*.5;
      f.g.visible = g < WATER_Y-1;
      if(f.heart>0){ f.heart-=dt; }
    }
    // 나비
    for(const b of butterflies){
      b.retarget-=dt;
      const dP=Math.hypot(S.x-b.g.position.x,S.z-b.g.position.z);
      if(b.retarget<=0 || dP<2.5){
        const a=rnd(0,TAU), r=Math.sqrt(Math.random())*46;
        b.tx=Math.cos(a)*r; b.tz=Math.sin(a)*r; b.retarget=rnd(4,9);
        if(dP<2.5){ b.tx=b.g.position.x+(b.g.position.x-S.x)*3; b.tz=b.g.position.z+(b.g.position.z-S.z)*3; b.retarget=2; }
      }
      const p=b.g.position;
      const dx=b.tx-p.x, dz=b.tz-p.z, d=Math.hypot(dx,dz)||1;
      const sp=dP<4?6:2.2;
      p.x+=dx/d*sp*dt; p.z+=dz/d*sp*dt;
      const gy=Math.max(terrainH(p.x,p.z),WATER_Y);
      p.y=damp(p.y,gy+1.6+Math.sin(elapsed*2+b.ph)*.7,2,dt);
      b.g.rotation.y=Math.atan2(-dx,-dz);
      const fl=Math.sin(elapsed*18+b.ph)*1.1;
      b.wl.rotation.z=fl; b.wr.rotation.z=-fl;
    }
    // 비눗방울
    for(const b of bubbles){
      if(b.life<=0) continue;
      b.life-=dt;
      b.vx*=Math.exp(-1.6*dt); b.vz*=Math.exp(-1.6*dt);
      b.vy=damp(b.vy, b.y<WATER_Y?2.6:.7, 1.5, dt);
      b.x+=b.vx*dt+Math.sin(elapsed*3+b.max*7)*dt*.3; b.y+=b.vy*dt; b.z+=b.vz*dt;
      const grow=Math.min(1,(b.max-b.life)*6);
      b.m.position.set(b.x,b.y,b.z); b.m.scale.setScalar(b.r*grow);
      b.hl.position.set(b.x-b.r*.35,b.y+b.r*.4,b.z); b.hl.scale.setScalar(b.r*.6*grow);
      let popNow=b.life<=0 || (b.y<WATER_Y && b.y+b.vy*dt>=WATER_Y-.1 && b.y>WATER_Y-.4);
      for(const f of fishes){ if(f.heart<=0 && f.g.visible && Math.hypot(f.g.position.x-b.x,f.g.position.y-b.y,f.g.position.z-b.z)<1.0){ f.heart=2; heartAt(f.g.position.x,f.g.position.y+.4,f.g.position.z,1); popNow=true; } }
      for(const bf of butterflies){ if(Math.hypot(bf.g.position.x-b.x,bf.g.position.y-b.y,bf.g.position.z-b.z)<1.0){ heartAt(bf.g.position.x,bf.g.position.y+.4,bf.g.position.z,1); popNow=true; } }
      if(popNow){
        b.life=0; b.m.visible=false; b.hl.visible=false;
        SFX.pop();
        for(let i=0;i<8;i++){ const a=i/8*TAU; spawnP(b.x,b.y,b.z,Math.cos(a)*2.4,rnd(-.5,1.5),Math.sin(a)*2.4,.35,0xdff8ff,0); }
      }
    }
    // 하트
    for(const h of hearts){
      if(h.life<=0) continue;
      h.life-=dt; h.y+=h.vy*dt; h.vy*=Math.exp(-.8*dt);
      const k=h.life/1.4, sz=h.sz*(k>.85?(1-k)/.15:1);
      h.s.position.set(h.x+Math.sin(h.life*5)*.15,h.y,h.z); h.s.scale.set(sz,sz,1);
      h.s.material.opacity=Math.min(1,k*2.5);
      if(h.life<=0) h.s.visible=false;
    }
    // 무지개
    if(rainbow.visible){
      S.rainbowGrow=Math.min(1,(S.rainbowGrow||0)+dt*.35);
      const k=1-Math.pow(1-S.rainbowGrow,3); rainbow.scale.set(k,k,k);
    }
    // 무지개 옷
    if(SAVE.color==='rainbow'){
      const h=(elapsed*.12)%1;
      player.mats.body.color.setHSL(h,.85,.72); player.mats.soft.color.setHSL((h+.08)%1,.9,.84);
      player.mats.deep.color.setHSL((h+.5)%1,.8,.6); player.mats.f1.color.setHSL((h+.3)%1,.85,.62); player.mats.f2.color.setHSL((h+.65)%1,.85,.7);
    }
    // 불꽃놀이
    if(fwQueue>0){ fwT-=dt; if(fwT<=0){ fwQueue--; fwT=rnd(.25,.5);
      const x=S.x+rnd(-14,14), y=Math.max(S.y,0)+rnd(12,20), z=S.z+rnd(-14,4);
      const cols=[[0xff5f98,0xffffff],[0xffe14d,0xff9a3d],[0x6fd8ff,0xffffff],[0x8fffaa,0xffe14d],[0xb38cff,0xff8fc8]][Math.floor(rnd(0,5))];
      for(let i=0;i<60;i++){ const a=rnd(0,TAU), e=Math.acos(rnd(-1,1)), sp=rnd(5,8);
        spawnP(x,y,z,Math.sin(e)*Math.cos(a)*sp,Math.cos(e)*sp,Math.sin(e)*Math.sin(a)*sp,rnd(1,1.6),cols[i%2],3); }
      SFX.firework(); } }
    // 힌트 화살표
    if(S.hintT>0 && S.hintTarget){
      S.hintT-=dt; arrow.visible=true;
      arrow.position.set(S.x,S.y+2.9+Math.sin(elapsed*5)*.15,S.z);
      arrow.rotation.y=Math.atan2(-(S.hintTarget.x-S.x),-(S.hintTarget.z-S.z));
      if(Math.hypot(S.hintTarget.x-S.x,S.hintTarget.z-S.z)<3) S.hintT=0;
    } else arrow.visible=false;
    // 구름
    for(const c of clouds){ c.position.x+=c.userData.speed*dt; if(c.position.x>320) c.position.x=-320; }
    // 물결
    rippleTex.offset.x=elapsed*.006; rippleTex.offset.y=elapsed*.004;
  }

  function updateParticles(dt){
    for(let i=0;i<P_MAX;i++){
      if(pLife[i]<=0) continue;
      pLife[i]-=dt;
      if(pLife[i]<=0){ pPos[i*3+1]=-999; continue; }
      pVel[i*3+1]-=pGrav[i]*dt;
      pPos[i*3]+=pVel[i*3]*dt; pPos[i*3+1]+=pVel[i*3+1]*dt; pPos[i*3+2]+=pVel[i*3+2]*dt;
      if(pLife[i]<.3){ const k=pLife[i]/.3; pCol[i*3]*=.92+k*.08; pCol[i*3+1]*=.92+k*.08; pCol[i*3+2]*=.92+k*.08; }
    }
    pGeo.attributes.position.needsUpdate=true; pGeo.attributes.color.needsUpdate=true;
  }

  // ============================================================
  //  카메라
  // ============================================================
  const camPos=new THREE.Vector3(), camLook=new THREE.Vector3();
  let camInit=false;
  function updateCamera(dt){
    if(S.mode==='title'){
      const a=elapsed*.06;
      camPos.set(Math.sin(a)*82, 34, Math.cos(a)*82);
      camera.position.copy(camPos); camera.lookAt(0,2,0);
      camInit=false;
      return;
    }
    const moving=Math.hypot(S.vx,S.vz)>1;
    if(moving && elapsed-S.camDragT>1.6){
      const mvSide=Math.abs(angDiff(S.camYaw,S.yaw));
      if(mvSide<2.4) S.camYaw=dampAng(S.camYaw,S.yaw,1.3,dt);
    }
    const under=S.swim && S.y<WATER_Y-1.2;
    const dist=under?6.2:S.camDist;
    const pitch=S.camPitch+(under?-.12:0);
    const tx=S.x, ty=S.y+1.3, tz=S.z;
    let cx=tx+Math.sin(S.camYaw)*Math.cos(pitch)*dist;
    let cz=tz+Math.cos(S.camYaw)*Math.cos(pitch)*dist;
    let cy=ty+Math.sin(pitch)*dist;
    const g=groundAt(cx,cz)+.7; if(cy<g) cy=g;
    if(under) cy=Math.min(cy,WATER_Y-.35);
    else if(cy<WATER_Y+.5) cy=WATER_Y+.5;
    if(!camInit){ camPos.set(cx,cy,cz); camLook.set(tx,ty,tz); camInit=true; }
    camPos.x=damp(camPos.x,cx,7,dt); camPos.y=damp(camPos.y,cy,7,dt); camPos.z=damp(camPos.z,cz,7,dt);
    camLook.x=damp(camLook.x,tx,12,dt); camLook.y=damp(camLook.y,ty,10,dt); camLook.z=damp(camLook.z,tz,12,dt);
    camera.position.copy(camPos); camera.lookAt(camLook);
  }
  function updateEnv(){
    const under=camera.position.y<WATER_Y;
    if(under!==S.wasUnder){
      S.wasUnder=under;
      if(under){ scene.fog.color.copy(FOG_WATER); scene.fog.near=1; scene.fog.far=42; sky.visible=false; renderer.setClearColor(FOG_WATER); }
      else { scene.fog.color.copy(FOG_AIR); scene.fog.near=70; scene.fog.far=280; sky.visible=true; }
      $('#waterTint').style.opacity=under?1:0;
    }
    if(S.swim!==S.wasSwim){ S.wasSwim=S.swim; document.body.classList.toggle('swim',S.swim); ui.jumpLab.textContent=S.swim?'위로':'점프'; }
  }

  // ============================================================
  //  메인 루프
  // ============================================================
  const clock=new THREE.Clock();
  let elapsed=0;
  const MINI=new MiniaturePost(renderer);
  const _fv=new THREE.Vector3();
  function resize(){
    const w=window.innerWidth, h=window.innerHeight;
    renderer.setSize(w,h,false); camera.aspect=w/h;
    camera.fov=w<h?68:58; camera.updateProjectionMatrix();
    MINI.setSize(w,h);
  }
  function setMini(on,quiet){
    SAVE.mini=on; save();
    document.querySelectorAll('.miniTxt').forEach(el=>el.textContent=on?'🔍 미니어처 켜짐':'🔍 미니어처 꺼짐');
    $('#miniBtn').style.opacity=on?1:.55;
    if(!quiet){ SFX.pop(); showTip(on?'🔍 미니어처 모드! 장난감 섬 같아요':'🔍 미니어처 끔',1.8); }
  }
  $('#miniBtn').onclick=()=>setMini(!SAVE.mini);
  document.querySelectorAll('.miniToggle').forEach(b=>b.onclick=()=>{ SFX.init(); setMini(!SAVE.mini); });
  // 폰이 버벅이면 미니어처를 끈다
  const perf={t:0,n:0,done:false};
  window.addEventListener('resize',resize);
  window.addEventListener('orientationchange',()=>setTimeout(resize,150));

  function frame(){
    requestAnimationFrame(frame);
    const dt=Math.min(.05,clock.getDelta())*(window.__TIMESCALE||1);
    elapsed+=dt;
    updatePlayer(dt);
    updateWorld(dt);
    updateParticles(dt);
    updateCamera(dt);
    updateEnv();
    if(bannerT>0){ bannerT-=dt; if(bannerT<=0) ui.banner.classList.remove('show'); }
    if(S.tipT>0){ S.tipT-=dt; if(S.tipT<=0) ui.tip.classList.remove('show'); }
    sky.position.copy(camera.position);
    if(SAVE.mini){
      if(S.mode==='play'&&!perf.done&&!window.__NO_AUTOQ){ perf.t+=dt; perf.n++; if(perf.t>4){ perf.done=true; if(perf.n/perf.t<30){ setMini(false,true); showTip('부드럽게 하려고 미니어처를 껐어요',2.5); } } }
      _fv.copy(player.root.position); _fv.y+=.9;
      MINI.band=S.mode==='title'?.2:.15; MINI.soft=.34; MINI.strength=camera.position.y<WATER_Y?.6:1;
      MINI.render(scene,camera,S.mode==='title'?.45:MINI.screenY(_fv,camera),Math.max(dt,.016));
    } else renderer.render(scene,camera);
  }

  // 시작
  if(SAVE.rainbowSeen || babyCount()===BABIES.length){ rainbow.visible=true; S.rainbowGrow=1; }
  // 이미 찾은 아기는 플레이어 뒤에 줄 세우기
  followOrder.forEach((b,i)=>{ b.x=S.x; b.z=S.z+(i+1)*1.3; b.y=groundAt(b.x,b.z); });
  if(SAVE.mini===undefined) SAVE.mini=true;
  setMini(!!SAVE.mini,true);
  applyLook();
  renderBabyRow();
  updateHUD();
  titleProgress();
  resize();
  frame();

  // 점검용
  window.__GAME__={S, STARS, BABIES, MUSH, start:startGame,
    warp(x,z,y){ S.x=x; S.z=z; S.y=(y!==undefined)?y:groundAt(x,z); S.vy=0; S.swim=false; S.grounded=true; camInit=false; trail.length=0; },
    groundAt, input, keys, SAVE};
})();
