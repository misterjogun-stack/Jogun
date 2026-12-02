"use strict";
(function(){
  // ============================================================
  //  유틸
  // ============================================================
  const $=s=>document.querySelector(s);
  const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
  const lerp=(a,b,t)=>a+(b-a)*t;
  const rnd=(a,b)=>a+Math.random()*(b-a);
  const damp=(a,b,l,dt)=>lerp(a,b,1-Math.exp(-l*dt));
  const TAU=Math.PI*2;
  const ss=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t);};
  let seed=1;
  const srnd=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
  const sr=(a,b)=>a+srnd()*(b-a);
  const spick=a=>a[Math.floor(srnd()*a.length)];

  const canvas=$('#c');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.0;
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();
  scene.fog=new THREE.Fog(0xffffff,60,320);
  const camera=new THREE.PerspectiveCamera(64,1,0.1,2000);

  // ============================================================
  //  텍스처
  // ============================================================
  function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
  function tex(c,rep){const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);t.anisotropy=4;return t;}
  const glowTex=(()=>{const c=cv(128,128),x=c.getContext('2d');const g=x.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.3,'rgba(255,255,255,.55)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);})();
  const dotTex=(()=>{const c=cv(64,64),x=c.getContext('2d');const g=x.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.5,'rgba(255,255,255,.75)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
  const petalTex=(()=>{const c=cv(64,64),x=c.getContext('2d');x.fillStyle='#fff';x.beginPath();x.ellipse(32,32,26,15,.5,0,TAU);x.fill();return new THREE.CanvasTexture(c);})();
  const tileTex=(()=>{const c=cv(128,128),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,128,128);
    x.fillStyle='rgba(0,0,0,.05)';for(let i=0;i<40;i++){x.fillRect(Math.random()*128,Math.random()*128,Math.random()*18,Math.random()*18);}
    x.strokeStyle='rgba(40,50,70,.22)';x.lineWidth=4;x.strokeRect(0,0,128,128);x.strokeStyle='rgba(255,255,255,.6)';x.lineWidth=2;x.strokeRect(4,4,120,120);
    return tex(c);})();
  const flowTex=(()=>{const c=cv(128,256),x=c.getContext('2d');x.fillStyle='rgba(255,255,255,.42)';x.fillRect(0,0,128,256);
    for(let i=0;i<70;i++){x.strokeStyle=`rgba(255,255,255,${rnd(.5,1).toFixed(2)})`;x.lineWidth=rnd(1,3.5);const px=rnd(0,128),py=rnd(0,256),l=rnd(20,70);
      x.beginPath();x.moveTo(px,py);x.bezierCurveTo(px+rnd(-6,6),py+l*.3,px+rnd(-6,6),py+l*.6,px+rnd(-4,4),py+l);x.stroke();}
    for(let i=0;i<40;i++){x.fillStyle='rgba(120,190,220,.25)';x.beginPath();x.ellipse(rnd(0,128),rnd(0,256),rnd(4,14),rnd(10,30),0,0,TAU);x.fill();}
    return tex(c);})();
  const rippleTex=(()=>{const c=cv(256,256),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,256,256);
    for(let i=0;i<70;i++){x.strokeStyle=`rgba(${Math.random()<.5?'210,250,255':'110,190,220'},${rnd(.3,.7).toFixed(2)})`;x.lineWidth=rnd(1,3);x.beginPath();const w=rnd(12,40);x.ellipse(rnd(0,256),rnd(0,256),w,w*.35,0,0,TAU);x.stroke();}
    return tex(c,[1,1]);})();
  const chevTex=(()=>{const c=cv(128,256),x=c.getContext('2d');x.fillStyle='#ffc93d';x.fillRect(0,0,128,256);
    x.fillStyle='#e08a12';for(let k=0;k<3;k++){const y=40+k*75;x.beginPath();x.moveTo(10,y+40);x.lineTo(64,y);x.lineTo(118,y+40);x.lineTo(118,y+62);x.lineTo(64,y+22);x.lineTo(10,y+62);x.closePath();x.fill();}
    x.fillStyle='rgba(255,255,255,.35)';x.fillRect(0,0,128,10);return new THREE.CanvasTexture(c);})();
  const boostTex=(()=>{const c=cv(128,256),x=c.getContext('2d');x.fillStyle='#2fd0ff';x.fillRect(0,0,128,256);
    x.fillStyle='#fff';for(let k=0;k<3;k++){const y=30+k*78;x.beginPath();x.moveTo(14,y+46);x.lineTo(64,y);x.lineTo(114,y+46);x.lineTo(114,y+66);x.lineTo(64,y+22);x.lineTo(14,y+66);x.closePath();x.fill();}
    return new THREE.CanvasTexture(c);})();
  const stripeTex=(()=>{const c=cv(256,16),x=c.getContext('2d');for(let i=0;i<8;i++){x.fillStyle=i%2?'#ffffff':'#ff4d6d';x.fillRect(i*32,0,32,16);}return new THREE.CanvasTexture(c);})();
  const sunTex=(()=>{const c=cv(256,256),x=c.getContext('2d');const g=x.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,'rgba(255,250,220,1)');g.addColorStop(.35,'rgba(255,220,150,.95)');g.addColorStop(.5,'rgba(255,170,110,.35)');g.addColorStop(1,'rgba(255,140,90,0)');x.fillStyle=g;x.fillRect(0,0,256,256);return new THREE.CanvasTexture(c);})();
  function sprite(t,size,opts){const s=new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({map:t,transparent:true,depthWrite:false},opts||{})));s.scale.set(size,size,1);return s;}

  // ============================================================
  //  하늘 / 빛
  // ============================================================
  const skyU={uTop:{value:new THREE.Color()},uMid:{value:new THREE.Color()},uBot:{value:new THREE.Color()}};
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1500,24,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:skyU,
    vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform vec3 uTop;uniform vec3 uMid;uniform vec3 uBot;varying vec3 vP;void main(){float h=normalize(vP).y;vec3 c=mix(uBot,uMid,smoothstep(-0.08,0.2,h));c=mix(c,uTop,smoothstep(0.15,0.8,h));gl_FragColor=vec4(c,1.0);}`}));
  scene.add(sky);
  const hemi=new THREE.HemisphereLight(0xffffff,0x9ab0c8,.9);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xfff0dc,1.2);sun.position.set(60,100,40);scene.add(sun);scene.add(sun.target);
  sun.castShadow=true; sun.shadow.mapSize.set(1024,1024);
  { const c=sun.shadow.camera; c.left=-26; c.right=26; c.top=26; c.bottom=-26; c.near=1; c.far=160; }
  sun.shadow.bias=-.0006; sun.shadow.normalBias=.03;
  const fill=new THREE.DirectionalLight(0xbcd8ff,.3);fill.position.set(-50,30,-60);scene.add(fill);
  const sunDisc=sprite(sunTex,260,{fog:false,blending:THREE.AdditiveBlending});sunDisc.visible=false;scene.add(sunDisc);
  // 하늘에 쓴 글씨
  const SKY_TEXT='조시훈 사랑해';
  const skyTextTex=(()=>{
    const c=cv(1024,256), x=c.getContext('2d');
    x.textAlign='center'; x.textBaseline='middle';
    const font='900 132px "Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    x.font=font;
    const w=x.measureText(SKY_TEXT).width, total=w+150, sx=512-total/2;
    // 구름처럼 뭉게뭉게 테두리
    x.lineJoin='round';
    x.strokeStyle='rgba(255,255,255,.55)'; x.lineWidth=48; x.strokeText(SKY_TEXT,sx+w/2,132);
    x.strokeStyle='#ff6fa8'; x.lineWidth=16; x.strokeText(SKY_TEXT,sx+w/2,132);
    const g=x.createLinearGradient(0,60,0,200); g.addColorStop(0,'#ffffff'); g.addColorStop(1,'#ffe0ee');
    x.fillStyle=g; x.fillText(SKY_TEXT,sx+w/2,132);
    // 하트
    const hx=sx+w+82, hy=128;
    x.save(); x.translate(hx,hy); x.scale(1.25,1.25);
    x.beginPath(); x.moveTo(0,40); x.bezierCurveTo(-60,0,-40,-48,0,-20); x.bezierCurveTo(40,-48,60,0,0,40); x.closePath();
    x.lineWidth=14; x.strokeStyle='#fff'; x.stroke(); x.fillStyle='#ff3d6e'; x.fill();
    x.fillStyle='rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(-18,-14,9,6,-.6,0,TAU); x.fill();
    x.restore();
    return new THREE.CanvasTexture(c);
  })();
  const skyText=new THREE.Sprite(new THREE.SpriteMaterial({map:skyTextTex,transparent:true,depthWrite:false,fog:false}));
  skyText.scale.set(300,75,1); skyText.renderOrder=-1; scene.add(skyText);
  const skyHearts=[];
  for(let k=0;k<6;k++){ const h=sprite(glowTex,40,{color:0xffb3d0,blending:THREE.AdditiveBlending,fog:false,opacity:.5}); scene.add(h); skyHearts.push(h); }
  let skyDir=0, skyPulse=0;

  // ============================================================
  //  테마 & 맵
  // ============================================================
  const THEMES={
    town:{sky:[0x4f9fee,0xb3dcff,0xffe6f0],fog:0xf2e4ee,fogFar:340,hemi:[0xffffff,0xa7b4cc,.95],sunC:0xfff0dc,sunI:1.25,
      canal:{lip:16,od:16,wallH:3.4,outer:0x9a9488,top:0xd2c8b6,wall:0xb3ab9c,floor:0x3f8b86},
      pipes:[0x52aef8,0x6fc0ff],water:0x6fd0dc,obs:['duck','barrel','boat'],ground:0x8fc66f,hill:0x86b98a,hill2:0x9cc6b0,amb:0xffc4dc,ambTex:'petal'},
    jungle:{sky:[0x2f8fe0,0x9edcff,0xe9fff0],fog:0xcdeedc,fogFar:300,hemi:[0xf4ffef,0x5f8a5a,1.0],sunC:0xfff4d6,sunI:1.2,
      canal:{lip:12,od:22,wallH:7.5,outer:0x76634d,top:0x5aa944,wall:0x9a8670,floor:0x2c766c},
      pipes:[0x7cc24a,0x93d158],water:0x7fe0cf,obs:['log','rock','croc'],ground:0x3f8f45,hill:0x3e8c4a,hill2:0x2f7a3f,amb:0xc8ffb0,ambTex:'dot'},
    park:{sky:[0x2b86ee,0x9ad6ff,0xffffff],fog:0xddf0ff,fogFar:520,hemi:[0xffffff,0xa0c4e0,1.0],sunC:0xffffff,sunI:1.25,
      canal:{lip:1.2,od:2.4,wallH:3.6,outer:0x3f8fd8,top:0xffffff,wall:0xe9f4ff,floor:0x4fb2ff},
      pipes:[0x3fa9ff,0xffc83d,0xff6fa8,0x4fd87a,0xa87bff],water:0xdff8ff,obs:['donut','ball','duck'],ground:0x7fd36a,hill:0x7fc4ff,hill2:0xffffff,amb:0xffffff,ambTex:'dot',elevated:true},
    coast:{sky:[0x2e2866,0xff8c6e,0xffd79a],fog:0xffb08e,fogFar:420,hemi:[0xffe2c8,0x6a5a8a,.9],sunC:0xffb27a,sunI:1.3,
      canal:{lip:10,od:34,wallH:4.2,outer:0xa8744a,top:0x8cb35a,wall:0xd6a46c,floor:0x2c7a88},
      pipes:[0xff8a5c,0xffc06b],water:0x8fe6f0,obs:['buoy','barrel','duck'],ground:0x1f6f8f,hill:0x7a4f6e,hill2:0x553d70,amb:0xffe0a0,ambTex:'dot',sea:true}
  };
  const MAPS=[
    {id:'town',name:'벚꽃 마을 수로',e:'🌸',color:'linear-gradient(160deg,#ffb3d0,#ff7fae)',base:23,startY:150,pieces:[
      {t:'canal',len:70,fall:2,calm:1},
      {t:'canal',len:110,turn:.45,fall:6},
      {t:'canal',len:100,turn:-.65,fall:5,ramps:2},
      {t:'lake',len:70,depth:6},
      {t:'canal',len:110,turn:.55,fall:7,ramps:1,boosts:1},
      {t:'canal',len:70,fall:2},
      {t:'drop',len:12,fall:26},
      {t:'lake',len:55,depth:9,deep:1},
      {t:'pipe',len:130,turn:1.4,fall:16},
      {t:'tube',len:100,turn:-1.7,fall:13},
      {t:'pipe',len:70,turn:.3,fall:5,ramps:1},
      {t:'goal',len:70}]},
    {id:'jungle',name:'정글 폭포 계곡',e:'🌴',color:'linear-gradient(160deg,#8be38a,#2fa86a)',base:24,startY:260,pieces:[
      {t:'canal',len:70,fall:2,calm:1},
      {t:'canal',len:110,turn:.7,fall:7},
      {t:'drop',len:12,fall:32},
      {t:'lake',len:60,depth:9,deep:1},
      {t:'canal',len:100,turn:-.8,fall:6,ramps:2},
      {t:'canal',len:80,turn:.45,fall:4,boosts:1},
      {t:'drop',len:15,fall:48},
      {t:'lake',len:75,depth:11,deep:1},
      {t:'pipe',len:130,turn:1.6,fall:16},
      {t:'tube',len:90,turn:-1.3,fall:10},
      {t:'canal',len:60,fall:3,ramps:1},
      {t:'goal',len:70}]},
    {id:'park',name:'하늘 워터파크',e:'🎢',color:'linear-gradient(160deg,#8fd8ff,#3f8ff0)',base:26,startY:190,pieces:[
      {t:'pipe',len:70,fall:3,calm:1},
      {t:'pipe',len:110,turn:1.4,fall:12},
      {t:'tube',len:150,turn:-3.6,fall:22},
      {t:'drop',len:14,fall:26},
      {t:'lake',len:45,depth:6,deep:1},
      {t:'pipe',len:110,turn:1.8,fall:14,boosts:2},
      {t:'tube',len:130,turn:3.2,fall:18},
      {t:'pipe',len:70,fall:4,ramps:2},
      {t:'drop',len:16,fall:52},
      {t:'lake',len:55,depth:9,deep:1},
      {t:'goal',len:60}]},
    {id:'coast',name:'노을 바다 절벽',e:'🌅',color:'linear-gradient(160deg,#ffc07a,#ff6f8f)',base:25,startY:230,pieces:[
      {t:'canal',len:70,fall:2,calm:1},
      {t:'canal',len:110,turn:-.6,fall:6,ramps:1},
      {t:'lake',len:65,depth:6},
      {t:'canal',len:100,turn:.8,fall:6,ramps:2},
      {t:'pipe',len:110,turn:-1.5,fall:13,boosts:1},
      {t:'drop',len:12,fall:26},
      {t:'lake',len:50,depth:8,deep:1},
      {t:'canal',len:90,turn:.5,fall:4},
      {t:'canal',len:55,fall:1},
      {t:'drop',len:20,fall:80,mega:1},
      {t:'lake',len:60,depth:12,deep:1,sea:1},
      {t:'goal',len:60}]}
  ];
  const PROF={canal:{hw:4,R:1.3,wallH:3.4,wd:.35},pipe:{hw:4.3,R:4.3,wallH:4.7,wd:.03},tube:{hw:4.3,R:4.3,wallH:4.7,wd:.03}};

  // ============================================================
  //  코스 데이터
  // ============================================================
  let T=null;          // 현재 코스
  const mapGroup=new THREE.Group();scene.add(mapGroup);
  function profH(a,hw,R){ a=Math.abs(a); const flat=hw-R; if(a<=flat) return 0; if(a>=hw) return R+(a-hw)*30; const d=a-flat; return R-Math.sqrt(Math.max(0,R*R-d*d)); }
  function profD(u,hw,R){ const e=.05; return (profH(u+e,hw,R)-profH(u-e,hw,R))/(2*e); }

  // 보간 샘플
  const TS={x:0,z:0,y:0,th:0,hw:4,R:1.3,wh:3,wd:.35,W:NaN,type:0,pi:0,rx:1,rz:0,lip:0,od:0,k:0};
  const TYPES=['canal','pipe','tube','drop','lake','goal'];
  function at(s,o){
    o=o||TS;
    const N=T.N; s=clamp(s,0,N-1.001); const i=Math.floor(s), f=s-i;
    o.x=lerp(T.X[i],T.X[i+1],f); o.z=lerp(T.Z[i],T.Z[i+1],f); o.y=lerp(T.Y[i],T.Y[i+1],f);
    o.th=lerp(T.TH[i],T.TH[i+1],f); o.hw=lerp(T.HW[i],T.HW[i+1],f); o.R=lerp(T.RR[i],T.RR[i+1],f);
    o.wh=lerp(T.WH[i],T.WH[i+1],f); o.wd=lerp(T.WD[i],T.WD[i+1],f);
    const w0=T.WL[i], w1=T.WL[i+1]; o.W=isNaN(w0)?w1:(isNaN(w1)?w0:lerp(w0,w1,f));
    o.type=T.TY[f<.5?i:i+1]; o.pi=T.PI[f<.5?i:i+1];
    o.rx=Math.cos(o.th); o.rz=-Math.sin(o.th);
    o.lip=T.LIP[i]; o.od=T.OD[i];
    o.k=(T.TH[Math.min(N-1,i+2)]-T.TH[Math.max(0,i-2)])/4;
    return o;
  }
  const _ta={};
  function world(s,u,y,out){ at(s,_ta); out=out||new THREE.Vector3(); return out.set(_ta.x+_ta.rx*u, y, _ta.z+_ta.rz*u); }
  function rampBump(s,u){
    let h=0;
    for(const r of T.ramps){ const t=(s-r.s)/r.len; if(t>=0&&t<=1&&Math.abs(u-r.u)<r.w/2) h=Math.max(h,r.h*t); }
    return h;
  }
  function rideY(s,u){ at(s,_ta); return _ta.y+Math.max(profH(u,_ta.hw,_ta.R),_ta.wd)+rampBump(s,u); }

  // ============================================================
  //  맵 만들기
  // ============================================================
  const M={}; // 공용 재질
  M.leaf=new THREE.MeshLambertMaterial({color:0xffffff,flatShading:true});
  M.plain=new THREE.MeshLambertMaterial({color:0xffffff});
  M.dark=new THREE.MeshLambertMaterial({color:0x3a3430});
  M.wood=new THREE.MeshLambertMaterial({color:0xb07a48});
  M.woodD=new THREE.MeshLambertMaterial({color:0x6e4a2c});
  M.black=new THREE.MeshStandardMaterial({color:0x1b1420,roughness:.4});
  M.white=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.5});
  M.gold=new THREE.MeshStandardMaterial({color:0xffcf3d,roughness:.3,metalness:.5,emissive:0xff9d00,emissiveIntensity:.6});
  M.warm=new THREE.MeshBasicMaterial({color:0xffe9a8});
  const trackMat=new THREE.MeshPhongMaterial({vertexColors:true,map:tileTex,side:THREE.DoubleSide,shininess:26,specular:0x262626});
  const flowMat=new THREE.MeshPhongMaterial({vertexColors:true,map:flowTex,transparent:true,depthWrite:false,shininess:90,specular:0xffffff,side:THREE.DoubleSide});
  const lakeMat=new THREE.MeshPhongMaterial({color:0x48c8d8,map:rippleTex,transparent:true,opacity:.62,depthWrite:false,shininess:100,specular:0xffffff,side:THREE.DoubleSide,emissive:0x0a5a70,emissiveIntensity:.3});

  function disposeMap(){
    mapGroup.traverse(o=>{ if(o.geometry) o.geometry.dispose(); if(o.material&&o.userData.ownMat){ (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose()); } });
    while(mapGroup.children.length) mapGroup.remove(mapGroup.children[0]);
  }
  const _o=new THREE.Object3D(), _m=new THREE.Matrix4(), _c=new THREE.Color();
  function instanced(parts,list){
    if(!list.length) return;
    for(const p of parts){
      const im=new THREE.InstancedMesh(p.geo,p.mat,list.length);
      const lm=new THREE.Matrix4().compose(new THREE.Vector3(...(p.pos||[0,0,0])),new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot||[0,0,0]))),new THREE.Vector3(...(p.scale||[1,1,1])));
      list.forEach((it,i)=>{
        _o.position.set(it.x,it.y,it.z); _o.rotation.set(it.rx||0,it.ry||0,it.rz||0);
        if(Array.isArray(it.s)) _o.scale.set(it.s[0],it.s[1],it.s[2]); else _o.scale.setScalar(it.s||1);
        _o.updateMatrix(); _m.multiplyMatrices(_o.matrix,lm); im.setMatrixAt(i,_m);
        if(p.color) im.setColorAt(i,_c.setHex(p.color(it,i)));
      });
      im.instanceMatrix.needsUpdate=true; if(im.instanceColor) im.instanceColor.needsUpdate=true;
      im.frustumCulled=false; im.castShadow=true;
      mapGroup.add(im);
    }
  }
  const shade=(hex,k)=>{_c.setHex(hex); _c.multiplyScalar(k); return _c.getHex();};

  function buildMap(idx){
    disposeMap();
    const map=MAPS[idx], th=THEMES[map.id];
    seed=1000+idx*77;
    // ---------- 샘플 ----------
    let N=1; for(const p of map.pieces) N+=p.len;
    const A=n=>new Float32Array(n);
    T={map,theme:th,idx,N,X:A(N),Z:A(N),Y:A(N),TH:A(N),HW:A(N),RR:A(N),WH:A(N),WD:A(N),WL:A(N).fill(NaN),TY:new Uint8Array(N),PI:new Uint16Array(N),LIP:A(N),OD:A(N),
       pieceStart:[],ramps:[],boosts:[],stars:[],obs:[],drops:[],lakes:[],bridges:[],goalS:0,minY:1e9,colors:[]};
    let i=0, Y=map.startY, thd=0;
    let prev=null;
    map.pieces.forEach((p,pi)=>{
      const base=p.t==='drop'?prev:(p.t==='pipe'||p.t==='tube')?PROF[p.t]:PROF.canal;
      const prof=Object.assign({},base);
      if(p.t!=='drop'&&p.t!=='pipe'&&p.t!=='tube'){ prof.wallH=th.canal.wallH; }
      if(p.t==='goal'){ prof.hw=5.5; }
      const lip=(p.t==='pipe'||p.t==='tube')?.7:(p.t==='drop'?(prev.lip):th.canal.lip);
      const od=(p.t==='pipe'||p.t==='tube')?1.8:(p.t==='drop'?prev.od:th.canal.od);
      prof.lip=lip; prof.od=od;
      const pc=(p.t==='pipe'||p.t==='tube')?th.pipes[pi%th.pipes.length]:null;
      T.colors[pi]=pc;
      T.pieceStart[pi]=i;
      const Y0=Y, W=Y0+(prev?prev.wd:prof.wd)+.0;
      if(p.t==='drop') T.drops.push({s:i,e:i+p.len,fall:p.fall,mega:!!p.mega,warned:false});
      if(p.t==='lake') T.lakes.push({s:i,e:i+p.len,W:Y0+PROF.canal.wd,deep:!!p.deep,sea:!!p.sea});
      if(p.t==='goal') T.goalS=i;
      for(let j=0;j<p.len;j++){
        const t=j/p.len;
        let y;
        if(p.t==='drop') y=Y0-p.fall*t*t;
        else if(p.t==='lake'){
          const din=p.deep?.12:.28, dout=.78;
          const dip=t<din?Math.sin(t/din*Math.PI/2):(t>dout?1-ss(dout,1,t):1);
          y=Y0-p.depth*dip;
          T.WL[i]=Y0+PROF.canal.wd;
        } else y=Y0-(p.fall||0)*t;
        T.Y[i]=y; T.TH[i]=thd; thd+=(p.turn||0)/p.len;
        const k=(p.t==='drop'||!prev)?1:Math.min(1,j/14);
        const src=prev||prof;
        T.HW[i]=lerp(src.hw,prof.hw,k); T.RR[i]=lerp(src.R,prof.R,k); T.WD[i]=lerp(src.wd,prof.wd,k);
        T.WH[i]=lerp(src.wallH,prof.wallH,k); T.LIP[i]=lerp(src.lip,prof.lip,k); T.OD[i]=lerp(src.od,prof.od,k);
        if(p.t==='lake') T.WH[i]=Math.max(T.WH[i],T.WL[i]-y+2.6);
        T.TY[i]=TYPES.indexOf(p.t); T.PI[i]=pi;
        i++;
      }
      Y=(p.t==='lake')?Y0:Y0-(p.fall||0);
      prev=prof;
    });
    // 끝 샘플
    T.Y[i]=Y; T.TH[i]=thd; T.HW[i]=T.HW[i-1]; T.RR[i]=T.RR[i-1]; T.WD[i]=T.WD[i-1]; T.WH[i]=T.WH[i-1]; T.LIP[i]=T.LIP[i-1]; T.OD[i]=T.OD[i-1]; T.TY[i]=T.TY[i-1]; T.PI[i]=T.PI[i-1];
    // 부드럽게 (낙하 구간은 그대로)
    const smooth=(arr,r,keep)=>{ const c=Float32Array.from(arr); for(let a=0;a<N;a++){ if(keep&&keep(a)) continue; let s=0,n=0; for(let b=-r;b<=r;b++){ const q=clamp(a+b,0,N-1); s+=c[q]; n++; } arr[a]=s/n; } };
    const isDrop=a=>T.TY[a]===3||T.TY[clamp(a+1,0,N-1)]===3;
    smooth(T.Y,3,isDrop); smooth(T.Y,2,isDrop);
    smooth(T.TH,5); smooth(T.TH,5);
    // 위치 적분
    let x=0,z=0;
    for(let a=0;a<N;a++){ T.X[a]=x; T.Z[a]=z; x-=Math.sin(T.TH[a]); z-=Math.cos(T.TH[a]); T.minY=Math.min(T.minY,T.Y[a]); }

    buildTrackMesh(th);
    placeItems(th);
    buildDecor(th,map);
    applyTheme(th);
  }

  function buildTrackMesh(th){
    const N=T.N, NP=27;
    const pos=new Float32Array(N*NP*3), col=new Float32Array(N*NP*3), uv=new Float32Array(N*NP*2);
    const cc=th.canal;
    const tmpU=new Float32Array(NP), tmpH=new Float32Array(NP), reg=new Uint8Array(NP);
    for(let a=0;a<N;a++){
      const hw=T.HW[a],R=T.RR[a],wh=T.WH[a],lip=T.LIP[a],od=T.OD[a],flat=hw-R;
      let n=0;
      const push=(u,h,r)=>{tmpU[n]=u;tmpH[n]=h;reg[n]=r;n++;};
      // 왼쪽
      push(-hw-lip,wh-od,0); push(-hw-lip,wh,0);
      push(-hw-lip,wh,1); push(-hw,wh,1);
      push(-hw,wh,2); push(-hw,R,2);
      for(let k=0;k<=6;k++){ const an=k/6*Math.PI/2; push(-flat-R*Math.cos(an), R-R*Math.sin(an),3); }
      push(0,0,3);
      for(let k=6;k>=0;k--){ const an=k/6*Math.PI/2; push(flat+R*Math.cos(an), R-R*Math.sin(an),3); }
      push(hw,R,2); push(hw,wh,2);
      push(hw,wh,1); push(hw+lip,wh,1);
      push(hw+lip,wh,0); push(hw+lip,wh-od,0);
      const pi=T.PI[a], pc=T.colors[pi], ty=T.TY[a];
      const isPipe=pc!=null;
      const cols=isPipe?[shade(pc,.72),0xffffff,shade(pc,.88),pc]:[cc.outer,cc.top,cc.wall,ty===3?0xe9fbff:cc.floor];
      const rx=Math.cos(T.TH[a]), rz=-Math.sin(T.TH[a]);
      let acc=0;
      for(let k=0;k<NP;k++){
        const o=(a*NP+k);
        pos[o*3]=T.X[a]+rx*tmpU[k]; pos[o*3+1]=T.Y[a]+tmpH[k]; pos[o*3+2]=T.Z[a]+rz*tmpU[k];
        if(k>0) acc+=Math.hypot(tmpU[k]-tmpU[k-1],tmpH[k]-tmpH[k-1]);
        uv[o*2]=acc/(isPipe?1.4:2.2); uv[o*2+1]=a/(isPipe?1.4:2.2);
        _c.setHex(cols[reg[k]]);
        if(!isPipe&&reg[k]===2){ const v=.92+.08*Math.sin(a*.7+k); _c.multiplyScalar(v); }
        col[o*3]=_c.r; col[o*3+1]=_c.g; col[o*3+2]=_c.b;
      }
    }
    const idx=[];
    for(let a=0;a<N-1;a++) for(let k=0;k<NP-1;k++){
      const p=a*NP+k, q=(a+1)*NP+k;
      idx.push(p,q,p+1, p+1,q,q+1);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('color',new THREE.BufferAttribute(col,3)); g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    g.setIndex(idx); g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,trackMat); mesh.frustumCulled=false; mesh.receiveShadow=true; mapGroup.add(mesh);

    // 터널 지붕
    {
      const NC=13, ps=[],cs=[],us=[],ix=[]; let cnt=0, prevTube=false;
      for(let a=0;a<N;a++){
        const tube=T.TY[a]===2;
        if(tube){
          const hw=T.HW[a],wh=T.WH[a],rx=Math.cos(T.TH[a]),rz=-Math.sin(T.TH[a]);
          const pc=T.colors[T.PI[a]]||0x52aef8;
          const ring=(a%10)<1;
          for(let k=0;k<NC;k++){
            const an=k/(NC-1)*Math.PI, u=-Math.cos(an)*hw, h=wh+Math.sin(an)*hw*.92;
            ps.push(T.X[a]+rx*u,T.Y[a]+h,T.Z[a]+rz*u); _c.setHex(ring?0xffffff:shade(pc,.8)); cs.push(_c.r,_c.g,_c.b); us.push(k/2,a/1.4);
          }
          if(prevTube){ const b=cnt-NC, c2=cnt; for(let k=0;k<NC-1;k++) ix.push(b+k,c2+k,b+k+1, b+k+1,c2+k,c2+k+1); }
          cnt+=NC;
        }
        prevTube=tube;
      }
      if(ps.length){
        const g2=new THREE.BufferGeometry(); g2.setAttribute('position',new THREE.Float32BufferAttribute(ps,3)); g2.setAttribute('color',new THREE.Float32BufferAttribute(cs,3)); g2.setAttribute('uv',new THREE.Float32BufferAttribute(us,2));
        g2.setIndex(ix); g2.computeVertexNormals(); const m=new THREE.Mesh(g2,trackMat); m.frustumCulled=false; mapGroup.add(m);
      }
    }
    // 흐르는 물
    {
      const NW=13, ps=[],cs=[],us=[],ix=[]; let cnt=0, prevOn=false;
      for(let a=0;a<N;a++){
        const on=T.TY[a]!==4;
        if(on){
          const hw=T.HW[a],R=T.RR[a],wd=T.WD[a],rx=Math.cos(T.TH[a]),rz=-Math.sin(T.TH[a]);
          const isPipe=T.colors[T.PI[a]]!=null, drop=T.TY[a]===3;
          if(drop) _c.setHex(0xffffff); else if(isPipe){ _c.setHex(T.colors[T.PI[a]]); _c.lerp(new THREE.Color(0xffffff),.6); } else _c.setHex(th.water);
          for(let k=0;k<NW;k++){
            const u=(k/(NW-1)*2-1)*(hw-.12), h=Math.max(profH(u,hw,R)+.05,wd);
            ps.push(T.X[a]+rx*u,T.Y[a]+h,T.Z[a]+rz*u); cs.push(_c.r,_c.g,_c.b); us.push(k/(NW-1)*1.5,a/9);
          }
          if(prevOn){ const b=cnt-NW,c2=cnt; for(let k=0;k<NW-1;k++) ix.push(b+k,c2+k,b+k+1, b+k+1,c2+k,c2+k+1); }
          cnt+=NW;
        }
        prevOn=on;
      }
      const g3=new THREE.BufferGeometry(); g3.setAttribute('position',new THREE.Float32BufferAttribute(ps,3)); g3.setAttribute('color',new THREE.Float32BufferAttribute(cs,3)); g3.setAttribute('uv',new THREE.Float32BufferAttribute(us,2));
      g3.setIndex(ix); g3.computeVertexNormals(); const m=new THREE.Mesh(g3,flowMat); m.frustumCulled=false; m.renderOrder=1; m.receiveShadow=true; mapGroup.add(m);
    }
    // 깊은 물 수면
    for(const L of T.lakes){
      const ps=[],us=[],ix=[];
      for(let a=Math.max(0,L.s-2);a<=Math.min(N-1,L.e+1);a++){
        const hw=T.HW[a]+.02,rx=Math.cos(T.TH[a]),rz=-Math.sin(T.TH[a]);
        ps.push(T.X[a]-rx*hw,L.W,T.Z[a]-rz*hw, T.X[a]+rx*hw,L.W,T.Z[a]+rz*hw); us.push(0,a/8,1.2,a/8);
        const c=ps.length/3; if(c>=4) ix.push(c-4,c-2,c-3, c-3,c-2,c-1);
      }
      const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(ps,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(us,2)); g.setIndex(ix); g.computeVertexNormals();
      const m=new THREE.Mesh(g,lakeMat); m.renderOrder=2; m.frustumCulled=false; mapGroup.add(m);
    }
  }

  // ---------- 별, 장애물, 점프대 ----------
  const LANES=[-2.3,0,2.3];
  const OBS_H={duck:1.5,barrel:1.2,boat:.9,log:.7,rock:1.4,croc:.8,donut:.7,ball:1.3,buoy:1.5};
  const OBS_R={duck:.8,barrel:.7,boat:1.1,log:1.6,rock:.9,croc:1.1,donut:.9,ball:.75,buoy:.6};
  function placeItems(th){
    const map=T.map, N=T.N;
    const addStar=(s,u,y,big)=>T.stars.push({s,u,y,big:!!big,taken:false,pop:0});
    const rowStars=(s0,u,n,gap)=>{ for(let k=0;k<n;k++){ const s=s0+k*gap; addStar(s,u,rideY(s,u)+1.0); } };
    map.pieces.forEach((p,pi)=>{
      const s0=T.pieceStart[pi], s1=s0+p.len;
      const nextT=(map.pieces[pi+1]||{}).t;
      if(p.t==='canal'||p.t==='pipe'||p.t==='tube'){
        const end=s1-((nextT==='drop'||nextT==='lake')?16:6);
        let s=s0+(p.calm?28:12);
        // 점프대 위치 미리 고르기
        const rampAt=[]; for(let k=0;k<(p.ramps||0);k++) rampAt.push(s0+p.len*(k+1)/((p.ramps||0)+1));
        const boostAt=[]; for(let k=0;k<(p.boosts||0);k++) boostAt.push(s0+p.len*(k+.5)/((p.boosts||0)));
        while(s<end){
          const rA=rampAt.find(r=>Math.abs(r-s)<14);
          const bA=boostAt.find(r=>Math.abs(r-s)<14);
          if(rA!==undefined){
            const full=srnd()<.45, u=full?0:spick(LANES);
            const r={s:rA,len:6,h:1.9,u,w:full?6.4:3.2};
            T.ramps.push(r);
            // 점프 궤적 위 별
            const vy=T.map.base*(r.h/r.len), base=rideY(rA+r.len-.1,u)+.9;
            for(let d=2;d<=14;d+=3){ const tt=d/T.map.base; addStar(rA+r.len+d,u,base+vy*tt-15*tt*tt+.3, d===8); }
            rampAt.splice(rampAt.indexOf(rA),1);
            s=rA+r.len+20; continue;
          }
          if(bA!==undefined){
            const u=spick(LANES);
            T.boosts.push({s:bA,u,w:3,len:5,used:false});
            rowStars(bA+8,u,5,3);
            boostAt.splice(boostAt.indexOf(bA),1);
            s=bA+26; continue;
          }
          const r=srnd();
          if(p.calm && s<s0+50){ rowStars(s,LANES[1],5,3); s+=24; continue; }
          if(r<.38){ // 별 줄
            if(srnd()<.5) rowStars(s,spick(LANES),5,3);
            else { for(let k=0;k<7;k++){ const ss2=s+k*3, u=Math.sin(k/6*Math.PI*2)*2.3; addStar(ss2,u,rideY(ss2,u)+1.0); } }
            s+=sr(20,28);
          } else if(r<.78){ // 장애물 (한 줄은 비움)
            const kind=spick(th.obs);
            const free=Math.floor(srnd()*3);
            const lanes=srnd()<.4?[0,1,2].filter(l=>l!==free):[spick([0,1,2])];
            for(const l of lanes) T.obs.push({s,u:LANES[l],kind});
            if(lanes.length===2) rowStars(s-3,LANES[free],3,3);
            s+=sr(24,32);
          } else { // 장애물 + 그 위로 점프 별
            const l=Math.floor(srnd()*3), kind=spick(th.obs);
            T.obs.push({s,u:LANES[l],kind});
            for(let k=-1;k<=1;k++) addStar(s+k*2.2,LANES[l],rideY(s,LANES[l])+2.6-Math.abs(k)*.5);
            s+=sr(24,30);
          }
        }
      } else if(p.t==='drop'){
        // 떨어지는 길에 별 기둥
        const v=T.map.base, y0=T.Y[s0]+T.WD[s0]+1.0;
        for(let tt=.12;tt<2.6;tt+=.13){
          const s=s0+v*tt, y=y0-15*tt*tt;
          if(y<T.Y[Math.min(N-1,Math.floor(s))]+2.5||s>=N-2) break;
          addStar(s,0,y,Math.abs(tt-.65)<.07);
        }
      } else if(p.t==='lake'){
        for(let s=s0+(p.deep?10:14); s<s1-12; s+=3.2){ const u=Math.sin((s-s0)*.12)*2; addStar(s,u,T.Y[Math.floor(s)]+1.3); }
      }
    });
    T.stars.sort((a,b)=>a.s-b.s); T.obs.sort((a,b)=>a.s-b.s);
    // 황금 링: 점프대 뒤 하늘과 낭떠러지 낙하 길에
    T.rings=[];
    const ringMat=new THREE.MeshStandardMaterial({color:0xffd84a,emissive:0xff9d00,emissiveIntensity:.9,roughness:.25,metalness:.6,transparent:true});
    const addRing=(s,u,y)=>{
      const g=new THREE.Group();
      const t=new THREE.Mesh(new THREE.TorusGeometry(1.7,.2,10,32),ringMat); g.add(t);
      const sp=new THREE.Mesh(new THREE.TorusGeometry(1.7,.07,6,32),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true})); sp.userData.ownMat=true; g.add(sp);
      const gl=sprite(glowTex,5.5,{color:0xffd45a,blending:THREE.AdditiveBlending,opacity:.6}); g.add(gl);
      g.position.copy(world(s,u,y)); g.rotation.y=at(s).th; mapGroup.add(g);
      T.rings.push({s,u,y,obj:g,glow:gl,done:false,t:0});
    };
    for(const r of T.ramps){ const vy=T.map.base*(r.h/r.len)*.75, base=rideY(r.s+r.len-.1,r.u)+.9, tt=vy/30; addRing(r.s+r.len+T.map.base*tt,r.u,base+vy*tt*.5+.6); }
    for(const d of T.drops){ const v=T.map.base, y0=T.Y[d.s]+T.WD[d.s]+1.0; for(const tt of [.45,.95]){ const s=d.s+v*tt, y=y0-15*tt*tt; if(y>T.Y[Math.min(N-1,Math.floor(s))]+3) addRing(s,0,y); } }
    T.totalStars=T.stars.reduce((n,s)=>n+(s.big?5:1),0);

    // 별 메시
    const starGeo=(()=>{const sh=new THREE.Shape();for(let k=0;k<10;k++){const a=k/10*TAU+Math.PI/2,r=k%2?.24:.56;const px=Math.cos(a)*r,py=Math.sin(a)*r;k?sh.lineTo(px,py):sh.moveTo(px,py);}sh.closePath();
      const g=new THREE.ExtrudeGeometry(sh,{depth:.16,bevelEnabled:true,bevelThickness:.07,bevelSize:.05,bevelSegments:1});g.center();return g;})();
    T.starMesh=new THREE.InstancedMesh(starGeo,M.gold,T.stars.length);
    T.starMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); T.starMesh.frustumCulled=false; mapGroup.add(T.starMesh);
    const rbMat=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xff6fd0,emissiveIntensity:.7,roughness:.3,metalness:.3});
    T.bigMesh=new THREE.InstancedMesh(starGeo,rbMat,Math.max(1,T.stars.filter(s=>s.big).length));
    T.bigMesh.userData.ownMat=true; T.bigMesh.frustumCulled=false; mapGroup.add(T.bigMesh);
    T.stars.forEach(s=>{ s.wp=world(s.s,s.u,s.y); });
    let bi=0; T.stars.forEach(s=>{ if(s.big) s.bi=bi++; });

    // 점프대 메시
    for(const r of T.ramps){
      const g=new THREE.BufferGeometry(); const ps=[],us=[],ix=[];
      const steps=6, hw=r.w/2;
      for(let k=0;k<=steps;k++){
        const s=r.s+r.len*k/steps, h=r.h*k/steps;
        const base=rideY(s,r.u)-rampBump(s,r.u)+.02;
        const a=world(s,r.u-hw,base+h), b=world(s,r.u+hw,base+h), c=world(s,r.u-hw,base), d=world(s,r.u+hw,base);
        ps.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,d.x,d.y,d.z); us.push(0,k/steps,1,k/steps,0,k/steps,1,k/steps);
        if(k>0){ const o=(k-1)*4, n=k*4; ix.push(o,n,o+1, o+1,n,n+1); ix.push(o+2,n+2,o, o,n+2,n); ix.push(o+1,n+1,o+3, o+3,n+1,n+3); }
      }
      // 앞면
      const o=steps*4; ix.push(o,o+2,o+1, o+1,o+2,o+3);
      g.setAttribute('position',new THREE.Float32BufferAttribute(ps,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(us,2)); g.setIndex(ix); g.computeVertexNormals();
      const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:chevTex,side:THREE.DoubleSide})); m.userData.ownMat=true; mapGroup.add(m);
    }
    // 부스터
    const boostMat=new THREE.MeshBasicMaterial({map:boostTex,transparent:true,opacity:.95,side:THREE.DoubleSide}); boostMat.userData={};
    for(const b of T.boosts){
      const g=new THREE.BufferGeometry(); const ps=[],us=[],ix=[];
      for(let k=0;k<=4;k++){ const s=b.s+b.len*k/4; const l=world(s,b.u-b.w/2,rideY(s,b.u-b.w/2)+.06), r2=world(s,b.u+b.w/2,rideY(s,b.u+b.w/2)+.06);
        ps.push(l.x,l.y,l.z,r2.x,r2.y,r2.z); us.push(0,k/4,1,k/4); if(k>0){const o=(k-1)*2; ix.push(o,o+2,o+1,o+1,o+2,o+3);} }
      g.setAttribute('position',new THREE.Float32BufferAttribute(ps,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(us,2)); g.setIndex(ix);
      const m=new THREE.Mesh(g,boostMat); m.renderOrder=3; mapGroup.add(m); b.mesh=m;
    }
    T.boostMat=boostMat;
    // 장애물
    for(const o of T.obs){
      o.h=OBS_H[o.kind]; o.r=OBS_R[o.kind]; o.obj=makeObstacle(o.kind); o.hit=false; o.vel=null; o.spin=0;
      o.baseY=rideY(o.s,o.u); o.ph=Math.random()*TAU;
      o.obj.position.copy(world(o.s,o.u,o.baseY)); o.obj.rotation.y=at(o.s).th+(o.kind==='log'?Math.PI/2:srnd()*TAU);
      mapGroup.add(o.obj);
    }
  }

  function makeObstacle(kind){
    const g=new THREE.Group();
    const L=(c)=>new THREE.MeshLambertMaterial({color:c});
    if(kind==='duck'){
      const y=L(0xffd23f), o=L(0xff8a1f);
      const b=new THREE.Mesh(new THREE.SphereGeometry(.75,14,10),y); b.scale.set(1,.75,1.25); b.position.y=.45; g.add(b);
      const h=new THREE.Mesh(new THREE.SphereGeometry(.45,14,10),y); h.position.set(0,1.15,-.55); g.add(h);
      const bk=new THREE.Mesh(new THREE.SphereGeometry(.22,10,8),o); bk.scale.set(1.2,.5,1.4); bk.position.set(0,1.08,-.98); g.add(bk);
      for(const s of [-1,1]){ const e=new THREE.Mesh(new THREE.SphereGeometry(.07,8,6),M.black); e.position.set(s*.2,1.27,-.9); g.add(e); }
      const t=new THREE.Mesh(new THREE.ConeGeometry(.25,.5,8),y); t.position.set(0,.75,.9); t.rotation.x=-1.0; g.add(t);
    } else if(kind==='barrel'){
      const b=new THREE.Mesh(new THREE.CylinderGeometry(.6,.6,1.2,14),L(0xa0683a)); b.position.y=.55; g.add(b);
      for(const y of [.15,.95]){ const r=new THREE.Mesh(new THREE.TorusGeometry(.61,.05,6,18),L(0x555555)); r.rotation.x=Math.PI/2; r.position.y=y; g.add(r); }
    } else if(kind==='boat'){
      const w=L(0xc0864e);
      const base=new THREE.Mesh(new THREE.BoxGeometry(1.5,.35,2.6),w); base.position.y=.25; g.add(base);
      for(const s of [-1,1]){ const sd=new THREE.Mesh(new THREE.BoxGeometry(.12,.5,2.6),L(0xffffff)); sd.position.set(s*.75,.55,0); g.add(sd); }
      const f=new THREE.Mesh(new THREE.ConeGeometry(.75,.9,4),w); f.rotation.x=-Math.PI/2; f.rotation.y=Math.PI/4; f.position.set(0,.35,-1.6); f.scale.set(1,1,.45); g.add(f);
    } else if(kind==='log'){
      const b=new THREE.Mesh(new THREE.CylinderGeometry(.38,.38,3.2,10),L(0x8a5a32)); b.rotation.z=Math.PI/2; b.position.y=.35; g.add(b);
      for(const s of [-1,1]){ const e=new THREE.Mesh(new THREE.CircleGeometry(.36,10),L(0xe0b07a)); e.position.set(s*1.61,.35,0); e.rotation.y=s*Math.PI/2; g.add(e); }
    } else if(kind==='rock'){
      const b=new THREE.Mesh(new THREE.DodecahedronGeometry(.95,0),new THREE.MeshLambertMaterial({color:0x8d8f96,flatShading:true})); b.scale.set(1,.9,1); b.position.y=.55; g.add(b);
    } else if(kind==='croc'){
      const gr=L(0x4f9a3a);
      const b=new THREE.Mesh(new THREE.SphereGeometry(.6,12,8),gr); b.scale.set(1,.45,2.2); b.position.y=.25; g.add(b);
      const sn=new THREE.Mesh(new THREE.BoxGeometry(.7,.3,1.0),gr); sn.position.set(0,.3,-1.4); g.add(sn);
      for(const s of [-1,1]){ const e=new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),M.white); e.position.set(s*.25,.6,-.7); g.add(e);
        const p=new THREE.Mesh(new THREE.SphereGeometry(.09,8,6),M.black); p.position.set(s*.25,.66,-.84); g.add(p); }
      for(let k=0;k<6;k++){ const t=new THREE.Mesh(new THREE.ConeGeometry(.08,.14,4),M.white); t.position.set((k%2?.3:-.3),.2,-1.15-Math.floor(k/2)*.3); t.rotation.x=Math.PI; g.add(t); }
    } else if(kind==='donut'){
      const m=new THREE.MeshLambertMaterial({map:stripeTex}); m.map.repeat.set(1,1);
      const t=new THREE.Mesh(new THREE.TorusGeometry(.75,.32,10,22),new THREE.MeshLambertMaterial({color:0xff6fb0})); t.rotation.x=Math.PI/2; t.position.y=.3; g.add(t);
      const t2=new THREE.Mesh(new THREE.TorusGeometry(.75,.12,6,22),L(0xffffff)); t2.rotation.x=Math.PI/2; t2.position.y=.6; g.add(t2);
    } else if(kind==='ball'){
      const cols=[0xff4d4d,0xffffff,0x3fa9ff,0xffffff,0xffd23f,0xffffff];
      const bg=new THREE.Group();
      cols.forEach((c,k)=>{ const m=new THREE.Mesh(new THREE.SphereGeometry(.7,12,10,k/6*TAU,TAU/6),L(c)); bg.add(m); });
      bg.position.y=.7; g.add(bg); g.userData.ball=bg;
    } else if(kind==='buoy'){
      const b=new THREE.Mesh(new THREE.CylinderGeometry(.45,.6,1.0,12),L(0xff3d4d)); b.position.y=.5; g.add(b);
      const w=new THREE.Mesh(new THREE.CylinderGeometry(.46,.5,.3,12),L(0xffffff)); w.position.y=.7; g.add(w);
      const tp=new THREE.Mesh(new THREE.SphereGeometry(.22,10,8),L(0xffd23f)); tp.position.y=1.25; g.add(tp);
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,.5,6),L(0x444444)); pole.position.y=1.05; g.add(pole);
    }
    g.traverse(o=>{ if(o.isMesh){ o.castShadow=true; if(o.material!==M.black&&o.material!==M.white) o.userData.ownMat=true; } });
    return g;
  }

  // ---------- 배경 ----------
  const farGroup=new THREE.Group(); scene.add(farGroup);
  const groundMat=new THREE.MeshLambertMaterial({color:0x8fc66f});
  const ground=new THREE.Mesh(new THREE.CircleGeometry(1400,40),groundMat); ground.rotation.x=-Math.PI/2; scene.add(ground);
  const seaMat=new THREE.MeshPhongMaterial({color:0x2b7a9a,map:rippleTex,shininess:120,specular:0xffd0a0,emissive:0x40203a,emissiveIntensity:.25});
  let ambPts=null;
  function buildDecor(th,map){
    const N=T.N;
    const P=(s,u,dy)=>{ at(s,_ta); return {x:_ta.x+_ta.rx*u, y:_ta.y+dy, z:_ta.z+_ta.rz*u, ry:_ta.th, wh:_ta.wh, type:T.TY[Math.floor(s)]}; };
    const isCanal=s=>{ const t=T.TY[Math.floor(clamp(s,0,N-1))]; return t===0||t===4||t===5; };
    const nearDropOrPipe=s=>{ for(let d=-6;d<=6;d+=3){ const t=T.TY[Math.floor(clamp(s+d,0,N-1))]; if(t===1||t===2||t===3) return true; } return false; };

    // 다리 위치
    if(map.id==='town'||map.id==='jungle'||map.id==='coast'){
      for(let s=90;s<N-30;s+=sr(70,100)){ if(isCanal(s)&&!nearDropOrPipe(s)) T.bridges.push(s); }
    }
    // 먼 언덕
    while(farGroup.children.length){ const c=farGroup.children[0]; farGroup.remove(c); c.geometry&&c.geometry.dispose(); }
    for(let k=0;k<26;k++){
      const a=k/26*TAU+sr(-.1,.1), r=sr(560,780), h=sr(55,130);
      const m=new THREE.Mesh(new THREE.ConeGeometry(sr(170,260),h,9),new THREE.MeshLambertMaterial({color:k%3===0?th.hill2:th.hill,flatShading:true}));
      m.position.set(Math.cos(a)*r,h/2-20,Math.sin(a)*r); m.userData.ownMat=true; farGroup.add(m);
    }
    groundMat.color.setHex(th.ground);
    ground.material=th.sea?seaMat:groundMat;
    ground.visible=true;

    const canalU=s=>at(s,_ta).hw;
    if(map.id==='town'){
      // 벚꽃 나무
      const trees=[];
      for(let s=6;s<N;s+=sr(6,8.5)){
        if(!isCanal(s)) continue;
        for(const side of [-1,1]){
          if(T.bridges.some(b=>Math.abs(b-s)<5)) continue;
          if(side<0&&srnd()<.35) continue;
          const p=P(s,side*(canalU(s)+(side<0?2.0:1.8)),0); p.y+=p.wh;
          trees.push({x:p.x,y:p.y,z:p.z,ry:srnd()*TAU,s:sr(1.1,1.55),v:srnd()});
        }
      }
      const pink=it=>[0xffb7d5,0xffc8e0,0xff9fc6,0xffd6e6][Math.floor(it.v*4)];
      instanced([
        {geo:new THREE.CylinderGeometry(.22,.32,3,6),mat:new THREE.MeshLambertMaterial({color:0x5a3b2a}),pos:[0,1.5,0]},
        {geo:new THREE.IcosahedronGeometry(2.0,1),mat:M.leaf,pos:[0,3.6,0],color:pink},
        {geo:new THREE.IcosahedronGeometry(1.5,1),mat:M.leaf,pos:[1.4,3.1,.5],color:pink},
        {geo:new THREE.IcosahedronGeometry(1.4,1),mat:M.leaf,pos:[-1.3,3.3,-.6],color:pink},
        {geo:new THREE.IcosahedronGeometry(1.2,1),mat:M.leaf,pos:[.3,5.0,.2],color:pink}],trees);
      // 집
      const houses=[], roofs=[], wins=[];
      for(let s=4;s<N;s+=sr(7,9.5)){
        if(!isCanal(s)) continue;
        for(const side of [-1,1]){
          const dist=canalU(s)+(side<0?11.5:8)+sr(0,1.5);
          const p=P(s,side*dist,0); p.y+=p.wh;
          const hgt=sr(4,7.5), w=sr(5.5,7);
          houses.push({x:p.x,y:p.y,z:p.z,ry:p.ry,s:[w,hgt,6],v:srnd()});
          roofs.push({x:p.x,y:p.y+hgt,z:p.z,ry:p.ry+Math.PI/4,s:[w*.82,sr(1.8,2.6),w*.82],v:srnd()});
          for(const wy of (hgt>5.5?[1.4,3.9]:[1.6])){ for(const wx of [-1.4,1.4]){ const q=P(s+wx,side*(dist-3.05),0); wins.push({x:q.x,y:p.y+wy,z:q.z,ry:p.ry+(side>0?-Math.PI/2:Math.PI/2)}); } }
        }
      }
      instanced([{geo:new THREE.BoxGeometry(1,1,1),mat:M.leaf,pos:[0,.5,0],color:it=>[0xfff4e2,0xf2e6d2,0xe9d3b5,0xffffff,0xd9b48c][Math.floor(it.v*5)]}],houses);
      instanced([{geo:new THREE.ConeGeometry(.75,1,4),mat:M.leaf,pos:[0,.5,0],color:it=>[0x3f4a63,0x5a5f6e,0x8a4b3b,0x2f3d52][Math.floor(it.v*4)]}],roofs);
      instanced([{geo:new THREE.PlaneGeometry(1.1,1.0),mat:M.warm}],wins);
      // 난간
      const rails=[], posts=[];
      for(let s=2;s<N;s+=2){
        if(!isCanal(s)) continue;
        for(const side of [-1,1]){ const p=P(s,side*(canalU(s)+.25),0); p.y+=p.wh; posts.push({x:p.x,y:p.y,z:p.z,ry:p.ry}); rails.push({x:p.x,y:p.y+.95,z:p.z,ry:p.ry}); }
      }
      instanced([{geo:new THREE.BoxGeometry(.1,1.0,.1),mat:new THREE.MeshLambertMaterial({color:0x37474f}),pos:[0,.5,0]}],posts);
      instanced([{geo:new THREE.BoxGeometry(.08,.08,2.05),mat:new THREE.MeshLambertMaterial({color:0x37474f})}],rails);
      // 가로등
      const lamps=[]; for(let s=20;s<N;s+=24){ if(!isCanal(s)) continue; const p=P(s,(canalU(s)+3.5),0); p.y+=p.wh; lamps.push({x:p.x,y:p.y,z:p.z,ry:p.ry}); }
      instanced([{geo:new THREE.CylinderGeometry(.08,.1,4.4,6),mat:M.dark,pos:[0,2.2,0]},{geo:new THREE.SphereGeometry(.32,8,6),mat:M.warm,pos:[0,4.5,0]}],lamps);
      // 기차 선로
      const ties=[]; for(let s=0;s<N;s+=1.6){ if(!isCanal(s)) continue; const p=P(s,-(canalU(s)+5.5),0); p.y+=p.wh; ties.push({x:p.x,y:p.y+.05,z:p.z,ry:p.ry}); }
      instanced([{geo:new THREE.BoxGeometry(3.2,.15,.4),mat:M.woodD},{geo:new THREE.BoxGeometry(.12,.18,1.7),mat:M.dark,pos:[-.8,.15,0]},{geo:new THREE.BoxGeometry(.12,.18,1.7),mat:M.dark,pos:[.8,.15,0]}],ties);
      buildTrain();
    }
    if(map.id==='jungle'||map.id==='coast'){
      const palms=[], jt=[], rocks=[];
      for(let s=4;s<N;s+=sr(5,8)){
        if(!isCanal(s)) continue;
        for(const side of [-1,1]){
          const d=canalU(s)+sr(1.5,9);
          const p=P(s,side*d,0); p.y+=p.wh;
          const r=srnd();
          if(map.id==='coast'&&side>0&&r<.5) continue;
          if(r<.45) palms.push({x:p.x,y:p.y-.1,z:p.z,ry:srnd()*TAU,s:sr(.9,1.3)});
          else if(r<.8&&map.id==='jungle') jt.push({x:p.x,y:p.y-.1,z:p.z,ry:srnd()*TAU,s:sr(1,1.7),v:srnd()});
          else rocks.push({x:p.x,y:p.y-.2,z:p.z,ry:srnd()*TAU,s:sr(.8,2.2)});
        }
      }
      const palmParts=[];
      for(let k=0;k<6;k++) palmParts.push({geo:new THREE.CylinderGeometry(.2-k*.015,.25-k*.015,1.25,6),mat:new THREE.MeshLambertMaterial({color:0xa9844f,flatShading:true}),pos:[k*k*.035,.6+k*1.15,0],rot:[0,0,-k*.06]});
      for(let k=0;k<7;k++){ const a=k/7*TAU; palmParts.push({geo:new THREE.ConeGeometry(.6,3.6,4),mat:new THREE.MeshLambertMaterial({color:map.id==='coast'?0x4f8f3a:0x3aa34a,flatShading:true,side:THREE.DoubleSide}),
        pos:[1.25+Math.cos(a)*1.65,7.25-.6,Math.sin(a)*1.65],rot:[0,-a,-(Math.PI/2+.38)],scale:[1,1,.22]}); }
      instanced(palmParts,palms);
      instanced([{geo:new THREE.CylinderGeometry(.3,.45,4,6),mat:new THREE.MeshLambertMaterial({color:0x5b3e28}),pos:[0,2,0]},
        {geo:new THREE.IcosahedronGeometry(2.4,1),mat:M.leaf,pos:[0,5,0],color:it=>[0x2f8a3a,0x3fa04a,0x267a35][Math.floor(it.v*3)]},
        {geo:new THREE.IcosahedronGeometry(1.8,1),mat:M.leaf,pos:[1.6,4.2,.4],color:it=>[0x3fa04a,0x2f8a3a,0x4fb45a][Math.floor(it.v*3)]}],jt);
      instanced([{geo:new THREE.DodecahedronGeometry(1,0),mat:new THREE.MeshLambertMaterial({color:map.id==='coast'?0xb98a62:0x8a8070,flatShading:true}),pos:[0,.4,0],scale:[1.3,.8,1.1]}],rocks);
      if(map.id==='jungle'){
        // 덩굴과 옆 폭포
        const vines=[]; for(let s=3;s<N;s+=sr(2.5,5)){ if(!isCanal(s)) continue; for(const side of [-1,1]){ if(srnd()<.5) continue; const p=P(s,side*(canalU(s)-.05),0); const len=sr(1.5,4.5); vines.push({x:p.x,y:p.y+p.wh-len/2,z:p.z,ry:0,s:[1,len,1]}); } }
        instanced([{geo:new THREE.CylinderGeometry(.06,.06,1,4),mat:new THREE.MeshLambertMaterial({color:0x2f7a2f})},{geo:new THREE.SphereGeometry(.25,6,5),mat:new THREE.MeshLambertMaterial({color:0x3f9a3f}),pos:[0,-.5,0],scale:[1,.4,1]}],vines);
        for(let s=60;s<N-20;s+=sr(45,70)){
          if(!isCanal(s)) continue; const side=srnd()<.5?-1:1; at(s,_ta);
          const m=new THREE.Mesh(new THREE.PlaneGeometry(3,_ta.wh+.5),new THREE.MeshBasicMaterial({map:flowTex,transparent:true,opacity:.85,depthWrite:false,side:THREE.DoubleSide}));
          m.userData.ownMat=true; m.userData.fall=true;
          m.position.copy(world(s,side*(_ta.hw-.1),_ta.y+_ta.wh/2+.2)); m.rotation.y=_ta.th+Math.PI/2; mapGroup.add(m);
        }
      }
      if(map.id==='coast'){
        // 등대 (마지막 절벽 옆)
        const d=T.drops[T.drops.length-1];
        if(d){ const p=P(d.s-6,-(at(d.s-6).hw+7),0); p.y+=p.wh;
          const lh=new THREE.Group();
          for(let k=0;k<5;k++){ const m=new THREE.Mesh(new THREE.CylinderGeometry(1.4-k*.12,1.5-k*.12,2.4,14),new THREE.MeshLambertMaterial({color:k%2?0xff4d4d:0xffffff})); m.position.y=1.2+k*2.4; m.userData.ownMat=true; lh.add(m); }
          const top=new THREE.Mesh(new THREE.SphereGeometry(.9,12,10),new THREE.MeshBasicMaterial({color:0xfff2b0})); top.position.y=13; top.userData.ownMat=true; lh.add(top);
          const gl=sprite(glowTex,10,{color:0xfff0a0,blending:THREE.AdditiveBlending,opacity:.8}); gl.position.y=13; lh.add(gl);
          lh.position.set(p.x,p.y,p.z); mapGroup.add(lh); }
      }
    }
    if(map.id==='park'){
      // 기둥
      const pil=[]; const gy=T.minY-14;
      for(let s=4;s<N;s+=11){ const p=P(s,0,0); const top=p.y-(T.OD[Math.floor(s)]||1.8)+.3; const h=top-gy; if(h<2) continue; pil.push({x:p.x,y:gy,z:p.z,ry:0,s:[1,h,1]}); }
      instanced([{geo:new THREE.CylinderGeometry(.55,.7,1,8),mat:new THREE.MeshLambertMaterial({color:0xf2f6ff}),pos:[0,.5,0]}],pil);
      // 바닥 수영장과 야자수
      const pools=[], palms=[];
      for(let k=0;k<60;k++){ const s=sr(0,N), p=P(s,sr(-60,60),0); pools.push({x:p.x+sr(-40,40),y:gy+.05,z:p.z+sr(-40,40),ry:0,s:[sr(6,16),1,sr(6,16)]}); }
      for(let k=0;k<90;k++){ const s=sr(0,N), p=P(s,(srnd()<.5?-1:1)*sr(14,70),0); palms.push({x:p.x,y:gy,z:p.z,ry:srnd()*TAU,s:sr(1.2,2)}); }
      instanced([{geo:new THREE.CircleGeometry(1,20),mat:new THREE.MeshLambertMaterial({color:0x4fd0ff}),rot:[-Math.PI/2,0,0]}],pools);
      instanced([{geo:new THREE.CylinderGeometry(.25,.35,6,6),mat:new THREE.MeshLambertMaterial({color:0xa9844f}),pos:[0,3,0]},{geo:new THREE.IcosahedronGeometry(2,0),mat:new THREE.MeshLambertMaterial({color:0x3aa34a,flatShading:true}),pos:[0,6.3,0],scale:[1.3,.45,1.3]}],palms);
      ground.position.y=gy;
      // 먼 곳의 알록달록 슬라이드
      for(let k=0;k<7;k++){
        const a=k/7*TAU, r=sr(160,260), p=P(N*k/7,0,0);
        const m=new THREE.Mesh(new THREE.TorusKnotGeometry(sr(14,22),2.2,90,8,2,3),new THREE.MeshLambertMaterial({color:spick(th.pipes)}));
        m.position.set(p.x+Math.cos(a)*r,gy+sr(30,60),p.z+Math.sin(a)*r); m.rotation.set(Math.PI/2,0,srnd()*TAU); m.userData.ownMat=true; mapGroup.add(m);
      }
    }
    // 깃발 줄: 수로 위를 가로질러 휙휙 지나간다
    if(map.id!=='park'){
      const flags=[];
      const fc=[0xff5f7e,0xffd23f,0x4fc3ff,0x7fe07a,0xb38cff,0xffffff];
      for(let s=40;s<N-20;s+=sr(26,34)){
        if(!isCanal(s)||nearDropOrPipe(s)||T.bridges.some(b=>Math.abs(b-s)<8)) continue;
        at(s,_ta); const hw=_ta.hw+.3, top=_ta.y+_ta.wh+2.6;
        const nF=14;
        for(let k=0;k<nF;k++){ const t=(k+.5)/nF, u=-hw+t*hw*2, sag=Math.sin(t*Math.PI)*1.3;
          const q=world(s,u,top-sag); flags.push({x:q.x,y:q.y,z:q.z,ry:_ta.th,c:fc[k%fc.length]}); }
      }
      const tri=new THREE.BufferGeometry(); tri.setAttribute('position',new THREE.Float32BufferAttribute([-.32,0,0, .32,0,0, 0,-.7,0],3)); tri.computeVertexNormals();
      instanced([{geo:tri,mat:new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide}),color:it=>it.c}],flags);
    }
    // 풍선 아치
    {
      const arches=[]; const bc=[0xff5f98,0xffd23f,0x4fc3ff,0x7fe07a,0xb38cff];
      for(let s=150;s<T.goalS-40;s+=sr(110,150)){
        const t=T.TY[Math.floor(s)]; if(t===3||t===4||T.bridges.some(b=>Math.abs(b-s)<10)) continue;
        at(s,_ta); const R=_ta.hw+.6;
        for(let k=0;k<=18;k++){ const an=k/18*Math.PI; const q=world(s,-Math.cos(an)*R,_ta.y+_ta.wd+Math.sin(an)*R*1.05+.2); arches.push({x:q.x,y:q.y,z:q.z,c:bc[k%5],s:sr(.9,1.1)}); }
      }
      instanced([{geo:new THREE.SphereGeometry(.55,12,10),mat:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.25,metalness:.1}),color:it=>it.c}],arches);
    }
    // 다리
    for(const s of T.bridges){
      at(s,_ta); const g=new THREE.Group(); const span=_ta.hw*2+3.5;
      const mat=map.id==='jungle'?M.wood:new THREE.MeshLambertMaterial({color:0xcfc3ad}); if(mat!==M.wood) mat.userData={};
      const deck=new THREE.Mesh(new THREE.BoxGeometry(span,.45,3.6),mat); deck.position.y=.0; g.add(deck); if(mat!==M.wood) deck.userData.ownMat=true;
      for(const z of [-1.6,1.6]){ const r=new THREE.Mesh(new THREE.BoxGeometry(span,.14,.14),M.woodD); r.position.set(0,1.0,z); g.add(r);
        for(let k=-3;k<=3;k++){ const p=new THREE.Mesh(new THREE.BoxGeometry(.16,1,.16),M.woodD); p.position.set(k*span/7,.5,z); g.add(p); } }
      g.position.copy(world(s,0,_ta.y+_ta.wh+.1)); g.rotation.y=_ta.th; mapGroup.add(g);
    }
    // 도착 아치
    {
      at(T.goalS+4,_ta);
      const g=new THREE.Group(); const cols=[0xff5f98,0xffd23f,0x4fc3ff,0x7fe07a,0xb38cff];
      const R=_ta.hw+1;
      for(let k=0;k<=26;k++){ const an=k/26*Math.PI; const b=new THREE.Mesh(new THREE.SphereGeometry(.6,10,8),new THREE.MeshLambertMaterial({color:cols[k%5]})); b.userData.ownMat=true;
        b.position.set(-Math.cos(an)*R,Math.sin(an)*R*.9,0); g.add(b); }
      const ban=new THREE.Mesh(new THREE.PlaneGeometry(6,1.3),new THREE.MeshBasicMaterial({map:(()=>{const c=cv(512,110),x=c.getContext('2d');x.fillStyle='#ff5f98';x.fillRect(0,0,512,110);x.fillStyle='#fff';x.font='900 72px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('도착! GOAL',256,58);return new THREE.CanvasTexture(c);})(),side:THREE.DoubleSide}));
      ban.userData.ownMat=true; ban.position.set(0,R*.9-.4,0); g.add(ban);
      g.position.copy(world(T.goalS+4,0,_ta.y+.3)); g.rotation.y=_ta.th; mapGroup.add(g);
    }
    // 물속 장식 (물고기, 수초)
    T.fish=[];
    for(const L of T.lakes){
      const kelp=[];
      for(let s=L.s+4;s<L.e-4;s+=sr(2,4)){ for(const side of [-1,1]){ if(srnd()<.4) continue; const u=side*sr(1.5,3.6); const p=P(s,u,0); p.y=rideY(s,u)-.05; kelp.push({x:p.x,y:p.y,z:p.z,ry:srnd()*TAU,s:sr(.7,1.4),c:spick([0x2fae7a,0x3fc28a,0xff7f9e,0xffa94d])}); } }
      instanced([{geo:new THREE.ConeGeometry(.25,2.6,5),mat:M.leaf,pos:[0,1.3,0],color:it=>it.c},{geo:new THREE.ConeGeometry(.2,1.8,5),mat:M.leaf,pos:[.35,.9,-.1],rot:[0,0,-.3],color:it=>it.c}],kelp);
      const fcol=[0xff8a3d,0xffd23f,0x4fc3ff,0xff5f98,0x8f7bff,0x3fe0a0];
      for(let k=0;k<10;k++){
        const g=new THREE.Group(); const mat=new THREE.MeshLambertMaterial({color:fcol[k%6]});
        const b=new THREE.Mesh(new THREE.SphereGeometry(.3,8,6),mat); b.scale.set(.6,1,1.4); g.add(b);
        const t=new THREE.Mesh(new THREE.ConeGeometry(.22,.4,4),mat); t.rotation.x=Math.PI/2; t.position.z=.55; t.scale.set(.3,1,1); g.add(t);
        b.userData.ownMat=true; mapGroup.add(g);
        T.fish.push({g,s:sr(L.s+5,L.e-5),u:sr(-3,3),dy:sr(.8,3),sp:sr(-2,2),ph:sr(0,TAU)});
      }
    }
    // 떠다니는 꽃잎/빛
    if(ambPts){ scene.remove(ambPts); ambPts.geometry.dispose(); }
    {
      const n=260, pos=new Float32Array(n*3); for(let k=0;k<n;k++){ pos[k*3]=rnd(-40,40); pos[k*3+1]=rnd(-10,30); pos[k*3+2]=rnd(-60,20); }
      const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3));
      ambPts=new THREE.Points(g,new THREE.PointsMaterial({map:th.ambTex==='petal'?petalTex:dotTex,color:th.amb,size:th.ambTex==='petal'?.42:.3,transparent:true,depthWrite:false,opacity:.9}));
      ambPts.frustumCulled=false; scene.add(ambPts);
    }
  }

  // ---------- 기차 ----------
  let train=null;
  function buildTrain(){
    train={s:30,cars:[]};
    for(let k=0;k<3;k++){
      const g=new THREE.Group();
      const body=new THREE.Mesh(new THREE.BoxGeometry(2.7,1.4,11),new THREE.MeshLambertMaterial({color:0x4fbf9f})); body.position.y=1.0; g.add(body);
      const top=new THREE.Mesh(new THREE.BoxGeometry(2.7,1.5,11),new THREE.MeshLambertMaterial({color:0xfff6e0})); top.position.y=2.45; g.add(top);
      const win=new THREE.Mesh(new THREE.BoxGeometry(2.75,.8,9.6),new THREE.MeshLambertMaterial({color:0x2f4a5a})); win.position.y=2.45; g.add(win);
      const roof=new THREE.Mesh(new THREE.BoxGeometry(2.5,.3,10.6),new THREE.MeshLambertMaterial({color:0x8a9aa6})); roof.position.y=3.35; g.add(roof);
      if(k===0){ const l=new THREE.Mesh(new THREE.CircleGeometry(.3,10),M.warm); l.position.set(0,1.3,-5.52); l.rotation.y=Math.PI; g.add(l); const gl=sprite(glowTex,3,{color:0xffe9a0,blending:THREE.AdditiveBlending}); gl.position.set(0,1.3,-5.8); g.add(gl); }
      g.traverse(o=>{ if(o.isMesh&&o.material!==M.warm) o.userData.ownMat=true; });
      mapGroup.add(g); train.cars.push(g);
    }
  }

  function applyTheme(th){
    skyU.uTop.value.setHex(th.sky[0]); skyU.uMid.value.setHex(th.sky[1]); skyU.uBot.value.setHex(th.sky[2]);
    scene.fog.color.setHex(th.fog); scene.fog.near=50; scene.fog.far=th.fogFar;
    hemi.color.setHex(th.hemi[0]); hemi.groundColor.setHex(th.hemi[1]); hemi.intensity=th.hemi[2];
    sun.color.setHex(th.sunC); sun.intensity=th.sunI;
    sunDisc.visible=!!th.sea;
    AIR_FOG.setHex(th.fog);
    $('meta[name=theme-color]').setAttribute('content','#'+new THREE.Color(th.sky[0]).getHexString());
  }
  const AIR_FOG=new THREE.Color(), WATER_FOG=new THREE.Color(0x1a8fa8);
  const MINI=new MiniaturePost(renderer);

  // ============================================================
  //  우파루파 + 튜브
  // ============================================================
  const PAL={body:0xff8fb4,soft:0xffb6cc,deep:0xf9628f,f1:0xff7fa8,f2:0xff9dbb};
  const player=(()=>{
    const mk=c=>new THREE.MeshStandardMaterial({color:c,roughness:.6,flatShading:true});
    const mats={body:mk(PAL.body),soft:mk(PAL.soft),deep:mk(PAL.deep),f1:mk(PAL.f1),f2:mk(PAL.f2)};
    const root=new THREE.Group(), tilt=new THREE.Group(), spin=new THREE.Group(); root.add(tilt); tilt.add(spin);
    const P={root,tilt,spin,faces:{},gills:[],arms:[],mats};
    // 튜브
    const tube=new THREE.Mesh(new THREE.TorusGeometry(.95,.36,12,26),new THREE.MeshStandardMaterial({map:stripeTex,roughness:.35}));
    tube.rotation.x=Math.PI/2; tube.position.y=.22; spin.add(tube); P.tube=tube;
    const axo=new THREE.Group(); axo.position.set(0,-.1,.05); spin.add(axo); P.axo=axo;
    const body=new THREE.Mesh(new THREE.SphereGeometry(.52,14,10),mats.body); body.scale.set(1.0,.95,1.25); body.position.set(0,.58,.05); axo.add(body);
    const belly=new THREE.Mesh(new THREE.SphereGeometry(.44,12,10),mats.soft); belly.scale.set(.9,.7,1.0); belly.position.set(0,.45,-.05); axo.add(belly);
    const headG=new THREE.Group(); headG.position.set(0,1.0,-.2); axo.add(headG); P.head=headG;
    const head=new THREE.Mesh(new THREE.SphereGeometry(.55,14,12),mats.body); head.position.set(0,.28,-.14); headG.add(head);
    const fr=new THREE.Group(); fr.position.set(0,-.78,.26); headG.add(fr);
    const face=(n)=>{const g=new THREE.Group();g.visible=false;fr.add(g);P.faces[n]=g;return g;};
    const eyeGeo=new THREE.SphereGeometry(.09,10,10);
    const mouthM=new THREE.MeshStandardMaterial({color:0x8e2a48,roughness:.6});
    const smileM=new THREE.MeshStandardMaterial({color:0xc4456a,roughness:.6});
    const tongueM=new THREE.MeshStandardMaterial({color:0xff8fa8,roughness:.6});
    const cheek=(g,s,sz)=>{const c=new THREE.Mesh(new THREE.SphereGeometry(sz||.1,8,8),mats.deep);c.scale.set(1,.7,.5);c.position.set(s*.41,.95,-.86);g.add(c);};
    const shine=(g,x,y,z,r)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r||.03,6,6),M.white);m.position.set(x,y,z);g.add(m);};
    { const g=face('normal'); for(const s of [-1,1]){ const e=new THREE.Mesh(eyeGeo,M.black); e.position.set(s*.29,1.11,-.9); g.add(e); shine(g,s*.29-.03,1.15,-.97); cheek(g,s); }
      const m=new THREE.Mesh(new THREE.TorusGeometry(.095,.022,5,12,Math.PI),smileM); m.position.set(0,1.0,-1.015); m.rotation.z=Math.PI; g.add(m); }
    { const g=face('happy'); for(const s of [-1,1]){ const e=new THREE.Mesh(new THREE.TorusGeometry(.075,.027,5,10,Math.PI),M.black); e.position.set(s*.29,1.1,-.93); g.add(e); cheek(g,s,.115); }
      const m=new THREE.Mesh(new THREE.SphereGeometry(.15,10,8),mouthM); m.scale.set(1.1,.85,.4); m.position.set(0,.93,-1.0); g.add(m);
      const t=new THREE.Mesh(new THREE.SphereGeometry(.08,8,6),tongueM); t.scale.set(1.2,.6,.4); t.position.set(0,.885,-1.03); g.add(t); }
    { const g=face('water'); for(const s of [-1,1]){ const e=new THREE.Mesh(eyeGeo,M.black); e.position.set(s*.29,1.12,-.9); e.scale.set(1,.85,.7); g.add(e); shine(g,s*.29-.03,1.16,-.97);
        const c=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),mats.deep); c.scale.set(1,.9,.6); c.position.set(s*.42,.93,-.8); g.add(c); }
      const m=new THREE.Mesh(new THREE.TorusGeometry(.06,.026,6,12),mouthM); m.position.set(0,.97,-1.01); g.add(m); }
    { const g=face('wow'); for(const s of [-1,1]){ const w=new THREE.Mesh(new THREE.SphereGeometry(.135,10,10),M.white); w.position.set(s*.27,1.12,-.895); w.scale.set(1,1.05,.8); g.add(w);
        const p=new THREE.Mesh(new THREE.SphereGeometry(.06,8,8),M.black); p.position.set(s*.27,1.11,-1.0); g.add(p); }
      const m=new THREE.Mesh(new THREE.TorusGeometry(.07,.03,6,14),mouthM); m.position.set(0,.93,-1.0); m.scale.set(1,1.15,1); g.add(m); }
    { const g=face('scream'); for(const s of [-1,1]){ const w=new THREE.Mesh(new THREE.SphereGeometry(.16,10,10),M.white); w.position.set(s*.27,1.16,-.88); w.scale.set(1,1.15,.8); g.add(w);
        const p=new THREE.Mesh(new THREE.SphereGeometry(.04,8,8),M.black); p.position.set(s*.27,1.16,-1.0); g.add(p);
        const br=new THREE.Mesh(new THREE.BoxGeometry(.16,.035,.04),M.black); br.position.set(s*.27,1.36,-.95); br.rotation.z=-s*.35; g.add(br); }
      const m=new THREE.Mesh(new THREE.SphereGeometry(.17,12,10),mouthM); m.scale.set(1,1.35,.45); m.position.set(0,.84,-.98); g.add(m);
      const t=new THREE.Mesh(new THREE.SphereGeometry(.08,8,6),tongueM); t.scale.set(1.3,.6,.4); t.position.set(0,.74,-1.04); g.add(t); }
    { const g=face('ouch'); const dk=new THREE.MeshStandardMaterial({color:0x2a1520});
      for(const s of [-1,1]){ const a=new THREE.Mesh(new THREE.BoxGeometry(.19,.045,.05),dk); a.position.set(s*.27,1.13,-.95); a.rotation.z=s*.7; g.add(a);
        const b=new THREE.Mesh(new THREE.BoxGeometry(.19,.045,.05),dk); b.position.set(s*.27,1.07,-.95); b.rotation.z=-s*.7; g.add(b); cheek(g,s,.09); }
      const m=new THREE.Mesh(new THREE.TorusGeometry(.07,.025,6,12,Math.PI),dk); m.position.set(0,.9,-1.0); g.add(m);
      const sw=new THREE.Mesh(new THREE.SphereGeometry(.07,8,8),new THREE.MeshStandardMaterial({color:0x8fdcff,emissive:0x4fc8ff,emissiveIntensity:.6})); sw.scale.set(.7,1.3,.7); sw.position.set(.52,1.3,-.72); g.add(sw); }
    { const g=face('dizzy'); const dk=new THREE.MeshStandardMaterial({color:0x2a1520});
      for(const s of [-1,1]) for(const r of [1,-1]){ const a=new THREE.Mesh(new THREE.BoxGeometry(.17,.04,.05),dk); a.position.set(s*.28,1.11,-.95); a.rotation.z=r*.78; g.add(a); }
      const w=new THREE.Mesh(new THREE.TorusGeometry(.07,.022,5,12,Math.PI),dk); w.position.set(0,.95,-1.0); w.rotation.z=Math.PI; g.add(w); }
    { const g=face('excited');
      const sh=new THREE.Shape(); for(let k=0;k<10;k++){const a=k/10*TAU+Math.PI/2,r=k%2?.045:.11; k?sh.lineTo(Math.cos(a)*r,Math.sin(a)*r):sh.moveTo(Math.cos(a)*r,Math.sin(a)*r);} sh.closePath();
      const sg=new THREE.ExtrudeGeometry(sh,{depth:.04,bevelEnabled:false});
      for(const s of [-1,1]){ const e=new THREE.Mesh(sg,M.gold); e.position.set(s*.28,1.12,-.98); g.add(e); cheek(g,s,.12); }
      const m=new THREE.Mesh(new THREE.SphereGeometry(.16,10,8),mouthM); m.scale.set(1.25,.8,.4); m.position.set(0,.92,-1.0); g.add(m);
      const t=new THREE.Mesh(new THREE.SphereGeometry(.08,8,6),tongueM); t.scale.set(1.3,.6,.4); t.position.set(0,.875,-1.03); g.add(t); }
    // 아가미
    for(const s of [-1,1]) for(let k=0;k<3;k++){
      const gill=new THREE.Group(); const len=.92-k*.15;
      const st=new THREE.Mesh(new THREE.CylinderGeometry(.03,.05,len,5),mats.deep); st.position.y=len/2; gill.add(st);
      for(let f=0;f<3;f++){ const fr2=new THREE.Mesh(new THREE.SphereGeometry(.078-f*.012,7,6),f%2?mats.f2:mats.f1); fr2.scale.set(.6,.6,1.5); fr2.position.set(0,len*(.35+f*.28),.02); gill.add(fr2); }
      gill.position.set(s*.46,.4-k*.05,-.1+k*.07); gill.rotation.z=-s*(1.24+k*.16); gill.rotation.x=-.12-k*.1;
      headG.add(gill); P.gills.push({o:gill,bz:gill.rotation.z,bx:gill.rotation.x,s,k});
    }
    // 팔 (앞다리)
    for(const s of [-1,1]){
      const arm=new THREE.Group(); arm.position.set(s*.48,.62,-.42);
      const a=new THREE.Mesh(new THREE.SphereGeometry(.16,8,6),mats.soft); a.scale.set(.75,.75,1.6); a.position.set(0,0,-.2); arm.add(a);
      for(let f=0;f<3;f++){ const toe=new THREE.Mesh(new THREE.SphereGeometry(.05,6,5),mats.soft); toe.position.set((f-1)*.06,0,-.44); arm.add(toe); }
      axo.add(arm); P.arms.push({o:arm,s});
    }
    const tail=new THREE.Group();
    const t1=new THREE.Mesh(new THREE.SphereGeometry(.3,10,8),mats.body); t1.scale.set(.5,.8,1.55); t1.position.set(0,0,.34); tail.add(t1);
    const fin=new THREE.Mesh(new THREE.SphereGeometry(.24,10,8),mats.deep); fin.scale.set(.16,.95,2.1); fin.position.set(0,.06,.74); tail.add(fin);
    tail.position.set(0,.62,.78); tail.rotation.x=-.3; axo.add(tail); P.tail=tail;
    const shadow=new THREE.Mesh(new THREE.CircleGeometry(1.25,20),new THREE.MeshBasicMaterial({color:0x10304a,transparent:true,opacity:.22,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2; scene.add(shadow); P.shadow=shadow;
    root.scale.setScalar(.95);
    root.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
    scene.add(root);
    P.face='';
    P.setFace=n=>{ if(P.face===n) return; P.face=n; for(const k in P.faces) P.faces[k].visible=(k===n); };
    return P;
  })();

  // ============================================================
  //  파티클 / 말풍선
  // ============================================================
  const PM=900;
  const pPos=new Float32Array(PM*3),pCol=new Float32Array(PM*3),pVel=new Float32Array(PM*3),pLife=new Float32Array(PM),pGrav=new Float32Array(PM);
  for(let k=0;k<PM;k++) pPos[k*3+1]=-9999;
  const pGeo=new THREE.BufferGeometry(); pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3)); pGeo.setAttribute('color',new THREE.BufferAttribute(pCol,3));
  const parts=new THREE.Points(pGeo,new THREE.PointsMaterial({map:dotTex,size:.5,vertexColors:true,transparent:true,depthWrite:false}));
  parts.frustumCulled=false; scene.add(parts);
  let pCur=0; const _pc=new THREE.Color();
  function spawnP(x,y,z,vx,vy,vz,life,c,gr){ const k=pCur++%PM; pPos[k*3]=x;pPos[k*3+1]=y;pPos[k*3+2]=z;pVel[k*3]=vx;pVel[k*3+1]=vy;pVel[k*3+2]=vz;pLife[k]=life;pGrav[k]=gr===undefined?14:gr;_pc.setHex(c);pCol[k*3]=_pc.r;pCol[k*3+1]=_pc.g;pCol[k*3+2]=_pc.b; }
  function burst(p,c,n,sp,up,gr){ for(let k=0;k<n;k++) spawnP(p.x+rnd(-.4,.4),p.y+rnd(0,.4),p.z+rnd(-.4,.4),rnd(-sp,sp),rnd(up*.35,up),rnd(-sp,sp),rnd(.4,.9),Array.isArray(c)?c[k%c.length]:c,gr); }
  const sayBox=$('#say');
  let lastSay={};
  function say(text,cls,color){
    const now=performance.now(); if(lastSay[text]&&now-lastSay[text]<700) return; lastSay[text]=now;
    const el=document.createElement('div'); el.className='say'+(cls?' '+cls:''); el.textContent=text; if(color) el.style.textShadow=`0 4px 0 ${color},0 8px 18px rgba(0,30,80,.45)`;
    sayBox.appendChild(el); setTimeout(()=>el.remove(),1100);
    while(sayBox.children.length>3) sayBox.firstChild.remove();
  }
  function flash(o){ const f=$('#flash'); f.style.transition='none'; f.style.opacity=o||.6; requestAnimationFrame(()=>{ f.style.transition='opacity .45s'; f.style.opacity=0; }); }

  // ============================================================
  //  소리
  // ============================================================
  const SFX=(()=>{
    let ctx=null,master=null,lp=null,music=null,noiseBuf=null,wind=null,windF=null,scream=null,musicOn=false,nextT=0,step=0,muted=false;
    function init(){
      if(ctx) return; const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
      ctx=new AC(); master=ctx.createGain(); master.gain.value=.6;
      lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=16000; master.connect(lp); lp.connect(ctx.destination);
      music=ctx.createGain(); music.gain.value=.42; music.connect(master);
      const len=ctx.sampleRate*2; noiseBuf=ctx.createBuffer(1,len,ctx.sampleRate); const d=noiseBuf.getChannelData(0); for(let k=0;k<len;k++) d[k]=Math.random()*2-1;
      const src=ctx.createBufferSource(); src.buffer=noiseBuf; src.loop=true; windF=ctx.createBiquadFilter(); windF.type='bandpass'; windF.frequency.value=500; windF.Q.value=.6;
      wind=ctx.createGain(); wind.gain.value=0; src.connect(windF); windF.connect(wind); wind.connect(master); src.start();
      setInterval(sched,90);
    }
    function tone(f,dur,type,vol,slide,delay,dest,at){ if(!ctx) return; const t0=(at||ctx.currentTime)+(delay||0);
      const o=ctx.createOscillator(); o.type=type||'sine'; o.frequency.setValueAtTime(f,t0); if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,slide),t0+dur);
      const g=ctx.createGain(); g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(vol||.2,t0+Math.min(.015,dur*.3)); g.gain.exponentialRampToValueAtTime(.0008,t0+dur);
      o.connect(g); g.connect(dest||master); o.start(t0); o.stop(t0+dur+.05); }
    function noise(dur,vol,f,type,delay){ if(!ctx) return; const t0=ctx.currentTime+(delay||0); const s=ctx.createBufferSource(); s.buffer=noiseBuf;
      const fl=ctx.createBiquadFilter(); fl.type=type||'lowpass'; fl.frequency.setValueAtTime(f||800,t0); fl.frequency.exponentialRampToValueAtTime(Math.max(100,(f||800)*.4),t0+dur);
      const g=ctx.createGain(); g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(vol||.2,t0+.01); g.gain.exponentialRampToValueAtTime(.0008,t0+dur);
      s.connect(fl); fl.connect(g); g.connect(master); s.start(t0); s.stop(t0+dur+.05); }
    const mf=m=>440*Math.pow(2,(m-69)/12);
    const CH=[[60,64,67],[65,69,72],[57,60,64],[55,59,62]];
    const MEL=[72,null,74,76,null,79,76,null, 77,null,76,74,null,72,74,null, 72,null,69,72,null,76,74,72, 71,null,74,null,79,null,null,null];
    const SPB=60/138/2;
    function sched(){
      if(!ctx||!musicOn) return;
      while(nextT<ctx.currentTime+.3){
        const bar=Math.floor(step/8)%4, s8=step%8, ch=CH[bar];
        if(s8%4===0) tone(mf(ch[0]-12),SPB*2.5,'triangle',.18,null,0,music,nextT);
        if(s8%2===1) tone(mf(ch[(s8>>1)%3]),SPB*.9,'square',.025,null,0,music,nextT);
        const m=MEL[step%32]; if(m) tone(mf(m),SPB*1.6,'triangle',.07,null,0,music,nextT);
        if(s8%2===0){ const s=ctx.createBufferSource(); s.buffer=noiseBuf; const f=ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=7000; const g=ctx.createGain();
          g.gain.setValueAtTime(0,nextT); g.gain.linearRampToValueAtTime(s8%4===0?.05:.025,nextT+.004); g.gain.exponentialRampToValueAtTime(.0005,nextT+.05); s.connect(f); f.connect(g); g.connect(music); s.start(nextT); s.stop(nextT+.07); }
        if(s8===4){ tone(180,.12,'sine',.12,60,0,music,nextT); }
        nextT+=SPB; step++;
      }
    }
    return {init,get ctx(){return ctx;},
      resume(){ if(ctx&&ctx.state==='suspended') ctx.resume(); },
      music(on){ if(!ctx) return; if(on&&!musicOn){ musicOn=true; nextT=ctx.currentTime+.1; } if(!on) musicOn=false; },
      mute(v){ muted=v; if(master) master.gain.setTargetAtTime(v?0:.6,ctx.currentTime,.05); },
      under(v){ if(lp) lp.frequency.setTargetAtTime(v?700:16000,ctx.currentTime,.08); },
      wind(l){ if(!ctx) return; wind.gain.setTargetAtTime(l*.2,ctx.currentTime,.2); windF.frequency.setTargetAtTime(350+l*700,ctx.currentTime,.2); },
      jump(){ tone(330,.18,'sine',.2,700); },
      trick(){ tone(600,.1,'square',.1,1200); tone(1200,.15,'sine',.1,null,.08); },
      star(p){ const b=880*Math.pow(2,(p||0)/12); tone(b,.1,'triangle',.16); tone(b*1.5,.14,'sine',.12,null,.05); },
      big(){ [784,988,1175,1568].forEach((f,k)=>tone(f,.25,'triangle',.14,null,k*.06)); },
      hit(){ noise(.25,.35,500,'lowpass'); tone(160,.25,'square',.12,70); },
      squeak(){ tone(1400,.08,'square',.1,2200); tone(1800,.12,'square',.08,900,.08); },
      boing(){ tone(200,.4,'sine',.22,800); },
      ring(){ [880,1175,1568,2093].forEach((f,k)=>tone(f,.22,'triangle',.13,null,k*.05)); tone(400,.4,'sine',.1,1600); },
      boost(){ tone(300,.5,'sawtooth',.12,1100); noise(.5,.2,900,'bandpass'); },
      splash(big){ noise(big?.9:.5,big?.5:.3,big?1400:1800,'lowpass'); tone(big?200:300,.35,'sine',.15,80); },
      pop(){ tone(500,.15,'sine',.2,1500); noise(.2,.15,2200,'bandpass'); },
      land(){ noise(.18,.2,600,'lowpass'); },
      wall(){ noise(.1,.12,900,'lowpass'); },
      uh(){ tone(520,.18,'triangle',.12,470); tone(470,.3,'triangle',.12,420,.22); },
      go(){ [523,659,784].forEach((f,k)=>tone(f,.15,'square',.08,null,k*.08)); tone(1047,.4,'square',.1,null,.26); },
      count(){ tone(660,.15,'square',.08); },
      fanfare(){ [523,659,784,1047,784,1047].forEach((f,k)=>tone(f,.3,'triangle',.18,null,k*.13)); },
      scream(on){
        if(!ctx) return;
        if(on&&!scream){
          const t=ctx.currentTime;
          const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.setValueAtTime(820,t); o.frequency.linearRampToValueAtTime(980,t+.25); o.frequency.linearRampToValueAtTime(700,t+2.5);
          const lfo=ctx.createOscillator(); lfo.frequency.value=9; const lg=ctx.createGain(); lg.gain.value=45; lfo.connect(lg); lg.connect(o.frequency);
          const f1=ctx.createBiquadFilter(); f1.type='bandpass'; f1.frequency.value=1100; f1.Q.value=3;
          const f2=ctx.createBiquadFilter(); f2.type='bandpass'; f2.frequency.value=2400; f2.Q.value=4;
          const g=ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.22,t+.08);
          o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); g.connect(master); o.start(); lfo.start();
          scream={o,lfo,g};
        } else if(!on&&scream){
          const t=ctx.currentTime; scream.g.gain.setTargetAtTime(0,t,.05); const s=scream; setTimeout(()=>{ try{s.o.stop();s.lfo.stop();}catch(e){} },300); scream=null;
        }
      }
    };
  })();

  // ============================================================
  //  표정 (HUD)
  // ============================================================
  function faceSVG(n){
    let gills=''; for(const s of [-1,1]) for(let k=0;k<3;k++){ const y=30+k*4.6,len=13-k*2.4;
      gills+=`<path d="M${32+s*14} ${y} q ${s*len} ${-2+k*3} ${s*(len+5)} ${-4+k*5}" stroke="#ff7fa8" stroke-width="4.4" stroke-linecap="round" fill="none"/><circle cx="${32+s*(14+len+3)}" cy="${y-4+k*5}" r="2.6" fill="#ff9dbb"/>`; }
    const ck=(x,y,r)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r*.62}" fill="#ff7fa0" opacity=".6"/>`;
    const D='#20131c', MO='#8e2a48';
    let f='';
    if(n==='normal') f=`<circle cx="26" cy="32" r="3.4" fill="${D}"/><circle cx="38" cy="32" r="3.4" fill="${D}"/><circle cx="25" cy="30.6" r="1.1" fill="#fff"/><circle cx="37" cy="30.6" r="1.1" fill="#fff"/>${ck(20,37,3.2)}${ck(44,37,3.2)}<path d="M28 38.5 q4 3.4 8 0" stroke="#a83f60" stroke-width="2.1" fill="none" stroke-linecap="round"/>`;
    else if(n==='happy') f=`<path d="M21 33 q4.6 -5.4 9 0" stroke="${D}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M35 33 q4.6 -5.4 9 0" stroke="${D}" stroke-width="2.6" fill="none" stroke-linecap="round"/>${ck(19,38,3.8)}${ck(45,38,3.8)}<path d="M26 38 q6 7 12 0 z" fill="${MO}"/><path d="M30 42.6 q2 2.2 4 0" stroke="#ff9ab8" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    else if(n==='excited') f=`<path d="M25.5 27 l1.3 3 3.2 .2 -2.5 2 .9 3.2 -2.9 -1.8 -2.9 1.8 .9 -3.2 -2.5 -2 3.2 -.2z" fill="#ffc21a" stroke="#e08a00" stroke-width=".6"/><path d="M38.5 27 l1.3 3 3.2 .2 -2.5 2 .9 3.2 -2.9 -1.8 -2.9 1.8 .9 -3.2 -2.5 -2 3.2 -.2z" fill="#ffc21a" stroke="#e08a00" stroke-width=".6"/>${ck(19,38,3.8)}${ck(45,38,3.8)}<path d="M25 38 q7 9 14 0 z" fill="${MO}"/><path d="M29.5 43.5 q2.5 2.4 5 0" stroke="#ff9ab8" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    else if(n==='water') f=`<circle cx="26" cy="32" r="3.2" fill="${D}"/><circle cx="38" cy="32" r="3.2" fill="${D}"/><ellipse cx="18.5" cy="37" rx="5.8" ry="4.8" fill="#ff7699" opacity=".85"/><ellipse cx="45.5" cy="37" rx="5.8" ry="4.8" fill="#ff7699" opacity=".85"/><ellipse cx="32" cy="40" rx="2.4" ry="2.8" fill="${MO}"/><circle cx="50" cy="22" r="2.4" fill="none" stroke="#7fd8ff" stroke-width="1.2"/><circle cx="54" cy="16" r="1.6" fill="none" stroke="#7fd8ff" stroke-width="1"/>`;
    else if(n==='wow') f=`<circle cx="25.5" cy="31" r="5.6" fill="#fff" stroke="#dbe9ff" stroke-width=".8"/><circle cx="38.5" cy="31" r="5.6" fill="#fff" stroke="#dbe9ff" stroke-width=".8"/><circle cx="25.5" cy="31.5" r="2.3" fill="${D}"/><circle cx="38.5" cy="31.5" r="2.3" fill="${D}"/><ellipse cx="32" cy="41" rx="2.8" ry="3.4" fill="${MO}"/>`;
    else if(n==='scream') f=`<path d="M20 22 l9 3" stroke="${D}" stroke-width="2" stroke-linecap="round"/><path d="M44 22 l-9 3" stroke="${D}" stroke-width="2" stroke-linecap="round"/><circle cx="25.5" cy="30.5" r="6.8" fill="#fff" stroke="#dbe9ff" stroke-width=".8"/><circle cx="38.5" cy="30.5" r="6.8" fill="#fff" stroke="#dbe9ff" stroke-width=".8"/><circle cx="25.5" cy="30.5" r="1.6" fill="${D}"/><circle cx="38.5" cy="30.5" r="1.6" fill="${D}"/><ellipse cx="32" cy="44" rx="6" ry="7.5" fill="${MO}"/><ellipse cx="32" cy="48" rx="3.6" ry="2.4" fill="#ff8fa8"/><path d="M48 33 q2.4 3 0 4.6 q-2.4 -1.6 0 -4.6z" fill="#7fe0ff"/>`;
    else if(n==='ouch') f=`<path d="M21.5 29 l5 3.4 -5 3.4" stroke="${D}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M42.5 29 l-5 3.4 5 3.4" stroke="${D}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M27 41 q2.6 -2.6 5 0 q2.4 2.6 5 0" stroke="#a83f60" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M46 24 q2.4 3 0 4.6 q-2.4 -1.6 0 -4.6z" fill="#7fe0ff"/>`;
    else f=`<path d="M22 28 l6 6 M28 28 l-6 6" stroke="${D}" stroke-width="2.4" stroke-linecap="round"/><path d="M36 28 l6 6 M42 28 l-6 6" stroke="${D}" stroke-width="2.4" stroke-linecap="round"/><path d="M27 41 q2.6 2.4 5 0 q2.4 -2.4 5 0" stroke="#a83f60" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M14 14 l3 3 M17 14 l-3 3 M48 12 l3 3 M51 12 l-3 3" stroke="#ffd23f" stroke-width="1.6" stroke-linecap="round"/>`;
    return `<svg viewBox="0 0 64 64"><ellipse cx="32" cy="33" rx="19.5" ry="16.5" fill="#ffc4d6"/>${gills}<ellipse cx="32" cy="31" rx="15" ry="12.5" fill="#ffd7e3"/>${f}</svg>`;
  }
  const faceEl=$('#face'); let hudFace='';
  function showFace(n){
    player.setFace(n);
    if(n===hudFace) return; hudFace=n;
    faceEl.innerHTML=faceSVG(n); faceEl.classList.remove('pop'); void faceEl.offsetWidth; faceEl.classList.add('pop'); setTimeout(()=>faceEl.classList.remove('pop'),200);
  }

  // ============================================================
  //  상태 / 저장
  // ============================================================
  const SAVE_KEY='axo_slide_v1';
  let SAVE={best:[0,0,0,0],unlocked:1,muted:false};
  try{ const r=localStorage.getItem(SAVE_KEY); if(r) SAVE=Object.assign(SAVE,JSON.parse(r)); }catch(e){}
  const save=()=>{ try{ localStorage.setItem(SAVE_KEY,JSON.stringify(SAVE)); }catch(e){} };

  const G=30;
  const S={mode:'title',map:0,s:0,u:0,vu:0,tu:0,y:0,vy:0,v:0,air:false,water:false,spin:0,spinV:0,tricked:false,
    fallStart:0,faceT:0,faceTmp:'',stars:0,tricks:0,hits:0,shake:0,boostT:0,hitT:0,lastStar:0,combo:0,
    screaming:false,warnDrop:-1,finishT:0,countT:0,auto:false,paused:false,bounce:0,elapsed:0,camInit:false,
    wasWater:false,underCam:false,splashCD:0,hintT:0,runT:0};

  function resetRun(){
    S.s=12; S.u=0; S.vu=0; S.tu=0; S.y=rideY(12,0); S.vy=0; S.v=0; S.air=false; S.water=false; S.spin=0; S.spinV=0;
    S.faceT=0; S.stars=0; S.tricks=0; S.hits=0; S.shake=0; S.boostT=0; S.hitT=0; S.combo=0; S.screaming=false; S.finishT=0; S.camInit=false; S.runT=0;
    SFX.scream(false);
    for(const st of T.stars){ st.taken=false; st.pop=0; }
    for(const o of T.obs){ o.hit=false; o.vel=null; o.obj.visible=true; o.obj.position.copy(world(o.s,o.u,o.baseY)); o.obj.rotation.set(0,at(o.s).th+(o.kind==='log'?Math.PI/2:0),0); }
    for(const b of T.boosts) b.used=false;
    for(const r of T.rings){ r.done=false; r.t=0; r.obj.visible=true; r.obj.scale.setScalar(1); r.obj.children.forEach(c=>{ if(c.material&&c.material.transparent) c.material.opacity=c.isSprite?.6:1; }); }
    for(const d of T.drops) d.warned=false;
    if(train) train.s=30;
    updateHUD(true);
  }

  // ============================================================
  //  UI
  // ============================================================
  const ui={hud:$('#hud'),title:$('#title'),result:$('#result'),pause:$('#pause'),maps:$('#maps'),starN:$('#starN'),starBox:$('#starBox'),
    progFill:$('#progFill'),progAxo:$('#progAxo'),count:$('#count'),hint:$('#hint'),speed:$('#speed'),water:$('#water')};
  function renderMaps(){
    const ub=$('#unlockAll'); if(ub) ub.style.display=SAVE.unlocked>=MAPS.length?'none':'';
    ui.maps.innerHTML=MAPS.map((m,k)=>{
      const lock=k>=SAVE.unlocked, b=SAVE.best[k]||0;
      return `<button class="mapc ${lock?'lock':''}" data-k="${k}" style="background:${m.color}"><span class="e">${m.e}</span><span class="nm">${m.name}</span><span class="cr">${lock?'앞 맵을 깨면 열려요':('👑'.repeat(b)+'<span style="opacity:.35">'+'👑'.repeat(3-b)+'</span>')}</span></button>`;
    }).join('');
  }
  ui.maps.addEventListener('click',e=>{
    const b=e.target.closest('.mapc'); if(!b) return; const k=+b.dataset.k;
    SFX.init(); SFX.resume();
    if(k>=SAVE.unlocked){ SFX.wall(); say('🔒 앞 맵을 먼저 깨요!','small'); return; }
    startMap(k);
  });
  let lastHudStars=-1;
  function updateHUD(force){
    if(S.stars!==lastHudStars||force){ ui.starN.textContent=S.stars; if(!force){ ui.starBox.classList.remove('bump'); void ui.starBox.offsetWidth; ui.starBox.classList.add('bump'); } lastHudStars=S.stars; }
    const p=clamp(S.s/T.goalS,0,1);
    ui.progFill.style.width=(p*100)+'%'; ui.progAxo.style.left=(p*100)+'%';
  }
  function hint(text,t){ ui.hint.innerHTML=text; ui.hint.classList.add('show'); S.hintT=t||3; }

  function startMap(k){
    if(!T||T.idx!==k) buildMap(k);
    S.map=k; resetRun();
    ui.title.classList.add('hide'); ui.result.classList.add('hide'); ui.pause.classList.add('hide'); document.body.classList.remove('titleOn');
    ui.hud.classList.add('on');
    S.mode='count'; S.countT=3.2; S.auto=false; S.paused=false; lastCount=-1;
    SFX.music(true);
    showFace('normal');
    hint('🕹️ 조이스틱으로 방향! ⬆️ 버튼으로 점프!<br>🎥 버튼으로 시점을 바꿔 봐요',4.5); joyHome();
  }
  let lastCount=-1;
  function finish(){
    S.mode='finish'; S.finishT=0;
    SFX.fanfare(); SFX.scream(false); flash(.5);
    say('도착!!','big','#ffb000');
    confetti(); skyPulse=1; fireworks=6;
    setTimeout(()=>say('조시훈 사랑해 ❤️','big','#ff3d6e'),900);
  }
  function showResult(){
    const pct=S.stars/T.totalStars;
    const cr=pct>=.8?3:(pct>=.5?2:1);
    const k=S.map;
    SAVE.best[k]=Math.max(SAVE.best[k]||0,cr);
    if(SAVE.unlocked<k+2) SAVE.unlocked=Math.min(MAPS.length,k+2);
    save();
    $('#rMap').textContent=MAPS[k].e+' '+MAPS[k].name+' · 조시훈 사랑해 ❤️';
    $('#rTitle').textContent=['잘했어요!','멋져요!!','완벽해요!!!'][cr-1];
    $('#rCrowns').innerHTML=[0,1,2].map(i=>`<span class="${i<cr?'':'off'}" style="animation-delay:${.2+i*.25}s">👑</span>`).join('');
    $('#rStars').textContent=`${S.stars}/${T.totalStars}`; $('#rTricks').textContent=S.tricks; $('#rHits').textContent=S.hits;
    $('#rNext').style.display=k<MAPS.length-1?'block':'none';
    if(k===MAPS.length-1) $('#rTitle').textContent='모든 맵 완주! 🎉';
    ui.result.classList.remove('hide'); ui.hud.classList.remove('on');
    S.mode='result';
  }
  $('#unlockAll').onclick=()=>{ SAVE.unlocked=MAPS.length; save(); renderMaps(); SFX.init(); SFX.big&&SFX.big(); say('🔓 모든 맵이 열렸어요!','small','#3fb8ff'); };
  if(/axolotl-(slide|island)/.test(location.pathname)) $('#homeLink').style.display='flex';
  $('#rNext').onclick=()=>startMap(Math.min(MAPS.length-1,S.map+1));
  $('#rAgain').onclick=()=>startMap(S.map);
  $('#rHome').onclick=goTitle;
  $('#pauseBtn').onclick=()=>{ if(S.mode!=='play'&&S.mode!=='count') return; S.paused=true; ui.pause.classList.remove('hide'); SFX.scream(false); SFX.wind(0); };
  $('#pResume').onclick=()=>{ S.paused=false; ui.pause.classList.add('hide'); };
  $('#pRestart').onclick=()=>startMap(S.map);
  $('#pHome').onclick=goTitle;
  $('#muteBtn').onclick=()=>{ SAVE.muted=!SAVE.muted; save(); SFX.mute(SAVE.muted); $('#muteBtn').textContent=SAVE.muted?'🔇':'🔊'; };
  function goTitle(){
    ui.result.classList.add('hide'); ui.pause.classList.add('hide'); ui.hud.classList.remove('on'); ui.title.classList.remove('hide'); document.body.classList.add('titleOn');
    S.paused=false; renderMaps();
    S.mode='title'; S.auto=true; resetRun(); SFX.scream(false);
  }

  // ============================================================
  //  입력
  // ============================================================
  const keys={};
  const joy={x:0,y:0,id:null,cx:0,cy:0};
  const app=$('#app'), joyZone=$('#joyZone'), joyBase=$('#joyBase'), joyKnob=$('#joyKnob'), jumpBtn=$('#jumpBtn');
  const JOY_R=56;
  function joyHome(){ const r=joyZone.getBoundingClientRect(); joy.cx=r.left+Math.max(100,r.width*.3); joy.cy=r.bottom-Math.max(110,r.height*.32);
    joyBase.style.left=joy.cx+'px'; joyBase.style.top=joy.cy+'px'; joyKnob.style.transform='translate(0,0)'; }
  joyZone.addEventListener('pointerdown',e=>{
    SFX.init(); SFX.resume(); e.preventDefault();
    if(joy.id!==null) return;
    joy.id=e.pointerId; joy.cx=e.clientX; joy.cy=e.clientY;
    joyBase.style.left=joy.cx+'px'; joyBase.style.top=joy.cy+'px'; joyBase.classList.add('on');
    try{ joyZone.setPointerCapture(e.pointerId); }catch(_){}
  });
  joyZone.addEventListener('pointermove',e=>{
    if(e.pointerId!==joy.id) return;
    let dx=e.clientX-joy.cx, dy=e.clientY-joy.cy; const d=Math.hypot(dx,dy);
    if(d>JOY_R){ dx*=JOY_R/d; dy*=JOY_R/d; }
    joy.x=dx/JOY_R; joy.y=dy/JOY_R; joyKnob.style.transform=`translate(${dx}px,${dy}px)`;
  });
  const joyEnd=e=>{ if(e.pointerId!==joy.id) return; joy.id=null; joy.x=0; joy.y=0; joyBase.classList.remove('on'); joyHome(); };
  joyZone.addEventListener('pointerup',joyEnd); joyZone.addEventListener('pointercancel',joyEnd); joyZone.addEventListener('lostpointercapture',joyEnd);
  window.addEventListener('resize',()=>setTimeout(joyHome,50));
  jumpBtn.addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation(); SFX.init(); SFX.resume(); jumpBtn.classList.add('down'); jumpPress(); });
  const jumpUp=()=>jumpBtn.classList.remove('down');
  jumpBtn.addEventListener('pointerup',jumpUp); jumpBtn.addEventListener('pointercancel',jumpUp); jumpBtn.addEventListener('pointerleave',jumpUp);
  // 빈 화면을 톡 쳐도 점프
  app.addEventListener('pointerdown',e=>{
    SFX.init(); SFX.resume();
    if(e.target!==canvas) return;
    if(S.mode==='play') jumpPress();
  });
  window.addEventListener('keydown',e=>{
    keys[e.code]=true; SFX.init(); SFX.resume();
    if(e.code==='Space'&&!e.repeat){ jumpPress(); e.preventDefault(); }
    if(e.code==='KeyC'&&!e.repeat) nextCam();
  });
  window.addEventListener('keyup',e=>{ keys[e.code]=false; });
  // 시점
  const CAMS=[{id:'back',name:'🎥 뒤에서'},{id:'near',name:'🎥 가까이'},{id:'first',name:'👀 1인칭 (우파루파 눈)'},{id:'sky',name:'🚁 하늘에서'},{id:'front',name:'😊 앞에서 (얼굴 보기)'},{id:'mini',name:'🔍 미니어처 (모형처럼 내려다보기)'}];
  let camToastT=null;
  function nextCam(){
    SAVE.cam=((SAVE.cam||0)+1)%CAMS.length; save(); S.camInit=false; S.wasFront=false;
    const el=$('#camToast'); el.textContent=CAMS[SAVE.cam].name; el.classList.add('show');
    clearTimeout(camToastT); camToastT=setTimeout(()=>el.classList.remove('show'),1500);
    SFX.wall();
  }
  $('#camBtn').onclick=nextCam;
  function setMini(on,quiet){
    SAVE.mini=on; save();
    document.querySelectorAll('.miniTxt').forEach(el=>el.textContent=on?'🔍 미니어처 켜짐':'🔍 미니어처 꺼짐');
    $('#miniBtn').classList.toggle('off',!on);
    if(!quiet){ const el=$('#camToast'); el.textContent=on?'🔍 미니어처 모드! 장난감 마을 같아요':'🔍 미니어처 끔'; el.classList.add('show'); clearTimeout(camToastT); camToastT=setTimeout(()=>el.classList.remove('show'),1600); SFX.wall();
      if(on&&S.mode==='play'){ SAVE.cam=CAMS.findIndex(c=>c.id==='mini'); save(); S.camInit=false; } }
  }
  $('#miniBtn').onclick=()=>setMini(!SAVE.mini);
  document.querySelectorAll('.miniToggle').forEach(b=>b.onclick=()=>{ SFX.init(); setMini(!SAVE.mini); });
  function jumpPress(){
    if(S.mode!=='play') return;
    if(!S.air&&!S.water){ S.vy=9; S.air=true; S.tricked=false; SFX.jump(); burst(player.root.position,0xffffff,8,1.5,2,6); }
    else if(S.water){ S.vy=Math.max(S.vy,6); }
    else if(S.air&&!S.tricked){ S.tricked=true; S.spinV=TAU/.55; SFX.trick(); S.tricks++; say('빙글~!','small','#a86bff'); tempFace('excited',.7); }
    if(navigator.vibrate) try{ navigator.vibrate(12); }catch(_){}
  }
  function tempFace(n,t){ S.faceTmp=n; S.faceT=t; }

  // ============================================================
  //  업데이트
  // ============================================================
  const _v=new THREE.Vector3(), _v2=new THREE.Vector3();
  function updatePlayer(dt){
    const tr=at(S.s,TS);
    const hw=tr.hw-.6;
    // 조향
    let jx=joy.x, jy=joy.y;
    if(keys.ArrowLeft||keys.KeyA) jx-=1; if(keys.ArrowRight||keys.KeyD) jx+=1;
    if(keys.ArrowUp||keys.KeyW) jy-=1; if(keys.ArrowDown||keys.KeyS) jy+=1;
    jx=clamp(jx,-1,1); jy=clamp(jy,-1,1);
    if(Math.abs(jx)>.12) S.tu+=jx*12*dt;
    S.pedal=S.mode==='play'?-jy:0;
    const lab=S.air?(S.tricked?'슝~':'빙글'):(S.water?'위로':'점프'); if(lab!==S.lab){ S.lab=lab; $('#jumpLab').textContent=lab; }
    if(S.auto){ // 자동 운전 (타이틀 화면/점검용)
      let best=null; for(const st of T.stars){ if(st.taken||st.s<S.s+4) continue; if(st.s>S.s+30) break; best=st; break; }
      let tu=best?best.u:Math.sin(S.elapsed*.5)*1.5;
      for(const o of T.obs){ if(o.s<S.s) continue; if(o.s>S.s+22) break; if(!o.hit&&Math.abs(o.u-tu)<1.8) tu=LANES.find(l=>!T.obs.some(q=>Math.abs(q.s-o.s)<3&&Math.abs(q.u-l)<1.5))??tu; }
      S.tu=damp(S.tu,tu,3,dt);
      if(!S.air&&!S.water) for(const o of T.obs){ if(!o.hit&&o.s>S.s+3&&o.s<S.s+5&&Math.abs(o.u-S.u)<1.3){ jumpPress(); break; } }
    }
    S.tu=clamp(S.tu,-hw,hw);
    const fp=profD(S.u,tr.hw,tr.R);
    let au=60*(S.tu-S.u)-11*S.vu;
    if(!S.air){ au+=tr.k*S.v*S.v*2.2; au-=G*fp*.7; }
    S.vu+=au*dt; S.u+=S.vu*dt;
    if(Math.abs(S.u)>hw){ S.u=Math.sign(S.u)*hw; if(Math.abs(S.vu)>3){ SFX.wall(); S.shake=Math.max(S.shake,.15); } S.vu*=-.25; }
    // 속도
    const slope=(rideYc(S.s+1.5)-rideYc(S.s-1.5))/3;
    const base=T.map.base;
    if(S.mode==='play'||S.mode==='title'){
      if(S.water) S.v=damp(S.v,17,1.2,dt);
      else if(!S.air){ const ped=S.pedal>.2?S.pedal*8:(S.pedal<-.2?S.pedal*11:0);
        S.v+=-slope*G*.85*dt; S.v=damp(S.v,base+ped+(S.boostT>0?14:0),S.v>base+ped?.45:1.2,dt); }
      S.v=clamp(S.v,8,58);
    } else if(S.mode==='count'){ S.v=0; }
    else if(S.mode==='finish'){ S.v=damp(S.v,0,1.4,dt); }
    S.boostT=Math.max(0,S.boostT-dt);
    S.s+=S.v*dt;
    if(S.s>T.N-3){ S.s=T.N-3; S.v=0; }
    // 높이
    const floor=rideY(S.s,S.u);
    const W=at(S.s,TS).W;
    const inLake=!isNaN(W);
    if(inLake && S.y<W-.15){
      if(!S.water){ // 풍덩
        S.water=true; const big=S.vy<-14; S.vy*=big?.35:.3;
        SFX.splash(big); splashFx(big?2.2:1.2); S.screaming=false; SFX.scream(false);
        if(big){ say('풍덩!!','big','#3fb8ff'); S.shake=.5; tempFace('dizzy',.6); } else say('풍덩!','small','#3fb8ff');
        S.air=false;
      }
      const target=Math.min(floor+.9,W-.9);
      S.vy=damp(S.vy,(target-S.y)*4,3,dt); S.y+=S.vy*dt;
      if(S.y<floor+.3){ S.y=floor+.3; }
      if(Math.random()<dt*8) spawnP(player.root.position.x+rnd(-.3,.3),player.root.position.y+1.3,player.root.position.z+rnd(-.3,.3),rnd(-.3,.3),rnd(2,3),rnd(-.3,.3),1,0xe8ffff,-2);
    } else {
      if(S.water){ // 물 밖으로 뿅!
        S.water=false; S.air=true; S.tricked=false; S.vy=Math.max(S.vy,8.5);
        SFX.pop(); splashFx(1); say('뿅!','','#3fb8ff'); tempFace('excited',1);
      }
      if(S.air){
        S.vy-=G*dt; S.y+=S.vy*dt;
        if(S.y<=floor && !(inLake && S.y<W-.15)){
          const imp=S.vy;
          S.y=floor; S.air=false; S.vy=clamp((rideY(S.s+.6,S.u)-rideY(S.s-.6,S.u))/1.2*S.v,-60,60); S.spin=0; S.spinV=0;
          if(S.screaming){ S.screaming=false; SFX.scream(false); }
          if(imp<-18){ SFX.land(); S.shake=.45; tempFace('dizzy',.8); say('쿵!','small'); burst(player.root.position,0xffffff,24,4,4,10); }
          else if(imp<-6){ SFX.land(); burst(player.root.position,0xffffff,12,2.5,2.5,10); if(S.faceT<=0) tempFace('happy',.5); }
          S.bounce=1;
        }
      } else {
        // 바닥이 중력보다 빨리 꺾여 내려갈 때만 하늘로 뜬다 (절벽, 점프대 끝)
        const vyT=clamp((rideY(S.s+.6,S.u)-rideY(S.s-.6,S.u))/1.2*S.v,-60,60);
        if((vyT-S.vy)/dt < -G*1.15 && S.mode!=='count'){ S.air=true; S.tricked=false; S.vy-=G*dt; S.y+=S.vy*dt; S.fallStart=S.y; }
        else { S.vy=vyT; S.y=floor; }
      }
    }
    // 비명 (높은 곳에서 떨어질 때)
    const above=S.y-floor;
    if(S.air && !S.screaming && S.vy<-6 && above>5.5){ S.screaming=true; SFX.scream(true); say('으아아아악!!','big','#ff4d6d'); }
    // 낙하 직전 "어...?"
    for(const d of T.drops){ if(!d.warned && S.s>d.s-16 && S.s<d.s){ d.warned=true; tempFace('wow',.9); say(d.mega?'어... 어어?!':'어...?','', '#7a6bff'); SFX.uh(); } }
    // 부스터
    if(!S.air) for(const b of T.boosts){ if(!b.used && S.s>b.s && S.s<b.s+b.len && Math.abs(S.u-b.u)<b.w/2+.3){ b.used=true; S.boostT=2.2; S.v=Math.max(S.v,base+14); SFX.boost(); say('부웅~!','','#2fd0ff'); tempFace('excited',1.8); } }
    // 회전 트릭
    if(S.spinV>0){ S.spin+=S.spinV*dt; if(S.spin>=TAU){ S.spin=0; S.spinV=0; say('멋져!','','#ff5fb0'); } }
    // 표정 결정
    let face='normal';
    if(S.mode==='finish') face='happy';
    else if(S.faceT>0){ S.faceT-=dt; face=S.faceTmp; }
    else if(S.screaming) face='scream';
    else if(S.water) face='water';
    else if(S.air && above>2.5) face='wow';
    else if(S.boostT>0||S.v>base+9) face='excited';
    else if(S.mode==='count') face='normal';
    if(S.screaming&&S.faceTmp!=='excited') face='scream';
    showFace(face);

    S.splashCD-=dt;
    // 물보라: 튜브 양옆으로 쏴아-
    if(!S.air&&!S.water&&S.v>10&&S.mode!=='count'){
      const p=player.root.position; at(S.s,_ta);
      const fx=-Math.sin(_ta.th), fz=-Math.cos(_ta.th);
      const n=Math.min(6,Math.floor(dt*S.v*2.2+Math.random()));
      for(let q=0;q<n;q++){ const side=q%2?1:-1, sp=rnd(2,4)+S.v*.06;
        spawnP(p.x+_ta.rx*side*.9-fx*.3,p.y+.15,p.z+_ta.rz*side*.9-fz*.3,_ta.rx*side*sp-fx*rnd(1,3),rnd(2,4.5),_ta.rz*side*sp-fz*rnd(1,3),rnd(.35,.6),0xf2feff,13); }
      // 꼬리 물결
      if(Math.random()<dt*14) spawnP(p.x-fx*1.1+rnd(-.3,.3),p.y+.08,p.z-fz*1.1+rnd(-.3,.3),-fx*2,rnd(.3,1),-fz*2,.6,0xd8faff,2);
    }
  }
  function rideYc(s){ return rideY(s,S.u); }
  function splashFx(k){
    const p=player.root.position;
    for(let n=0;n<50*k;n++){ const a=rnd(0,TAU),sp=rnd(1,4)*k; spawnP(p.x+Math.cos(a)*.6,p.y+.3,p.z+Math.sin(a)*.6,Math.cos(a)*sp,rnd(4,9)*Math.min(1.6,k),Math.sin(a)*sp,rnd(.6,1.1),0xe6ffff,16); }
  }
  let fireworks=0, fwT=0;
  function updateFireworks(dt){
    if(fireworks<=0) return; fwT-=dt; if(fwT>0) return; fireworks--; fwT=.35;
    const p=skyText.visible?player.root.position:player.root.position;
    at(S.s,_ta); const fx=-Math.sin(_ta.th), fz=-Math.cos(_ta.th);
    const cx=p.x+fx*rnd(14,26)+_ta.rx*rnd(-12,12), cy=p.y+rnd(10,18), cz=p.z+fz*rnd(14,26)+_ta.rz*rnd(-12,12);
    const cols=[[0xff5f98,0xffffff],[0xffe14d,0xff9a3d],[0x6fd8ff,0xffffff],[0x8fffaa,0xffe14d],[0xb38cff,0xff8fc8]][Math.floor(rnd(0,5))];
    for(let i=0;i<70;i++){ const a=rnd(0,TAU), e=Math.acos(rnd(-1,1)), sp=rnd(6,10); spawnP(cx,cy,cz,Math.sin(e)*Math.cos(a)*sp,Math.cos(e)*sp,Math.sin(e)*Math.sin(a)*sp,rnd(1,1.6),cols[i%2],4); }
    SFX.splash(false);
  }
  function confetti(){
    const p=player.root.position; const c=[0xff5f98,0xffd23f,0x4fc3ff,0x7fe07a,0xb38cff];
    for(let n=0;n<140;n++) spawnP(p.x+rnd(-4,4),p.y+rnd(4,7),p.z+rnd(-6,2),rnd(-5,5),rnd(2,8),rnd(-5,5),rnd(1.5,2.5),c[n%5],5);
  }

  const comboEl=$('#combo'); let comboT=0;
  function updateItems(dt){
    if(comboT>0){ comboT-=dt; if(comboT<=0) comboEl.classList.remove('show'); }
    // 황금 링
    for(const r of T.rings){
      r.obj.rotation.z+=dt*1.5; r.glow.material.opacity=.5+.3*Math.sin(S.elapsed*5+r.s);
      if(r.done){ r.t+=dt; const k=1+r.t*3; r.obj.scale.setScalar(k); r.obj.children.forEach(c=>{ if(c.material) c.material.opacity=Math.max(0,1-r.t*2); }); if(r.t>.5) r.obj.visible=false; continue; }
      if(S.mode==='play'&&Math.abs(r.s-S.s)<1.6&&Math.abs(r.u-S.u)<1.9&&Math.abs(r.y-(S.y+.8))<2.1){
        r.done=true; r.t=0; S.stars+=3; SFX.ring(); flash(.25); burst(r.obj.position,[0xffe14d,0xffffff,0xff9ad5],40,5,5,4);
        say(['링 통과! +3','멋져!! +3','슈퍼 점프! +3'][Math.floor(Math.random()*3)],'','#ffb000'); tempFace('excited',1);
        if(navigator.vibrate) try{ navigator.vibrate([20,30,20]); }catch(_){}
      }
    }
    // 별
    const sm=T.starMesh, bm=T.bigMesh;
    const ppos=player.root.position;
    for(let k=0;k<T.stars.length;k++){
      const st=T.stars[k]; let sc=1;
      if(st.taken){ if(st.pop>0){ st.pop-=dt; sc=Math.max(0,st.pop/.3)*1.25; } else sc=0; }
      else if(S.mode==='play' && Math.abs(st.s-S.s)<1.6 && Math.abs(st.u-S.u)<1.4 && Math.abs(st.y-(S.y+.8))<1.6){
        st.taken=true; st.pop=.3; S.stars+=st.big?5:1;
        const now=S.elapsed; S.combo=now-S.lastStar<.7?Math.min(S.combo+1,30):0; S.lastStar=now;
        if(S.combo>=3){ comboEl.textContent=`콤보 x${S.combo+1}!`; comboEl.classList.add('show'); comboEl.style.transform=`scale(${1+Math.min(.6,S.combo*.04)})`; comboT=1.1; }
        if(st.big){ SFX.big(); say('무지개 별! +5','','#ff6fd0'); burst(st.wp,[0xff6fd0,0xffe14d,0x6fd8ff,0xffffff],30,4,5,4); }
        else { SFX.star(S.combo); burst(st.wp,[0xffe14d,0xffffff],10,2.5,3,4); }
        if(S.faceT<=0||S.faceTmp==='happy') tempFace('happy',.5);
      }
      if(Math.abs(st.s-S.s)>140&&!(st.pop>0)) { if(st.big){} }
      if(!st.taken){ sc*=clamp((st.s-S.s+1)/1.5,0,1); sc*=clamp((st.wp.distanceTo(camera.position)-2)/4,0,1); }
      const bob=Math.sin(S.elapsed*3+k)*.12;
      _o.position.set(st.wp.x,st.wp.y+bob+(st.taken?(.3-st.pop)*3:0),st.wp.z); _o.rotation.set(0,S.elapsed*3+k,0); _o.scale.setScalar(Math.max(0,sc)*(st.big?1.6:1)); _o.updateMatrix();
      if(st.big){ bm.setMatrixAt(st.bi,_o.matrix); } else sm.setMatrixAt(k,_o.matrix);
      if(st.big){ _o.scale.setScalar(0); _o.updateMatrix(); sm.setMatrixAt(k,_o.matrix); }
    }
    sm.instanceMatrix.needsUpdate=true; bm.instanceMatrix.needsUpdate=true;
    bm.material.emissive.setHSL((S.elapsed*.3)%1,.9,.55);
    // 장애물
    for(const o of T.obs){
      if(o.hit){
        if(o.vel){ o.vel.y-=20*dt; o.obj.position.addScaledVector(o.vel,dt); o.obj.rotation.x+=o.spin*dt; o.obj.rotation.z+=o.spin*.7*dt; if(o.obj.position.y<o.baseY-30) o.obj.visible=false; }
        continue;
      }
      const ds=o.s-S.s;
      if(ds>-2&&ds<120){
        o.obj.position.y=o.baseY+Math.sin(S.elapsed*2+o.ph)*.08;
        if(o.kind==='duck'||o.kind==='donut') o.obj.rotation.z=Math.sin(S.elapsed*1.6+o.ph)*.08;
        if(o.obj.userData.ball) o.obj.userData.ball.rotation.x+=dt*2;
      }
      if(S.mode==='play' && Math.abs(ds)<o.r+.7 && Math.abs(o.u-S.u)<o.r+.75 && (S.y-o.baseY)<o.h*.8){
        o.hit=true;
        const fwd=_v.set(-Math.sin(at(o.s).th),0,-Math.cos(at(o.s).th));
        o.vel=fwd.clone().multiplyScalar(S.v*.6+6); o.vel.y=9; o.vel.x+=rnd(-3,3); o.vel.z+=rnd(-3,3); o.spin=rnd(6,12);
        if(o.kind==='ball'){ SFX.boing(); say('통~!','small','#ffb000'); S.v*=.92; tempFace('happy',.6); }
        else {
          if(o.kind==='duck') SFX.squeak(); SFX.hit();
          S.v*=.55; S.hits++; S.shake=.4; tempFace('ouch',.9); say(['아야!','앗!','으앗!'][S.hits%3],'', '#ff7a3d');
          // 별 떨어뜨리기
          const lose=Math.min(S.stars,3); S.stars-=lose;
          if(lose>0) burst(player.root.position,[0xffe14d],lose*6,3,5,12);
          S.vu+=(S.u>o.u?1:-1)*6;
        }
        burst(o.obj.position,0xffffff,14,3,4,10);
      } else if(S.mode==='play' && !o.near && ds<0 && ds>-1.5 && Math.abs(o.u-S.u)<o.r+1.7 && S.air){ o.near=true; say('아슬아슬!','small','#3fd0a0'); }
    }
    // 물고기
    for(const f of T.fish){
      f.s+=f.sp*dt; at(f.s,_ta); if(f.s<_ta.pi) {}
      const y=T.Y[Math.floor(clamp(f.s,0,T.N-1))]+f.dy+Math.sin(S.elapsed*2+f.ph)*.3;
      f.g.position.copy(world(f.s,f.u+Math.sin(S.elapsed+f.ph)*1.2,y)); f.g.rotation.y=_ta.th+(f.sp>0?Math.PI:0)+Math.sin(S.elapsed*3+f.ph)*.3;
      const L=T.lakes.find(l=>f.s>=l.s&&f.s<=l.e); if(!L||Math.random()<.002) f.sp=-f.sp;
      if(Math.abs(f.s-S.s)<3&&Math.abs(f.u-S.u)<2) f.sp=Math.sign(f.sp)*6; else f.sp=Math.sign(f.sp)*Math.max(1.2,Math.abs(f.sp)*Math.exp(-dt));
    }
    // 기차
    if(train){
      train.s+=19*dt; if(train.s>T.N-40) train.s=30;
      train.cars.forEach((c,k)=>{ const s=train.s-k*11.6; if(s<2){ c.visible=false; return; } c.visible=T.TY[Math.floor(s)]!==3; at(s,_ta);
        c.position.copy(world(s,-(_ta.hw+5.5),_ta.y+_ta.wh+.25)); c.rotation.y=_ta.th; });
    }
    // 부스터 반짝
    T.boostMat.opacity=.75+.25*Math.sin(S.elapsed*10);
    flowTex.offset.y=(flowTex.offset.y-dt*S.v*.11*(S.mode==='count'?0:1)-dt*.4)%1;
    rippleTex.offset.x=S.elapsed*.01; rippleTex.offset.y=S.elapsed*.007;
    mapGroup.children.forEach(m=>{ if(m.userData.fall) m.material.map.offset.y-=0; });
  }

  function updatePlayerModel(dt){
    const pos=world(S.s,S.u,S.y,_v2);
    const R=player.root; R.position.copy(pos);
    at(S.s,TS);
    R.rotation.set(0,TS.th,0);
    const fp=profD(S.u,TS.hw,TS.R);
    const roll=S.air||S.water?0:-Math.atan(fp)*.9;
    const pitch=S.water?clamp(-S.vy*.08,-.5,.5):(S.air?clamp(-S.vy*.025,-.5,.6):clamp((rideYc(S.s+1)-rideYc(S.s-1))*.4,-.6,.6));
    player.tilt.rotation.z=damp(player.tilt.rotation.z,roll-S.vu*.03,10,dt);
    player.tilt.rotation.x=damp(player.tilt.rotation.x,pitch,8,dt);
    const look=(f0=>f0==='wow'||f0==='dizzy'||f0==='ouch')(player.face)&&!S.frontCam;
    S.lookBack=damp(S.lookBack||0,look?1:0,look?9:5,dt);
    player.spin.rotation.y=S.spin+(S.mode==='finish'?S.finishT*8:0)+Math.sin(S.elapsed*2)*.05+S.lookBack*Math.PI*.92;
    S.bounce=Math.max(0,S.bounce-dt*4);
    const sq=1+Math.sin(S.bounce*Math.PI)*.18;
    player.spin.scale.set(1/Math.sqrt(sq),sq,1/Math.sqrt(sq));
    // 몸 애니메이션
    const t=S.elapsed, f=player.face;
    const scream=f==='scream', wet=S.water, exc=f==='excited'||f==='happy';
    for(const g of player.gills){
      const fl=scream?Math.sin(t*30+g.k)*.35:Math.sin(t*(wet?7:5)+g.k*.9+g.s)*.12;
      g.o.rotation.z=g.bz+g.s*fl+(scream?g.s*.35:0);
      g.o.rotation.x=g.bx+(scream?.9:(wet?.4:(S.v>30?.5:.1)));
    }
    for(const a of player.arms){
      let rx=-.25, rz=0;
      if(scream){ rx=-2.4+Math.sin(t*25+a.s)*.25; rz=-a.s*.5; }
      else if(f==='wow'){ rx=-1.3; rz=-a.s*.3; }
      else if(exc&&!S.air){ rx=-.9+Math.sin(t*12+a.s)*.5; }
      else if(S.air){ rx=-1.6; rz=-a.s*.6; }
      else if(wet){ rx=Math.sin(t*9+a.s*1.5)*.6; }
      a.o.rotation.x=damp(a.o.rotation.x,rx,12,dt); a.o.rotation.z=damp(a.o.rotation.z,rz,12,dt);
    }
    player.tail.rotation.y=Math.sin(t*(wet?10:6))*(wet?.6:.25);
    player.head.rotation.x=damp(player.head.rotation.x,scream?-.35:(S.air?-.15:0),8,dt);
    player.axo.position.y=-.1+(f==='excited'&&!S.air?Math.abs(Math.sin(t*14))*.08:0);
    // 그림자
    const fy=rideY(S.s,S.u);
    player.shadow.position.copy(world(S.s,S.u,fy+.04)); player.shadow.visible=S.air&&!S.water;
    const h=S.y-fy; player.shadow.material.opacity=clamp(.3-h*.02,.05,.3); player.shadow.scale.setScalar(clamp(1-h*.03,.4,1));
  }

  // ============================================================
  //  카메라
  // ============================================================
  const camPos=new THREE.Vector3(), camLook=new THREE.Vector3(), camOff=new THREE.Vector3(), camLookOff=new THREE.Vector3();
  const _tc={};
  let camRoll=0;
  function applyRoll(dt,k){
    at(S.s,_tc);
    const want=(S.mode==='play'&&!S.air)?clamp(-_tc.k*S.v*S.v*.011-S.vu*.012,-.3,.3)*k:0;
    camRoll=damp(camRoll,want,4,dt); camera.rotateZ(camRoll);
  }
  function updateCamera(dt){
    const ppos=player.root.position;
    const cm=(S.mode==='title'||S.mode==='finish'||S.mode==='count')?'back':CAMS[SAVE.cam||0].id;
    player.axo.visible=cm!=='first';
    let back=7.8, up=3.1, lookA=7;
    const above=S.y-rideY(S.s,S.u);
    // 1인칭: 우파루파 눈으로 본다
    if(cm==='first'){
      at(S.s,_tc);
      const fx=-Math.sin(_tc.th), fz=-Math.cos(_tc.th);
      const bob=S.air?0:Math.sin(S.elapsed*14)*.04*Math.min(1,S.v/20);
      camPos.set(ppos.x+fx*.15, ppos.y+1.45+bob, ppos.z+fz*.15);
      const la=at(S.s+14,_ta);
      const ly=S.air?ppos.y+1.2+clamp(S.vy*.55,-14,4):(S.water?ppos.y+1.2:la.y+Math.max(profH(S.u,la.hw,la.R),la.wd)+1.1);
      _v.set(la.x+la.rx*S.u*.9, ly, la.z+la.rz*S.u*.9);
      if(!S.camInit){ camLook.copy(_v); S.camInit=true; }
      camLook.x=damp(camLook.x,_v.x,12,dt); camLook.y=damp(camLook.y,_v.y,8,dt); camLook.z=damp(camLook.z,_v.z,12,dt);
      camera.position.copy(camPos);
      if(S.shake>0){ S.shake=Math.max(0,S.shake-dt); const a=S.shake*.35; camera.position.x+=rnd(-a,a); camera.position.y+=rnd(-a,a); }
      camera.lookAt(camLook); applyRoll(dt,1.6);
      finishCam(dt,S.s,10); return;
    }
    // 앞에서: 얼굴을 보면서 달린다
    if(cm==='front'){
      at(S.s+6.5,_tc);
      let cy=Math.max(S.y,_tc.y)+2.0; if(_tc.type===2) cy=Math.min(cy,_tc.y+_tc.wh+_tc.hw*.5);
      if(S.water&&!isNaN(_tc.W)) cy=Math.min(cy,_tc.W-.5);
      const cu=clamp(S.u*.5,-2,2);
      const tx=_tc.x+_tc.rx*cu, tz=_tc.z+_tc.rz*cu;
      const minY=rideY(S.s+6.5,cu)+.9; if(cy<minY) cy=minY;
      if(!S.camInit){ camPos.set(tx,cy,tz); camLook.copy(ppos); S.camInit=true; }
      camPos.x=damp(camPos.x,tx,9,dt); camPos.y=damp(camPos.y,cy,9,dt); camPos.z=damp(camPos.z,tz,9,dt);
      camLook.x=damp(camLook.x,ppos.x,14,dt); camLook.y=damp(camLook.y,ppos.y+.9,14,dt); camLook.z=damp(camLook.z,ppos.z,14,dt);
      camera.position.copy(camPos); camera.lookAt(camLook);
      finishCam(dt,S.s+6.5,-4); return;
    }
    if(cm==='near'){ back=4.6; up=2.0; lookA=8; }
    if(cm==='sky'){ back=9; up=21; lookA=3; }
    if(cm==='mini'){ back=11; up=9.5; lookA=4; }
    if(S.screaming||(S.air&&above>6)){ back=8.5; up=3.2; lookA=1; }
    else if(S.water){ back=6.5; up=1.6; }
    if(S.mode==='finish'){ back=6; up=2.2; }
    if(S.mode==='count'){ back=6.4; up=2.2; lookA=4; }
    // 높은 곳에서 떨어질 땐 카메라가 앞쪽 아래로 돌아가 얼굴을 보여준다
    S.frontCam=S.mode==='play'&&cm!=='sky'&&(S.screaming||(S.air&&above>7&&S.vy<-4));
    if(S.frontCam){
      // 우파루파 기준으로 앞쪽·옆·조금 아래에 카메라를 둔다 (떨어지는 속도에 끌려가지 않게)
      if(!S.wasFront){ camOff.copy(camPos).sub(ppos); camLookOff.copy(camLook).sub(ppos); }
      at(S.s,_tc);
      const fx=-Math.sin(_tc.th), fz=-Math.cos(_tc.th);
      _v.set(fx*7.2+_tc.rx*2.2, 1.6, fz*7.2+_tc.rz*2.2);
      camOff.x=damp(camOff.x,_v.x,4,dt); camOff.y=damp(camOff.y,_v.y,4,dt); camOff.z=damp(camOff.z,_v.z,4,dt);
      { const hl=Math.hypot(camOff.x,camOff.z); if(hl<5.5){ // 몸을 뚫지 않게 옆으로 돌아간다
          let ox=camOff.x, oz=camOff.z; if(hl<.5){ ox=_tc.rx; oz=_tc.rz; } const l=Math.hypot(ox,oz)||1; camOff.x=ox/l*5.5; camOff.z=oz/l*5.5; } }
      camLookOff.x=damp(camLookOff.x,0,6,dt); camLookOff.y=damp(camLookOff.y,.6,6,dt); camLookOff.z=damp(camLookOff.z,0,6,dt);
      camPos.copy(ppos).add(camOff); camLook.copy(ppos).add(camLookOff);
      camera.position.copy(camPos); camera.lookAt(camLook);
      S.wasFront=true;
      finishCam(dt,S.s+6); return;
    }
    S.wasFront=false;
    const cs=Math.max(0,S.s-back);
    at(cs,_tc);
    let cy=Math.max(S.y,_tc.y+_tc.wd)+up;
    // 터널 안이면 천장 아래로
    if(_tc.type===2) cy=Math.min(cy,_tc.y+_tc.wh+_tc.hw*.6);
    // 물속이면 수면 아래 유지
    if(S.water&&!isNaN(_tc.W)) cy=Math.min(cy,_tc.W-.5);
    const cu=S.u*.6;
    const tx=_tc.x+_tc.rx*cu, tz=_tc.z+_tc.rz*cu;
    const minY=rideY(cs,cu)+.8; if(cy<minY) cy=minY;
    const la=at(S.s+lookA,_ta);
    const lx=la.x+la.rx*S.u*.8, lz=la.z+la.rz*S.u*.8;
    let ly=S.screaming?S.y-2:Math.max(S.y+.9,la.y+.9);
    if(S.mode==='count'||S.mode==='finish'){ ly=S.y+1; }
    if(!S.camInit){ camPos.set(tx,cy,tz); camLook.set(lx,ly,lz); S.camInit=true; }
    const k=S.screaming?4:7;
    camPos.x=damp(camPos.x,tx,k,dt); camPos.y=damp(camPos.y,cy,S.water?4:(S.air?12:k),dt); camPos.z=damp(camPos.z,tz,k,dt);
    camLook.x=damp(camLook.x,lx,10,dt); camLook.y=damp(camLook.y,ly,8,dt); camLook.z=damp(camLook.z,lz,10,dt);
    camera.position.copy(camPos);
    if(S.shake>0){ S.shake=Math.max(0,S.shake-dt); const a=S.shake*.6; camera.position.x+=rnd(-a,a); camera.position.y+=rnd(-a,a); }
    camera.lookAt(camLook);
    applyRoll(dt,cm==='sky'||cm==='mini'?.4:1);
    finishCam(dt,cs,cm==='mini'?-10:0);
  }
  function finishCam(dt,cs,fovAdd){
    const fov=clamp(62+(fovAdd||0)+(S.v-T.map.base)*.8+(S.boostT>0?6:0)+(S.screaming?8:0),56,90);
    if(Math.abs(camera.fov-damp(camera.fov,fov,3,dt))>.01){ camera.fov=damp(camera.fov,fov,3,dt); camera.updateProjectionMatrix(); }
    // 물속 카메라
    at(cs,_tc);
    const under=!isNaN(_tc.W)&&camera.position.y<_tc.W;
    if(under!==S.underCam){
      S.underCam=under;
      if(under){ scene.fog.color.copy(WATER_FOG); scene.fog.near=1; scene.fog.far=34; sky.visible=false; renderer.setClearColor(WATER_FOG); }
      else { scene.fog.color.copy(AIR_FOG); scene.fog.near=50; scene.fog.far=T.theme.fogFar; sky.visible=true; }
      ui.water.style.opacity=under?1:0; SFX.under(under);
    }
    ui.speed.style.opacity=clamp((S.v-T.map.base-4)/14,0,.85)*(S.mode==='play'?1:0);
    SFX.wind(S.mode==='play'?clamp((S.v-12)/30,0,1)*(S.water?.2:1):0);
    // 배경
    farGroup.position.set(camera.position.x,0,camera.position.z);
    farGroup.position.y=T.theme.elevated?T.minY-30:camera.position.y-45;
    if(!T.theme.elevated){ ground.position.set(camera.position.x,T.theme.sea?T.lakes[T.lakes.length-1].W-.3:rideY(S.s,0)-at(S.s).od-.5,camera.position.z); }
    else { ground.position.x=camera.position.x; ground.position.z=camera.position.z; }
    if(T.theme.sea){ sunDisc.position.set(camera.position.x-300,ground.position.y+60,camera.position.z-700); }
    sky.position.copy(camera.position);
    { const p=player.root.position; sun.position.set(p.x+40,p.y+70,p.z+30); sun.target.position.copy(p); }
    // 하늘 글씨는 늘 앞쪽 하늘에 떠 있다
    { at(S.s,_ta); skyDir=lerp(skyDir,_ta.th,1-Math.exp(-dt*.6)); skyPulse=Math.max(0,skyPulse-dt*.4);
      const d=560, fx=-Math.sin(skyDir), fz=-Math.cos(skyDir), k=1+skyPulse*.5+Math.sin(S.elapsed*1.2)*.03;
      skyText.position.set(camera.position.x+fx*d, camera.position.y+250+Math.sin(S.elapsed*.7)*6, camera.position.z+fz*d);
      skyText.scale.set(300*k,75*k,1); skyText.visible=!S.underCam;
      skyHearts.forEach((h,i)=>{ const a=S.elapsed*.5+i/6*TAU; h.position.set(skyText.position.x+Math.cos(a)*170*k+(-fz)*0, skyText.position.y+Math.sin(a*1.3)*45, skyText.position.z+Math.sin(a)*20); h.visible=skyText.visible; }); }
    // 꽃잎
    if(ambPts){
      const a=ambPts.geometry.attributes.position.array;
      for(let k=0;k<a.length;k+=3){
        a[k+1]-=dt*(T.theme.ambTex==='petal'?1.4:.5); a[k]+=Math.sin(S.elapsed+k)*dt*.8;
        if(a[k+1]<-12) a[k+1]+=40;
      }
      ambPts.geometry.attributes.position.needsUpdate=true;
      ambPts.position.set(camera.position.x,camera.position.y-5,camera.position.z);
      ambPts.rotation.y=at(S.s).th;
    }
  }

  function updateParticles(dt){
    for(let k=0;k<PM;k++){
      if(pLife[k]<=0) continue; pLife[k]-=dt;
      if(pLife[k]<=0){ pPos[k*3+1]=-9999; continue; }
      pVel[k*3+1]-=pGrav[k]*dt; pPos[k*3]+=pVel[k*3]*dt; pPos[k*3+1]+=pVel[k*3+1]*dt; pPos[k*3+2]+=pVel[k*3+2]*dt;
    }
    pGeo.attributes.position.needsUpdate=true; pGeo.attributes.color.needsUpdate=true;
  }

  // ============================================================
  //  메인 루프
  // ============================================================
  const clock=new THREE.Clock();
  function resize(){ const w=window.innerWidth,h=window.innerHeight; renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); MINI.setSize(w,h); }
  window.addEventListener('resize',resize); window.addEventListener('orientationchange',()=>setTimeout(resize,150));

  // 폰이 버벅이면 자동으로 화질을 낮춘다
  const perf={t:0,n:0,level:SAVE.lowq||0};
  function setQuality(level){
    perf.level=level; SAVE.lowq=level; save();
    if(level>=1){ renderer.shadowMap.enabled=false; sun.castShadow=false; scene.traverse(o=>{ if(o.material){ (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true); } }); }
    if(level>=2){ renderer.setPixelRatio(1); resize(); }
    if(level>=3&&SAVE.mini){ setMini(false,true); say('부드럽게 하려고 미니어처를 껐어요','small'); }
  }
  function watchPerf(raw){
    if(S.mode!=='play'||S.paused||perf.level>=3||window.__NO_AUTOQ) return;
    perf.t+=raw; perf.n++;
    if(perf.t>=3){ const fps=perf.n/perf.t; perf.t=0; perf.n=0; if(fps<38) setQuality(perf.level+1); }
  }
  function frame(){
    requestAnimationFrame(frame);
    const raw=clock.getDelta(); watchPerf(Math.min(raw,.5));
    let dt=Math.min(.05,raw)*(window.__TIMESCALE||1);
    if(S.paused) dt=0;
    S.elapsed+=dt;
    if(S.mode==='count'){
      S.countT-=dt;
      const n=Math.ceil(S.countT-.2);
      if(n!==lastCount){ lastCount=n;
        if(n>=1&&n<=3){ ui.count.innerHTML=`<span class="n">${n}</span>`; SFX.count(); }
        else if(n<=0){ ui.count.innerHTML=`<span class="n">출발!</span>`; SFX.go(); }
      }
      if(S.countT<=0){ S.mode='play'; S.v=T.map.base*.7; tempFace('excited',1.2); say('야호~!','','#ff5f98'); setTimeout(()=>ui.count.innerHTML='',600); }
    }
    if(dt>0){
      updatePlayer(dt);
      if(S.mode==='play'){ S.runT+=dt; if(S.s>=T.goalS+3) finish(); }
      if(S.mode==='finish'){ S.finishT+=dt; if(S.finishT>2.4) showResult(); }
      if(S.mode==='title' && S.s>=T.goalS) resetRun();
      updateItems(dt);
      updatePlayerModel(dt);
      updateParticles(dt); updateFireworks(dt);
      if(S.mode==='play'||S.mode==='finish'||S.mode==='count') updateHUD();
      if(S.hintT>0){ S.hintT-=dt; if(S.hintT<=0) ui.hint.classList.remove('show'); }
    }
    updateCamera(Math.max(dt,1e-4));
    if(SAVE.mini){
      const cm=(S.mode==='title'||S.mode==='finish'||S.mode==='count')?'back':CAMS[SAVE.cam||0].id;
      let fy; if(cm==='first'){ fy=.42; MINI.band=.22; MINI.soft=.3; } else { _v.copy(player.root.position); _v.y+=.8; fy=MINI.screenY(_v,camera); MINI.band=cm==='mini'?.12:.16; MINI.soft=cm==='mini'?.34:.36; }
      MINI.strength=S.underCam?.6:1;
      MINI.render(scene,camera,fy,Math.max(dt,.016));
    } else renderer.render(scene,camera);
  }

  // 시작
  if(SAVE.lowq) setTimeout(()=>setQuality(SAVE.lowq),0);
  buildMap(0);
  renderMaps(); document.body.classList.add('titleOn');
  S.mode='title'; S.auto=true; resetRun(); S.v=T.map.base;
  showFace('normal');
  if(SAVE.muted){ $('#muteBtn').textContent='🔇'; }
  if(SAVE.mini===undefined){ SAVE.mini=true; SAVE.cam=5; save(); }
  setMini(!!SAVE.mini,true);
  resize();
  frame();
  document.addEventListener('pointerdown',()=>{ SFX.init(); SFX.resume(); if(SAVE.muted) SFX.mute(true); SFX.music(true); },{once:true});

  window.__GAME__={S,MAPS,get T(){return T;},start:startMap,goTitle,rideY,at,
    warp(s){ S.s=s; S.y=rideY(s,S.u)+(arguments[1]||0); S.vy=0; S.air=!!arguments[1]; S.water=false; S.camInit=false; for(const d of T.drops) if(d.s<s) d.warned=true; },
    set auto(v){S.auto=v;}, get face(){return player.face;}, SAVE_CAM(k){ SAVE.cam=k; S.camInit=false; }};
})();
