// 미니어처(틸트시프트) 효과: 화면 위아래를 흐리게, 가운데(주인공)만 선명하게.
// 색을 진하게 하고 가장자리를 살짝 어둡게, 사진 같은 미세한 입자를 더해 장난감 모형처럼 보이게 한다.
// 두 게임(물미끄럼, 섬 대모험)이 같이 쓴다. 사용법:
//   const mini = new MiniaturePost(renderer);
//   mini.setSize(w, h);            // 창 크기가 바뀔 때
//   mini.render(scene, camera, focusY, dt);   // focusY: 선명하게 둘 화면 높이 (0=아래, 1=위)
window.MiniaturePost = function(renderer){
  const gl2 = renderer.capabilities.isWebGL2;
  const type = gl2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const mk = (s)=> new THREE.WebGLRenderTarget(4, 4, Object.assign({type, depthBuffer:false}, s||{}));
  const rtMain = new THREE.WebGLRenderTarget(4, 4, {type, samples: gl2 ? 4 : 0});
  const rtA = mk(), rtB = mk();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false; quadScene.add(quad);
  const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  const blur = new THREE.ShaderMaterial({
    toneMapped: false, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse:{value:null}, dir:{value:new THREE.Vector2(1,0)}, texel:{value:new THREE.Vector2()},
      focusY:{value:.5}, band:{value:.12}, soft:{value:.22}, maxR:{value:2.2} },
    vertexShader: vs,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 texel;
      uniform float focusY; uniform float band; uniform float soft; uniform float maxR;
      varying vec2 vUv;
      void main(){
        float m = smoothstep(band, band + soft, abs(vUv.y - focusY));
        vec2 st = dir * texel * maxR * m;
        vec4 c = texture2D(tDiffuse, vUv) * 0.2270270270;
        c += texture2D(tDiffuse, vUv + st * 1.3846153846) * 0.3162162162;
        c += texture2D(tDiffuse, vUv - st * 1.3846153846) * 0.3162162162;
        c += texture2D(tDiffuse, vUv + st * 3.2307692308) * 0.0702702703;
        c += texture2D(tDiffuse, vUv - st * 3.2307692308) * 0.0702702703;
        gl_FragColor = c;
      }`
  });

  const comp = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tSharp:{value:null}, tBlur:{value:null}, focusY:{value:.5}, band:{value:.12}, soft:{value:.22},
      sat:{value:1.35}, vig:{value:.5}, time:{value:0}, grain:{value:.022} },
    vertexShader: vs,
    fragmentShader: `
      uniform sampler2D tSharp; uniform sampler2D tBlur;
      uniform float focusY; uniform float band; uniform float soft; uniform float sat; uniform float vig; uniform float time; uniform float grain;
      varying vec2 vUv;
      void main(){
        vec3 a = texture2D(tSharp, vUv).rgb;
        vec3 b = texture2D(tBlur, vUv).rgb;
        float m = smoothstep(band, band + soft * .85, abs(vUv.y - focusY));
        vec3 c = mix(a, b, m);
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, sat);
        vec2 d = vUv - .5; c *= 1.0 - dot(d, d) * vig;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        float n = fract(sin(dot(vUv * vec2(1931.7, 2713.3) + time, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor.rgb += (n - .5) * grain;
      }`
  });

  let fy = .5, t = 0;
  const api = {
    enabled: true,
    band: .12, soft: .22, strength: 1,
    setSize(w, h){
      const pr = renderer.getPixelRatio();
      rtMain.setSize(Math.max(4, Math.round(w * pr)), Math.max(4, Math.round(h * pr)));
      const hw = Math.max(4, Math.round(w * pr / 2)), hh = Math.max(4, Math.round(h * pr / 2));
      rtA.setSize(hw, hh); rtB.setSize(hw, hh);
      blur.uniforms.texel.value.set(1 / hw, 1 / hh);
    },
    render(scene, camera, focusY, dt){
      t += dt || .016;
      fy += ((focusY == null ? .5 : focusY) - fy) * Math.min(1, (dt || .016) * 6);
      const u = blur.uniforms;
      u.focusY.value = fy; u.band.value = api.band; u.soft.value = api.soft;
      renderer.setRenderTarget(rtMain); renderer.render(scene, camera);
      quad.material = blur;
      // 두 번 흐리게 (가로·세로) 해서 부드럽고 강하게
      const passes = [[rtMain, rtA, 1, 0, 1.0], [rtA, rtB, 0, 1, 1.0], [rtB, rtA, 1, 0, 1.7], [rtA, rtB, 0, 1, 1.7]];
      for(const [src, dst, x, y, r] of passes){
        u.tDiffuse.value = src.texture; u.dir.value.set(x, y); u.maxR.value = r * api.strength;
        renderer.setRenderTarget(dst); renderer.render(quadScene, cam);
      }
      const c = comp.uniforms;
      c.tSharp.value = rtMain.texture; c.tBlur.value = rtB.texture;
      c.focusY.value = fy; c.band.value = api.band; c.soft.value = api.soft; c.time.value = t % 100;
      quad.material = comp;
      renderer.setRenderTarget(null); renderer.render(quadScene, cam);
    },
    // 3D 위치가 화면 몇 높이에 있는지 (0=아래, 1=위)
    screenY(pos, camera){ const v = pos.clone().project(camera); return Math.min(.85, Math.max(.15, (v.y + 1) / 2)); }
  };
  return api;
};
