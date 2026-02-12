import React from "react";
import * as THREE from "three";

export default function Game(){
  const mountRef = React.useRef(null);
  const hudRef = React.useRef(null);
  const mapRef = React.useRef(null);

  React.useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // ========= State / UI helpers =========
    const ui = {
      modeTxt: () => hudRef.current?.querySelector("#modeTxt"),
      wpTxt: () => hudRef.current?.querySelector("#wpTxt"),
      wantedTxt: () => hudRef.current?.querySelector("#wantedTxt"),
      plHpFill: () => hudRef.current?.querySelector("#plHpFill"),
      plHpTxt: () => hudRef.current?.querySelector("#plHpTxt"),
      carHpFill: () => hudRef.current?.querySelector("#carHpFill"),
      carHpTxt: () => hudRef.current?.querySelector("#carHpTxt"),
      spdFill: () => hudRef.current?.querySelector("#spdFill"),
      spdTxt: () => hudRef.current?.querySelector("#spdTxt"),
      lightTxt: () => hudRef.current?.querySelector("#lightTxt"),
      audTxt: () => hudRef.current?.querySelector("#audTxt"),
    };

    const clamp = THREE.MathUtils.clamp;
    const lerp = THREE.MathUtils.lerp;
    const V3 = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
    const TAU = Math.PI*2;
    const nowMs = () => performance.now();
    const rand = (a,b)=>a+Math.random()*(b-a);
    const pick = (arr)=>arr[(Math.random()*arr.length)|0];

    function clampToCity(p){ p.x = clamp(p.x, -190, 190); p.z = clamp(p.z, -190, 190); }

    // ========= Audio (simple synth) =========
    let AC = null, master = null, engine = null;
    let audioOn = false;

    function ensureAudio(){
      if (audioOn) return;
      audioOn = true;
      ui.audTxt()?.textContent && (ui.audTxt().textContent = "ON");

      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain();
      master.gain.value = 0.15;
      master.connect(AC.destination);

      const osc = AC.createOscillator();
      osc.type = "sawtooth";
      const gain = AC.createGain();
      gain.gain.value = 0;

      const filter = AC.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1200;

      osc.connect(gain);
      gain.connect(filter);
      filter.connect(master);
      osc.start();

      engine = { osc, gain, filter };
    }

    function setEngine(throttle01, speed01){
      if (!engine || !AC) return;
      const active = throttle01 > 0.02 || speed01 > 0.05;
      const rpm = 90 + throttle01*260 + speed01*220;
      engine.osc.frequency.setTargetAtTime(rpm, AC.currentTime, 0.03);
      engine.filter.frequency.setTargetAtTime(700 + throttle01*1800 + speed01*800, AC.currentTime, 0.04);
      const vol = active ? (0.02 + throttle01*0.10 + speed01*0.06) : 0;
      engine.gain.gain.setTargetAtTime(vol, AC.currentTime, 0.06);
    }

    // ========= Scene / Renderer / Camera =========
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x050814, 60, 340);

    const renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.shadowMap.enabled = true;
    mount.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(70, mount.clientWidth/mount.clientHeight, 0.1, 1200);

    // ========= Day/Night =========
    const hemi = new THREE.HemisphereLight(0xbfd7ff, 0x0b1020, 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -240;
    sun.shadow.camera.right = 240;
    sun.shadow.camera.top = 240;
    sun.shadow.camera.bottom = -240;
    scene.add(sun);

    let dayT = 0.18;
    const DAY_SPEED = 1/220;

    const streetLamps = [];
    function addLamp(x,z){
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10,0.12,6.5,10),
        new THREE.MeshStandardMaterial({ color:0x2b2f3c, roughness:0.9 })
      );
      pole.position.set(x, 3.25, z);
      pole.castShadow = true;

      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.6,0.25,0.6),
        new THREE.MeshStandardMaterial({ color:0x202433, roughness:0.8 })
      );
      head.position.set(x, 6.2, z);
      head.castShadow = true;

      const light = new THREE.PointLight(0xfff1cf, 0, 22, 2.0);
      light.position.set(x, 6.1, z);
      scene.add(pole, head, light);
      streetLamps.push(light);
    }

    function updateDayNight(dt){
      dayT = (dayT + dt*DAY_SPEED) % 1;
      const ang = dayT * TAU;
      const y = Math.sin(ang) * 130;
      const x = Math.cos(ang) * 130;
      sun.position.set(x, y, 70);

      const isNight = (y < 8);
      const daylight = clamp((y + 35) / 90, 0, 1);

      sun.intensity = lerp(0.08, 1.20, daylight);
      hemi.intensity = lerp(0.22, 0.95, daylight);

      const sky = new THREE.Color().setHSL(0.62, 0.55, lerp(0.06, 0.18, daylight));
      renderer.setClearColor(sky, 1);

      const lampI = isNight ? 1.2 : 0.0;
      for (const L of streetLamps) L.intensity = lampI;
      ui.lightTxt()?.textContent && (ui.lightTxt().textContent = isNight ? "NIGHT" : "DAY");
      return isNight;
    }

    // ========= Procedural textures =========
    function makeCanvasTexture(drawFn, size=512){
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      drawFn(ctx, size);
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 4;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      return tex;
    }

    const texRoad = makeCanvasTexture((ctx, s)=>{
      ctx.fillStyle = "#21283a";
      ctx.fillRect(0,0,s,s);
      for(let i=0;i<14000;i++){
        const x=(Math.random()*s)|0, y=(Math.random()*s)|0;
        const a=Math.random()*0.05;
        ctx.fillStyle=`rgba(255,255,255,${a})`;
        ctx.fillRect(x,y,1,1);
      }
      ctx.strokeStyle="rgba(0,0,0,.22)";
      ctx.lineWidth=2;
      for(let i=0;i<18;i++){
        ctx.beginPath();
        let x = Math.random()*s, y = Math.random()*s;
        ctx.moveTo(x,y);
        for(let k=0;k<5;k++){
          x += rand(-70,70); y += rand(-50,50);
          ctx.lineTo(x,y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,220,.55)";
      ctx.lineWidth = 10;
      ctx.setLineDash([34, 28]);
      ctx.beginPath();
      ctx.moveTo(s/2, 0);
      ctx.lineTo(s/2, s);
      ctx.stroke();
    }, 512);
    texRoad.repeat.set(1, 7);

    const texSide = makeCanvasTexture((ctx,s)=>{
      ctx.fillStyle="#2b3246";
      ctx.fillRect(0,0,s,s);
      for(let y=0;y<s;y+=64){
        for(let x=0;x<s;x+=64){
          ctx.fillStyle = (((x+y)/64)%2===0) ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.08)";
          ctx.fillRect(x+2,y+2,60,60);
        }
      }
    }, 512);
    texSide.repeat.set(4,4);

    const texGrass = makeCanvasTexture((ctx,s)=>{
      ctx.fillStyle="#0e3d2a";
      ctx.fillRect(0,0,s,s);
      for(let i=0;i<18000;i++){
        const x=(Math.random()*s)|0, y=(Math.random()*s)|0;
        const g=110+(Math.random()*90)|0;
        ctx.fillStyle=`rgba(20,${g},60,0.10)`;
        ctx.fillRect(x,y,2,2);
      }
    }, 512);
    texGrass.repeat.set(26,26);

    const texWall = makeCanvasTexture((ctx,s)=>{
      ctx.fillStyle="#6a4b3a";
      ctx.fillRect(0,0,s,s);
      const bw=84, bh=42;
      for(let y=0;y<s;y+=bh){
        for(let x=0;x<s;x+=bw){
          const off = ((y/bh)|0)%2 ? bw/2 : 0;
          const xx = (x+off)%s;
          ctx.fillStyle = "rgba(255,255,255,.05)";
          ctx.fillRect(xx+4,y+4,bw-10,bh-10);
        }
      }
      for(let i=0;i<5000;i++){
        const x=(Math.random()*s)|0, y=(Math.random()*s)|0;
        ctx.fillStyle=`rgba(0,0,0,${Math.random()*0.10})`;
        ctx.fillRect(x,y,2,2);
      }
      ctx.fillStyle="rgba(30,50,90,.55)";
      for(let i=0;i<70;i++){
        const x=(Math.random()*s)|0;
        const y=(Math.random()*s)|0;
        ctx.fillRect(x,y,26,16);
      }
    }, 512);

    // ========= World =========
    const obstacles = [];
    const dynamicCars = [];
    const npcs = [];
    const trafficLights = [];
    const cops = [];

    const matGrass = new THREE.MeshStandardMaterial({ map: texGrass, roughness:1, metalness:0 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(940, 940), matGrass);
    ground.rotation.x = -Math.PI/2;
    ground.receiveShadow = true;
    scene.add(ground);

    const matRoad = new THREE.MeshStandardMaterial({ map: texRoad, roughness:0.96, metalness:0.06 });
    const matSide = new THREE.MeshStandardMaterial({ map: texSide, roughness:0.95, metalness:0.03 });

    function addObstacleFromMesh(mesh){
      mesh.updateMatrixWorld(true);
      obstacles.push(new THREE.Box3().setFromObject(mesh));
    }

    function addRoadStrip(x,z,w,h){
      const road = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, h), matRoad);
      road.position.set(x, 0.11, z);
      road.receiveShadow = true;
      scene.add(road);

      const side = new THREE.Mesh(new THREE.BoxGeometry(w+3.0, 0.26, h+3.0), matSide);
      side.position.set(x, 0.13, z);
      side.receiveShadow = true;
      scene.add(side);
    }

    addRoadStrip(0,0, 24, 360);
    addRoadStrip(0,0, 360, 24);
    addRoadStrip(-80,0, 16, 340);
    addRoadStrip( 80,0, 16, 340);
    addRoadStrip(0,-90, 340, 16);
    addRoadStrip(0, 90, 340, 16);

    for(let z=-160; z<=160; z+=32){ addLamp(12,z); addLamp(-12,z); }
    for(let x=-160; x<=160; x+=32){ addLamp(x,12); addLamp(x,-12); }

    // houses
    const matHouse = new THREE.MeshStandardMaterial({ map: texWall, roughness:0.9, metalness:0.05 });
    function makeHouse(x,z,w,d,h){
      const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), matHouse);
      m.position.set(x, h/2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      addObstacleFromMesh(m);
    }

    for(let i=0;i<80;i++){
      let x = (Math.random()<0.5?-1:1) * rand(30, 180);
      let z = (Math.random()<0.5?-1:1) * rand(30, 180);
      const roadBands = [
        Math.abs(x) < 16,
        Math.abs(z) < 16,
        Math.abs(x+80) < 10, Math.abs(x-80) < 10,
        Math.abs(z+90) < 10, Math.abs(z-90) < 10,
      ];
      if (roadBands.some(Boolean)) { i--; continue; }
      makeHouse(x,z, rand(10,24), rand(10,24), rand(8,30));
    }

    // ========= Traffic light (center junction) =========
    function makeTrafficLight(pos){
      const g = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10,0.12,6.2,10),
        new THREE.MeshStandardMaterial({ color:0x2b2f3c, roughness:0.95 })
      );
      pole.position.y = 3.1;

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.75,2.0,0.65),
        new THREE.MeshStandardMaterial({ color:0x0d0f18, roughness:0.85 })
      );
      box.position.y = 5.0;

      const mkLamp = (y, color)=>{
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 14, 14),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.05, roughness:0.5 })
        );
        m.position.set(0, y, 0.35);
        return m;
      };
      const red = mkLamp(5.55, 0xff2d2d);
      const yel = mkLamp(5.00, 0xffcf3a);
      const grn = mkLamp(4.45, 0x2cff7f);

      g.add(pole, box, red, yel, grn);
      g.position.copy(pos);
      scene.add(g);

      const tl = { mesh:g, red, yel, grn, state:0 };
      trafficLights.push(tl);
      return tl;
    }

    function setTLState(tl, s){
      tl.state = s;
      tl.red.material.emissiveIntensity = (s===0)? 1.6 : 0.05;
      tl.yel.material.emissiveIntensity = (s===1)? 1.2 : 0.05;
      tl.grn.material.emissiveIntensity = (s===2)? 1.4 : 0.05;
    }

    // 0,1 NS ; 2,3 EW
    makeTrafficLight(V3( 8,0, 8));
    makeTrafficLight(V3(-8,0,-8));
    makeTrafficLight(V3( 8,0,-8));
    makeTrafficLight(V3(-8,0, 8));

    let junctionPhase = 0, junctionT = 0;
    function updateJunction(dt){
      junctionT += dt;
      if (junctionPhase===0 && junctionT>10){ junctionPhase=1; junctionT=0; }
      else if (junctionPhase===1 && junctionT>2){ junctionPhase=2; junctionT=0; }
      else if (junctionPhase===2 && junctionT>10){ junctionPhase=3; junctionT=0; }
      else if (junctionPhase===3 && junctionT>2){ junctionPhase=0; junctionT=0; }

      const nsState = (junctionPhase===0)?2 : (junctionPhase===1)?1 : 0;
      const ewState = (junctionPhase===2)?2 : (junctionPhase===3)?1 : 0;

      for(let i=0;i<trafficLights.length;i++){
        const isNS = (i===0 || i===1);
        setTLState(trafficLights[i], isNS ? nsState : ewState);
      }
    }

    function getJunctionStateForCar(car){
      const fwd = V3(0,0,-1).applyAxisAngle(V3(0,1,0), car.yaw);
      const ns = Math.abs(fwd.z) > Math.abs(fwd.x);
      const nsState = trafficLights[0].state;
      const ewState = trafficLights[2].state;
      return ns ? nsState : ewState;
    }

    // ========= Player + NPC models =========
    function makeBlockHuman(opts={}){
      const {
        shirt=0x7fb3ff,
        pants=0x25324a,
        skin=0xffd2b1,
        female=false,
        fat=0.0,
      } = opts;

      const g = new THREE.Group();
      const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness:0.85, metalness:0 });
      const shirtMat= new THREE.MeshStandardMaterial({ color: shirt, roughness:0.75, metalness:0.05 });
      const pantsMat= new THREE.MeshStandardMaterial({ color: pants, roughness:0.9, metalness:0.05 });

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.48,0.48,0.48), skinMat);
      head.position.set(0,1.68,0);
      head.castShadow = true;

      const chestW = female ? 0.64 : 0.62;
      const chestD = female ? 0.40 : 0.36;
      const bellyW = lerp(0.64, 0.90, fat);
      const bellyD = lerp(0.38, 0.55, fat);

      const torso = new THREE.Mesh(new THREE.BoxGeometry(chestW,0.70,chestD), shirtMat);
      torso.position.set(0,1.22,0); torso.castShadow = true;

      const belly = new THREE.Mesh(new THREE.BoxGeometry(bellyW,0.46,bellyD), shirtMat);
      belly.position.set(0,0.86,0); belly.castShadow = true;

      const armGeo = new THREE.BoxGeometry(0.18,0.62,0.18);
      const legGeo = new THREE.BoxGeometry(0.20,0.70,0.22);

      const armL = new THREE.Mesh(armGeo, skinMat); armL.position.set(-0.42,1.15,0); armL.castShadow=true;
      const armR = new THREE.Mesh(armGeo, skinMat); armR.position.set( 0.42,1.15,0); armR.castShadow=true;

      const legL = new THREE.Mesh(legGeo, pantsMat); legL.position.set(-0.17,0.35,0); legL.castShadow=true;
      const legR = new THREE.Mesh(legGeo, pantsMat); legR.position.set( 0.17,0.35,0); legR.castShadow=true;

      const hairMat = new THREE.MeshStandardMaterial({ color: female ? 0x1a1020 : 0x0d0b0d, roughness:0.9 });
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.50,0.18,0.50), hairMat);
      hair.position.set(0,1.88,0);
      hair.castShadow = true;

      g.add(head, hair, torso, belly, armL, armR, legL, legR);

      return { g, parts:{head, armL, armR, legL, legR} };
    }

    const player = makeBlockHuman({ shirt:0x8bd2ff, female:false, fat:0.08 });
    scene.add(player.g);
    player.g.position.set(6,0,46);
    let playerYaw = Math.PI;
    let playerHp = 100;
    let playerJumpT = 0;
    let onFoot = true;

    // ========= Cars =========
    function carPaintMaterial(color){
      return new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.85,
        roughness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.14
      });
    }
    function glassMaterial(){
      return new THREE.MeshPhysicalMaterial({
        color: 0x1c2a40,
        metalness: 0.05,
        roughness: 0.05,
        transmission: 0.65,
        transparent: true
      });
    }
    function tireMaterial(){
      return new THREE.MeshStandardMaterial({ color: 0x0d1020, roughness:0.95, metalness:0.05 });
    }

    function styleNameFromIndex(i){ return i===0?"SEDAN":(i===1?"SUV":"SPORT"); }

    function makeCarModel(style, color=0x9bd0ff){
      const car = new THREE.Group();
      const bodyMat = carPaintMaterial(color);
      const cabinMat= glassMaterial();

      let width=2.3, height=1.0, length=4.4;
      let cabinH=0.86, cabinL=2.1, cabinZ=-0.20;
      if (style==="SUV"){ width=2.5; height=1.25; length=4.9; cabinH=0.95; cabinL=2.3; cabinZ=-0.25; }
      if (style==="SPORT"){ width=2.2; height=0.88; length=4.1; cabinH=0.75; cabinL=1.95; cabinZ=-0.10; }

      const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), bodyMat);
      body.position.y = 0.78 + (height-1.0)*0.2;
      body.castShadow = true; body.receiveShadow = true;

      const bumperF = new THREE.Mesh(new THREE.BoxGeometry(width*0.96, height*0.55, 0.55), bodyMat);
      bumperF.position.set(0, body.position.y-0.12, length*0.5 - 0.25);
      bumperF.castShadow = true;

      const bumperB = new THREE.Mesh(new THREE.BoxGeometry(width*0.96, height*0.55, 0.55), bodyMat);
      bumperB.position.set(0, body.position.y-0.12, -length*0.5 + 0.25);
      bumperB.castShadow = true;

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(width*0.90, cabinH, cabinL), cabinMat);
      cabin.position.set(0, 1.32 + (height-1.0)*0.2, cabinZ);
      cabin.castShadow = true;

      const grille = new THREE.Mesh(
        new THREE.BoxGeometry(width*0.55, height*0.32, 0.10),
        new THREE.MeshStandardMaterial({ color:0x10131e, roughness:0.7, metalness:0.25 })
      );
      grille.position.set(0, body.position.y-0.08, length*0.5 - 0.48);
      grille.castShadow = true;

      // doors
      const doorGeo = new THREE.BoxGeometry(0.08, 0.82 + (height-1.0)*0.2, 1.6);
      const doorL = new THREE.Mesh(doorGeo, carPaintMaterial(color));
      const doorR = new THREE.Mesh(doorGeo, carPaintMaterial(color));
      doorL.position.set(-width*0.5, 0.92 + (height-1.0)*0.1, -0.15);
      doorR.position.set( width*0.5, 0.92 + (height-1.0)*0.1, -0.15);
      doorL.castShadow = true; doorR.castShadow = true;
      const pivotL = new THREE.Group(); pivotL.position.copy(doorL.position); doorL.position.set(0,0,0); pivotL.add(doorL);
      const pivotR = new THREE.Group(); pivotR.position.copy(doorR.position); doorR.position.set(0,0,0); pivotR.add(doorR);

      // wheels
      const wheelMat = tireMaterial();
      const wheelGeo = new THREE.CylinderGeometry(0.46,0.46,0.35,16);
      const ax = width*0.46;
      const zz = length*0.35;
      function wheel(x,z){
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI/2;
        w.position.set(x,0.46,z);
        w.castShadow = true;
        return w;
      }
      const wFL = wheel(-ax,  zz);
      const wFR = wheel( ax,  zz);
      const wBL = wheel(-ax, -zz);
      const wBR = wheel( ax, -zz);

      // headlight mesh + spotlights (spotlights will be enabled only for player car for performance)
      const headMat = new THREE.MeshStandardMaterial({ color:0xe8f1ff, emissive:0xe8f1ff, emissiveIntensity:0.0, roughness:0.2, metalness:0.2 });
      const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.38,0.18,0.08), headMat);
      const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.38,0.18,0.08), headMat);
      hlL.position.set(-width*0.28, body.position.y+0.05, length*0.5 - 0.45);
      hlR.position.set( width*0.28, body.position.y+0.05, length*0.5 - 0.45);
      hlL.castShadow = true; hlR.castShadow = true;

      const lowL = new THREE.SpotLight(0xfff1d0, 0, 80, Math.PI/11, 0.55, 1.6);
      const lowR = new THREE.SpotLight(0xfff1d0, 0, 80, Math.PI/11, 0.55, 1.6);
      lowL.position.set(-width*0.28, body.position.y+0.08, length*0.5 - 0.40);
      lowR.position.set( width*0.28, body.position.y+0.08, length*0.5 - 0.40);
      lowL.target.position.set(-width*0.28, 0.6, 16);
      lowR.target.position.set( width*0.28, 0.6, 16);

      const highL = new THREE.SpotLight(0xffffff, 0, 140, Math.PI/14, 0.35, 1.3);
      const highR = new THREE.SpotLight(0xffffff, 0, 140, Math.PI/14, 0.35, 1.3);
      highL.position.set(-width*0.28, body.position.y+0.10, length*0.5 - 0.38);
      highR.position.set( width*0.28, body.position.y+0.10, length*0.5 - 0.38);
      highL.target.position.set(-width*0.28, 0.6, 28);
      highR.target.position.set( width*0.28, 0.6, 28);

      car.add(lowL, lowR, highL, highR, lowL.target, lowR.target, highL.target, highR.target);

      const tailMat = new THREE.MeshStandardMaterial({ color:0xff2d2d, emissive:0xff2d2d, emissiveIntensity:0.0, roughness:0.5, metalness:0.2 });
      const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.08), tailMat);
      const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 0.08), tailMat);
      tailL.position.set(-width*0.28, body.position.y+0.05, -length*0.5 + 0.45);
      tailR.position.set( width*0.28, body.position.y+0.05, -length*0.5 + 0.45);
      tailL.castShadow = true; tailR.castShadow = true;

      car.add(body, bumperF, bumperB, cabin, grille, pivotL, pivotR, wFL,wFR,wBL,wBR, hlL, hlR, tailL, tailR);

      return { root: car, wFL,wFR,wBL,wBR, pivotL,pivotR, lowL,lowR,highL,highR, headMat, tailMat, style };
    }

    function makeCarEntity(pos, yaw, color, withDriver=true, style=null){
      const st = style || styleNameFromIndex((Math.random()*3)|0);
      const model = makeCarModel(st, color);
      scene.add(model.root);
      model.root.position.copy(pos);
      model.root.rotation.y = yaw;

      const driver = withDriver ? makeBlockHuman({
        shirt: pick([0xffb36b,0x7fb3ff,0x9dffb3,0xff7fb0,0xb9a6ff]),
        female: Math.random()<0.45,
        fat: Math.random()<0.25 ? rand(0.45,0.9) : rand(0.0,0.25),
        pants: pick([0x24314a,0x1f263a,0x2c2f42]),
        skin: pick([0xffd2b1,0xf4c8a3,0xe9bfa0,0xd9a67f])
      }).g : null;

      if (driver){
        scene.add(driver);
        driver.position.copy(pos);
        driver.visible = false;
      }

      const car = {
        model,
        pos: model.root.position,
        yaw,
        vel: V3(0,0,0),
        hp: 100,
        occupied: !!withDriver,
        driver,
        door: { open:0, target:0 },
        lights: { low:false, high:false },
        ai: { enabled: withDriver, lane: Math.random()<0.5?"H":"V", dir: Math.random()<0.5?1:-1 },
        isPolice: false,
      };

      dynamicCars.push(car);
      return car;
    }

    // ========= Spawn cars =========
    const colors = [0x9bd0ff,0xffb36b,0x9dffb3,0xb9a6ff,0xff7fb0,0xd8d8d8];
    for(let i=0;i<6;i++){
      const lane = Math.random()<0.5?"H":"V";
      const dir = Math.random()<0.5?1:-1;
      const p = V3(0,0,0);
      if (lane==="V"){
        p.x = pick([-6,6,-86,-74,74,86]);
        p.z = rand(-150,150);
      } else {
        p.z = pick([-6,6,-96,-84,84,96]);
        p.x = rand(-150,150);
      }
      clampToCity(p);
      const yaw = lane==="V" ? (dir===1?Math.PI:0) : (dir===1? -Math.PI/2 : Math.PI/2);
      const car = makeCarEntity(p, yaw, colors[i%colors.length], true);
      car.ai.lane = lane; car.ai.dir = dir;
    }

    const playerCar = makeCarEntity(V3(0,0,34), 0, 0x7fb3ff, false, "SEDAN");

    // ========= NPCs =========
    const npcGroup = new THREE.Group();
    scene.add(npcGroup);

    function randomSidewalkPoint(){
      const bands = [
        {x: 0, zMin:-160, zMax:160, w: 24},
        {z: 0, xMin:-160, xMax:160, w: 24},
        {x: -80, zMin:-160, zMax:160, w: 16},
        {x:  80, zMin:-160, zMax:160, w: 16},
        {z: -90, xMin:-160, xMax:160, w: 16},
        {z:  90, xMin:-160, xMax:160, w: 16},
      ];
      const b = pick(bands);
      let x=0,z=0;
      if ("x" in b){
        x = b.x + (Math.random()<0.5 ? -(b.w/2+3.2) : (b.w/2+3.2));
        z = (b.zMin + Math.random()*(b.zMax-b.zMin));
      } else {
        z = b.z + (Math.random()<0.5 ? -(b.w/2+3.2) : (b.w/2+3.2));
        x = (b.xMin + Math.random()*(b.xMax-b.xMin));
      }
      return V3(x,0,z);
    }

    function spawnNPC(mode="WALK"){
      const female = Math.random()<0.45;
      const fat = Math.random()<0.22 ? rand(0.45,0.95) : rand(0.0,0.25);
      const npc = makeBlockHuman({
        shirt: pick([0x7fb3ff, 0x9dffb3, 0xffb36b, 0xff7fb0, 0xb9a6ff]),
        pants: pick([0x24314a,0x1f263a,0x2c2f42]),
        skin: pick([0xffd2b1,0xf4c8a3,0xe9bfa0,0xd9a67f]),
        female, fat
      });
      npcGroup.add(npc.g);
      npc.g.position.copy(randomSidewalkPoint());
      npc.g.rotation.y = Math.random()*TAU;

      const baseSpeed = (mode==="RUN") ? rand(3.0,4.8) : rand(1.2,2.1);

      npcs.push({
        mesh: npc.g,
        parts: npc.parts,
        hp: 100,
        alive: true,
        downT: 0,
        dir: V3(1,0,0).applyAxisAngle(V3(0,1,0), rand(-Math.PI,Math.PI)).normalize(),
        speed: baseSpeed,
        turnT: 0,
        walkT: Math.random()*10,
        box: new THREE.Box3(),
        mode,
        chatBuddy: null,
        chatT: 0
      });
    }

    for(let i=0;i<12;i++) spawnNPC("WALK");
    for(let i=0;i<4;i++) spawnNPC("RUN");
    for(let i=0;i<4;i++){ spawnNPC("CHAT"); spawnNPC("CHAT"); }

    const chatters = npcs.filter(n=>n.mode==="CHAT");
    for(let i=0;i<chatters.length;i+=2){
      const a = chatters[i], b = chatters[i+1];
      if (!b) break;
      const p = randomSidewalkPoint();
      a.mesh.position.copy(p);
      b.mesh.position.copy(p.clone().add(V3(1.2,0,0.6)));
      a.chatBuddy = b; b.chatBuddy = a;
      a.chatT = rand(2,6); b.chatT = a.chatT;
      a.mesh.lookAt(b.mesh.position.x, 0, b.mesh.position.z);
      b.mesh.lookAt(a.mesh.position.x, 0, a.mesh.position.z);
    }

    function updateNPCBox(n){
      n.box.setFromCenterAndSize(
        new THREE.Vector3(n.mesh.position.x, 0.95, n.mesh.position.z),
        new THREE.Vector3(0.9, 1.9, 0.9)
      );
    }

    function intersectsAnyObstacle(box){
      for (const b of obstacles){
        if (b.distanceToPoint(new THREE.Vector3(box.min.x, 1, box.min.z)) > 8) continue;
        if (box.intersectsBox(b)) return true;
      }
      return false;
    }

    // ========= Player movement =========
    let controlledCar = null;
    let wanted = 0;
    let lastCrime = 0;
    let weapon = "HAND";
    ui.wpTxt()?.textContent && (ui.wpTxt().textContent = "Hand");

    function addWanted(n){
      wanted = clamp(wanted + n, 0, 5);
      ui.wantedTxt()?.textContent && (ui.wantedTxt().textContent = String(wanted));
      lastCrime = nowMs();
    }

    function updateWantedDecay(){
      const quiet = nowMs() - lastCrime;
      if (wanted > 0 && quiet > 22000){
        const steps = Math.floor((quiet - 22000) / 12000);
        if (steps > 0){
          wanted = Math.max(0, wanted - steps);
          ui.wantedTxt()?.textContent && (ui.wantedTxt().textContent = String(wanted));
          lastCrime = nowMs() - 22000;
        }
      }
    }

    const keys = new Set();
    let bigMap = false;
    const onKeyDown = (e)=>{
      keys.add(e.code);
      if (e.code==="Digit1"){ weapon="KNIFE"; ui.wpTxt()?.textContent && (ui.wpTxt().textContent="Knife"); }
      if (e.code==="Digit2"){ weapon="PISTOL"; ui.wpTxt()?.textContent && (ui.wpTxt().textContent="Pistol"); }
      if (e.code==="Digit3"){ weapon="HAND"; ui.wpTxt()?.textContent && (ui.wpTxt().textContent="Hand"); }
      if (e.code==="KeyF") interactF();
      if (e.code==="KeyL") toggleLowBeam();
      if (e.code==="KeyK") toggleHighBeam();
      if (e.code==="KeyM") bigMap = !bigMap;
    };
    const onKeyUp = (e)=> keys.delete(e.code);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    function inputForward(){ return keys.has("KeyW")||keys.has("ArrowUp") ? 1 : 0; }
    function inputBackward(){ return keys.has("KeyS")||keys.has("ArrowDown") ? 1 : 0; }
    function inputLeft(){ return keys.has("KeyA")||keys.has("ArrowLeft") ? 1 : 0; }
    function inputRight(){ return keys.has("KeyD")||keys.has("ArrowRight") ? 1 : 0; }

    // mouse camera
    let dragging=false, lastMx=0, lastMy=0;
    let camYaw=0.0, camPitch=0.25;

    const onContext = (e)=>e.preventDefault();
    const onMouseDown = (e)=>{
      ensureAudio();
      if (e.button===0){ dragging=true; lastMx=e.clientX; lastMy=e.clientY; }
      if (e.button===2){ doAttack(); }
    };
    const onMouseUp = (e)=>{ if (e.button===0) dragging=false; };
    const onMouseMove = (e)=>{
      if (!dragging) return;
      const dx = e.clientX-lastMx, dy=e.clientY-lastMy;
      lastMx=e.clientX; lastMy=e.clientY;
      camYaw -= dx*0.0055;
      camPitch -= dy*0.0045;
      camPitch = clamp(camPitch, -0.2, 0.85);
    };

    window.addEventListener("contextmenu", onContext);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("mousemove", onMouseMove);

    // ========= Interaction =========
    function nearestCarToPlayer(maxDist=3.6){
      let best=null, bestD=maxDist;
      for (const car of dynamicCars){
        const d = car.pos.distanceTo(player.g.position);
        if (d<bestD){ bestD=d; best=car; }
      }
      return best;
    }

    function interactF(){
      if (controlledCar){
        controlledCar.door.target = 1;
        setTimeout(()=>{ controlledCar.door.target = 0; }, 450);

        const side = V3(2.5,0,1.2).applyAxisAngle(V3(0,1,0), controlledCar.yaw);
        player.g.position.copy(controlledCar.pos).add(side);
        playerYaw = controlledCar.yaw + Math.PI/2;
        player.g.rotation.y = playerYaw;
        onFoot = true;
        controlledCar.occupied = false;
        controlledCar = null;
        ui.modeTxt()?.textContent && (ui.modeTxt().textContent="FOOT");
        setEngine(0,0);
        return;
      }

      const car = nearestCarToPlayer();
      if (!car) return;

      car.door.target = 1;

      if (car.occupied && car.driver){
        car.occupied = false;
        car.ai.enabled = false;
        car.driver.visible = true;
        car.driver.position.copy(car.pos).add(V3(-2.6,0,1.2).applyAxisAngle(V3(0,1,0), car.yaw));
        car.driver.rotation.y = car.yaw - Math.PI/2;
        addWanted(1);
      }

      setTimeout(()=>{
        car.door.target = 0;
        onFoot = false;
        controlledCar = car;
        ui.modeTxt()?.textContent && (ui.modeTxt().textContent="CAR");
        player.g.position.copy(car.pos).add(V3(0,-60,0));
      }, 260);
    }

    // ========= Lights (perf: spotlights ONLY on player car) =========
    let lastIsNight = false;

    function applyLights(car, isNight){
      const isPlayerCar = (car === controlledCar);
      const onLow = car.lights.low;
      const onHigh = car.lights.high;
      const nightBoost = isNight ? 1.35 : 0.45;

      car.model.lowL.intensity  = (isPlayerCar && onLow)  ? 2.4*nightBoost : 0.0;
      car.model.lowR.intensity  = (isPlayerCar && onLow)  ? 2.4*nightBoost : 0.0;
      car.model.highL.intensity = (isPlayerCar && onHigh) ? 3.8*nightBoost : 0.0;
      car.model.highR.intensity = (isPlayerCar && onHigh) ? 3.8*nightBoost : 0.0;

      car.model.headMat.emissiveIntensity = (onLow||onHigh) ? (isNight?0.85:0.25) : 0.0;
      car.model.tailMat.emissiveIntensity = (onLow||onHigh) ? (isNight?0.55:0.10) : 0.0;
    }
    function toggleLowBeam(){
      const car = controlledCar; if (!car) return;
      car.lights.low = !car.lights.low;
      if (!car.lights.low) car.lights.high = false;
      applyLights(car, lastIsNight);
    }
    function toggleHighBeam(){
      const car = controlledCar; if (!car) return;
      car.lights.high = !car.lights.high;
      if (car.lights.high) car.lights.low = true;
      applyLights(car, lastIsNight);
    }

    // ========= Car physics + AI obey traffic lights =========
    function updateCarDoors(car, dt){
      car.door.open = lerp(car.door.open, car.door.target, 1 - Math.pow(0.001, dt));
      const a = car.door.open * 1.05;
      car.model.pivotL.rotation.y =  a;
      car.model.pivotR.rotation.y = -a;
    }
    function updateCarWheels(car, dt){
      const spd = car.vel.length();
      const spin = spd * dt * 2.2;
      car.model.wFL.rotation.x += spin;
      car.model.wFR.rotation.x += spin;
      car.model.wBL.rotation.x += spin;
      car.model.wBR.rotation.x += spin;
    }

    function carCollidesObstacles(nextPos){
      const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(nextPos.x, 0.9, nextPos.z),
        new THREE.Vector3(2.7, 1.6, 5.4)
      );
      for (const b of obstacles){
        if (b.distanceToPoint(new THREE.Vector3(box.min.x, 1, box.min.z)) > 10) continue;
        if (box.intersectsBox(b)) return true;
      }
      return false;
    }

    function nearJunction(p){ return (Math.abs(p.x)<18 && Math.abs(p.z)<18); }

    function updateCarEntity(car, dt, isNight){
      const playerDrivingThis = (controlledCar === car);
      let throttle=0, steer=0;

      if (playerDrivingThis){
        throttle = inputForward() - inputBackward();
        steer = (inputLeft() - inputRight());
      } else if (car.ai.enabled){
        const lane = car.ai.lane;
        const dir = car.ai.dir;
        const desiredYaw = lane==="V" ? (dir===1?Math.PI:0) : (dir===1? -Math.PI/2 : Math.PI/2);
        let dy = desiredYaw - car.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        steer = clamp(dy*1.8, -1, 1);
        throttle = 0.62;

        if (lane==="V"){
          const lanes = [-6,6,-86,-74,74,86];
          lanes.sort((a,b)=>Math.abs(a-car.pos.x)-Math.abs(b-car.pos.x));
          car.pos.x = lerp(car.pos.x, lanes[0], 1 - Math.pow(0.001, dt));
        } else {
          const lanes = [-6,6,-96,-84,84,96];
          lanes.sort((a,b)=>Math.abs(a-car.pos.z)-Math.abs(b-car.pos.z));
          car.pos.z = lerp(car.pos.z, lanes[0], 1 - Math.pow(0.001, dt));
        }

        if (Math.abs(car.pos.x)>175 || Math.abs(car.pos.z)>175) car.ai.dir *= -1;

        if (nearJunction(car.pos)){
          const state = getJunctionStateForCar(car);
          if (state===0){
            throttle=0.0;
            car.vel.multiplyScalar(Math.max(0, 1 - 5.0*dt));
          } else if (state===1){
            throttle=0.25;
          }
        }
      }

      const accel=24;
      const maxSpeed = playerDrivingThis ? 34 : 24;
      const steerRate=2.2;

      const forwardDir = V3(0,0,-1).applyAxisAngle(V3(0,1,0), car.yaw);
      if (throttle !== 0) car.vel.addScaledVector(forwardDir, throttle*accel*dt);

      const drag = playerDrivingThis ? 2.2 : 3.0;
      car.vel.multiplyScalar(Math.max(0, 1 - drag*dt));

      const spd = car.vel.length();
      if (spd>maxSpeed) car.vel.multiplyScalar(maxSpeed/spd);

      const steerStrength = clamp(spd/12, 0, 1);
      car.yaw += steer*steerRate*steerStrength*dt;
      car.model.root.rotation.y = car.yaw;

      const next = car.pos.clone().addScaledVector(car.vel, dt);
      clampToCity(next);

      if (!carCollidesObstacles(next)){
        car.pos.copy(next);
      } else {
        car.pos.addScaledVector(car.vel, -dt*1.6);
        car.vel.multiplyScalar(-0.25);
        car.hp = Math.max(0, car.hp - Math.min(10, spd*0.8)*dt*8);
      }

      updateCarWheels(car, dt);
      updateCarDoors(car, dt);

      // AI lights
      if (!playerDrivingThis){
        car.lights.low = isNight;
        car.lights.high = false;
      }
      applyLights(car, isNight);

      return { spd, throttle: clamp(Math.abs(throttle),0,1) };
    }

    // ========= Foot movement =========
    function updateFoot(dt, elapsed){
      const turnSpeed = 2.6;
      playerYaw += (inputLeft() - inputRight()) * turnSpeed * dt;
      player.g.rotation.y = playerYaw;

      const move = (inputForward() - inputBackward());
      const speed = 3.7;

      if (move !== 0){
        const dir = V3(0,0,-1).applyAxisAngle(V3(0,1,0), playerYaw);
        const next = player.g.position.clone().addScaledVector(dir, move*speed*dt);
        clampToCity(next);

        const testBox = new THREE.Box3().setFromCenterAndSize(
          new THREE.Vector3(next.x,0.95,next.z),
          new THREE.Vector3(0.95,1.9,0.95)
        );
        if (!intersectsAnyObstacle(testBox)) player.g.position.copy(next);
      }

      const jump = keys.has("Space");
      if (jump) playerJumpT = Math.min(1, playerJumpT + dt*3);
      else      playerJumpT = Math.max(0, playerJumpT - dt*4);
      player.g.position.y = playerJumpT * 0.35;

      const moving = (move !== 0);
      const swing = moving ? Math.sin(elapsed*10) * 0.45 : Math.sin(elapsed*2) * 0.05;
      player.parts.armL.rotation.x = swing;
      player.parts.armR.rotation.x = -swing;
      player.parts.legL.rotation.x = -swing;
      player.parts.legR.rotation.x = swing;
      player.parts.head.position.y = 1.68 + Math.sin(playerJumpT*Math.PI)*0.10;
    }

    // ========= NPC update =========
    function updateNPCs(dt){
      for (const n of npcs){
        if (!n.alive){
          n.downT -= dt;
          n.mesh.position.y = 0;
          if (n.downT <= 0){
            n.alive = true;
            n.hp = 100;
            n.mesh.rotation.x = 0;
            n.mesh.position.copy(randomSidewalkPoint());
            n.mesh.rotation.y = Math.random()*TAU;
          }
          continue;
        }

        if (n.mode==="CHAT"){
          n.chatT -= dt;
          const t = performance.now()*0.001;
          n.parts.armL.rotation.x = Math.sin(t*2.8)*0.18;
          n.parts.armR.rotation.x = -Math.sin(t*2.2)*0.14;
          if (n.chatBuddy) n.mesh.lookAt(n.chatBuddy.mesh.position.x, 0, n.chatBuddy.mesh.position.z);
          if (n.chatT<=0){
            if (Math.random()<0.25){
              n.mode="WALK";
              n.speed=rand(1.2,2.1);
              n.dir = V3(1,0,0).applyAxisAngle(V3(0,1,0), rand(-Math.PI,Math.PI)).normalize();
            } else n.chatT=rand(2,6);
          }
          continue;
        }

        const nearCenter = (Math.abs(n.mesh.position.x)<18 && Math.abs(n.mesh.position.z)<18);
        if (nearCenter){
          const nsGreen = (trafficLights[0].state===2);
          const wantsNS = Math.abs(n.dir.z) > Math.abs(n.dir.x);
          if (wantsNS && !nsGreen) continue;
        }

        n.turnT -= dt;
        if (n.turnT<=0){
          n.turnT = 0.7 + Math.random()*1.8;
          const ang = (Math.random()-0.5)*1.6;
          n.dir.applyAxisAngle(V3(0,1,0), ang).normalize();
        }

        n.walkT += dt*(n.speed*2.0);
        const swing = Math.sin(n.walkT*3.2)*0.40;
        n.parts.armL.rotation.x = swing;
        n.parts.armR.rotation.x = -swing;
        n.parts.legL.rotation.x = -swing;
        n.parts.legR.rotation.x = swing;

        const next = n.mesh.position.clone().addScaledVector(n.dir, n.speed*dt);
        clampToCity(next);

        const testBox = new THREE.Box3().setFromCenterAndSize(
          new THREE.Vector3(next.x,0.95,next.z),
          new THREE.Vector3(0.9,1.9,0.9)
        );
        if (!intersectsAnyObstacle(testBox)) n.mesh.position.copy(next);
        else n.dir.applyAxisAngle(V3(0,1,0), (Math.random()<0.5?-1:1)*1.2).normalize();

        const yaw = Math.atan2(n.dir.x, n.dir.z);
        n.mesh.rotation.y = yaw;
      }
    }

    // ========= Attack =========
    const ray = new THREE.Raycaster();
    const bullets = [];
    const bulletGeo = new THREE.SphereGeometry(0.08, 10, 10);
    const bulletMat = new THREE.MeshStandardMaterial({ color: 0xfff3b0, roughness:0.6, metalness:0.2 });

    function killNPC(n){
      n.alive=false;
      n.downT=4+Math.random()*3;
      n.mesh.rotation.x=Math.PI/2;
      addWanted(2);
    }

    function doAttack(){
      if (!onFoot) return;
      if (weapon==="PISTOL"){
        const origin = player.g.position.clone().add(V3(0,1.2,0));
        const dir = new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion).normalize();
        ray.set(origin, dir);

        let hit=null, best=999;
        for (const n of npcs){
          if (!n.alive) continue;
          const along = dir.dot(n.mesh.position.clone().sub(origin));
          if (along<=0) continue;
          const d = ray.ray.distanceToPoint(n.mesh.position.clone().add(V3(0,1.0,0)));
          if (d<0.6 && along<best){ best=along; hit=n; }
        }

        const b = new THREE.Mesh(bulletGeo, bulletMat);
        b.position.copy(origin).addScaledVector(dir, 0.6);
        scene.add(b);
        bullets.push({ mesh:b, vel:dir.clone().multiplyScalar(60), life:0.35 });

        addWanted(1);
        if (hit){
          hit.hp = Math.max(0, hit.hp-80);
          if (hit.hp<=0) killNPC(hit);
        }
      } else {
        let bestD = (weapon==="KNIFE") ? 2.0 : 1.7;
        let target=null;
        for (const n of npcs){
          if (!n.alive) continue;
          const d = n.mesh.position.distanceTo(player.g.position);
          if (d<bestD){ bestD=d; target=n; }
        }
        if (target){
          target.hp = Math.max(0, target.hp - (weapon==="KNIFE"?60:35));
          addWanted(1);
          if (target.hp<=0) killNPC(target);
        }
      }
    }

    function updateBullets(dt){
      for (let i=bullets.length-1;i>=0;i--){
        const bl = bullets[i];
        bl.life -= dt;
        bl.mesh.position.addScaledVector(bl.vel, dt);
        if (bl.life<=0){
          scene.remove(bl.mesh);
          bullets.splice(i,1);
        }
      }
    }

    // ========= Camera =========
    const camPos = V3();
    const camTarget = V3();
    function updateCamera(dt){
      const focusPos = controlledCar ? controlledCar.pos : player.g.position;
      const focusYaw = controlledCar ? controlledCar.yaw : playerYaw;

      const yaw = camYaw + focusYaw;
      const dist = controlledCar ? 8.6 : 6.2;
      const height = controlledCar ? 3.6 : 3.0;

      const off = V3(0,0,dist).applyAxisAngle(V3(0,1,0), yaw);
      camTarget.copy(focusPos).add(V3(0, controlledCar ? 1.2 : 1.25, 0));
      camPos.copy(focusPos).add(V3(off.x, height + camPitch*1.6, off.z));

      camera.position.lerp(camPos, 1 - Math.pow(0.001, dt));
      camera.lookAt(camTarget);
    }

    // ========= Minimap =========
    const mapCanvas = mapRef.current;
    const mctx = mapCanvas.getContext("2d");

    function drawMinimap(focusPos, focusYaw){
      const W=mapCanvas.width, H=mapCanvas.height;
      mctx.clearRect(0,0,W,H);
      mctx.fillStyle="rgba(10,14,24,.92)";
      mctx.fillRect(0,0,W,H);

      const scale = bigMap ? 0.38 : 0.55;
      const cx=W/2, cy=H/2;

      function toMap(x,z){
        const dx=(x-focusPos.x)*scale;
        const dz=(z-focusPos.z)*scale;
        return [cx+dx, cy+dz];
      }

      mctx.strokeStyle="rgba(255,255,255,.18)";
      mctx.lineWidth=6;
      const segs = [
        [[-180,0],[180,0]],
        [[0,-180],[0,180]],
        [[-80,-180],[-80,180]],
        [[80,-180],[80,180]],
        [[-180,-90],[180,-90]],
        [[-180,90],[180,90]],
      ];
      for (const [a,b] of segs){
        const [ax,ay]=toMap(a[0],a[1]);
        const [bx,by]=toMap(b[0],b[1]);
        mctx.beginPath(); mctx.moveTo(ax,ay); mctx.lineTo(bx,by); mctx.stroke();
      }

      for (const car of dynamicCars){
        const [mx,my]=toMap(car.pos.x, car.pos.z);
        if (mx<0||my<0||mx>W||my>H) continue;
        mctx.fillStyle = (car===controlledCar) ? "rgba(120,220,255,.95)" : "rgba(255,255,255,.35)";
        mctx.fillRect(mx-2,my-2,4,4);
      }

      for (const n of npcs){
        const [mx,my]=toMap(n.mesh.position.x, n.mesh.position.z);
        if (mx<0||my<0||mx>W||my>H) continue;
        mctx.fillStyle = n.alive ? "rgba(255,255,255,.55)" : "rgba(255,80,80,.55)";
        mctx.beginPath(); mctx.arc(mx,my,2.0,0,Math.PI*2); mctx.fill();
      }

      const [px,py]=toMap(focusPos.x, focusPos.z);
      mctx.save();
      mctx.translate(px,py);
      mctx.rotate(-focusYaw);
      mctx.fillStyle = controlledCar ? "rgba(120,220,255,.95)" : "rgba(200,255,160,.95)";
      mctx.beginPath();
      mctx.moveTo(0,-7); mctx.lineTo(4,7); mctx.lineTo(-4,7);
      mctx.closePath(); mctx.fill();
      mctx.restore();

      mctx.strokeStyle="rgba(255,255,255,.14)";
      mctx.lineWidth=2;
      mctx.strokeRect(1,1,W-2,H-2);

      // UI scale change
      const mapWrap = mapCanvas.parentElement;
      if (mapWrap){
        mapWrap.style.width = bigMap ? "380px" : "170px";
        mapWrap.style.height = bigMap ? "380px" : "170px";
        if (bigMap && mapCanvas.width!==380){ mapCanvas.width=380; mapCanvas.height=380; }
        if (!bigMap && mapCanvas.width!==170){ mapCanvas.width=170; mapCanvas.height=170; }
      }
    }

    // ========= Tick =========
    const clock = new THREE.Clock();
    let stopped = false;
    let mapSkip = 0;

    function tick(){
      if (stopped) return;
      const dt = Math.min(clock.getDelta(), 0.02);
      const elapsed = clock.elapsedTime;

      lastIsNight = updateDayNight(dt);
      updateJunction(dt);
      updateNPCs(dt);

      let speed = 0, throttleForAudio = 0;

      for (const car of dynamicCars){
        if (car.driver) car.driver.visible = (!car.occupied);
        const out = updateCarEntity(car, dt, lastIsNight);
        if (controlledCar === car){
          speed = out.spd; throttleForAudio = out.throttle;
        }
      }

      if (onFoot) updateFoot(dt, elapsed);
      updateBullets(dt);
      updateWantedDecay();
      updateCamera(dt);

      // HUD
      ui.plHpFill()?.style && (ui.plHpFill().style.width = `${Math.round(playerHp)}%`);
      ui.plHpTxt()?.textContent && (ui.plHpTxt().textContent = `${Math.round(playerHp)}`);

      const carHp = controlledCar ? controlledCar.hp : playerCar.hp;
      ui.carHpFill()?.style && (ui.carHpFill().style.width = `${Math.round(carHp)}%`);
      ui.carHpTxt()?.textContent && (ui.carHpTxt().textContent = `${Math.round(carHp)}`);

      const kmh = Math.round(speed * 9);
      ui.spdTxt()?.textContent && (ui.spdTxt().textContent = `${kmh} km/h`);
      ui.spdFill()?.style && (ui.spdFill().style.width = `${Math.min(100, kmh)}%`);

      mapSkip = (mapSkip + 1) % 3;
      if (mapSkip === 0){
        const focusPos = controlledCar ? controlledCar.pos : player.g.position;
        const focusYaw = controlledCar ? controlledCar.yaw : playerYaw;
        drawMinimap(focusPos, focusYaw);
      }

      if (controlledCar){
        const sp01 = clamp(speed/34, 0, 1);
        setEngine(throttleForAudio, sp01);
      } else {
        setEngine(0,0);
      }

      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    }

    // ========= Performance toggles =========
    let lowMode = false;
    const perfBtn = hudRef.current?.querySelector("#perfBtn");
    const setLowMode = (v)=>{
      lowMode = v;
      if (lowMode){
        renderer.setPixelRatio(1.0);
        renderer.shadowMap.enabled = false;
      } else {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
        renderer.shadowMap.enabled = true;
      }
      if (perfBtn) perfBtn.textContent = lowMode ? "LOW MODE: ON" : "LOW MODE: OFF";
    };
    perfBtn?.addEventListener("click", ()=>setLowMode(!lowMode));

    // initial
    ui.modeTxt()?.textContent && (ui.modeTxt().textContent = "FOOT");
    ui.wantedTxt()?.textContent && (ui.wantedTxt().textContent = "0");
    ui.audTxt()?.textContent && (ui.audTxt().textContent = "OFF");

    tick();

    // ========= Cleanup =========
    return () => {
      stopped = true;
      perfBtn?.removeEventListener("click", ()=>{});
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("contextmenu", onContext);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("mousemove", onMouseMove);

      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="relative w-full" style={{height:"calc(100vh - 64px)"}}>
      <div ref={mountRef} className="w-full h-full" />

      {/* HUD */}
      <div ref={hudRef} className="fixed left-3 top-20 z-50 w-[460px] max-w-[92vw]">
        <div className="card bg-base-100/80 backdrop-blur border border-base-300 shadow-xl">
          <div className="card-body p-4">
            <div className="flex items-center justify-between">
              <h2 className="card-title text-base font-black">Mini GTA Demo</h2>
              <button id="perfBtn" className="btn btn-xs btn-outline">LOW MODE: OFF</button>
            </div>

            <div className="flex flex-wrap gap-2 text-xs opacity-90">
              <span className="badge badge-outline">F: enter/exit</span>
              <span className="badge badge-outline">WASD: move</span>
              <span className="badge badge-outline">L/K: lights</span>
              <span className="badge badge-outline">1/2/3: weapon</span>
              <span className="badge badge-outline">M: map</span>
            </div>

            <div className="mt-2 text-xs flex flex-wrap gap-3">
              <span>Mode: <b id="modeTxt">FOOT</b></span>
              <span>Weapon: <b id="wpTxt">Hand</b></span>
              <span>Wanted: <b id="wantedTxt">0</b> ⭐</span>
              <span>Light: <b id="lightTxt">DAY</b></span>
              <span>Audio: <b id="audTxt">OFF</b></span>
            </div>

            <div className="mt-3 space-y-2">
              <Bar label="Player" fillId="plHpFill" txtId="plHpTxt" />
              <Bar label="Car" fillId="carHpFill" txtId="carHpTxt" />
              <Bar label="Speed" fillId="spdFill" txtId="spdTxt" />
            </div>
          </div>
        </div>
      </div>

      {/* Minimap */}
      <div className="fixed right-3 top-20 z-50 rounded-2xl overflow-hidden border border-base-300 bg-base-100/70 backdrop-blur shadow-xl">
        <canvas ref={mapRef} width={170} height={170} />
      </div>

      <div className="fixed left-1/2 -translate-x-1/2 bottom-4 z-50">
        <div className="alert bg-base-100/70 backdrop-blur border border-base-300 shadow">
          <span className="text-xs opacity-90">
            Mouse Left Drag → kamera. Right Click → attack. (Audio yoqilishi uchun bir marta click qiling)
          </span>
        </div>
      </div>
    </div>
  );
}

function Bar({ label, fillId, txtId }){
  return (
    <div className="flex items-center gap-2 text-xs">
      <b className="w-14">{label}</b>
      <div className="flex-1 h-2 rounded-full overflow-hidden border border-base-300 bg-base-200">
        <i id={fillId} className="block h-full w-1/2 bg-primary"></i>
      </div>
      <span id={txtId} className="w-20 text-right">0</span>
    </div>
  );
}
