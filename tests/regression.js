const checks = {}, check = (name,val)=>{checks[name]=!!val}
window.report=checks;
window.runQA=async()=>{
  start(); setSound(false);
  const step=(n)=>{for(let i=0;i<n;i++)update(.05)};
  const ptr=(el,type,x,y,id)=>el.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,pointerId:id,bubbles:true,pointerType:'touch'}))
  const tap=(id)=>ptr(document.getElementById(id),'pointerdown',10,10,12)
  const pad=document.getElementById('stick')
  const rimAction=(dx,dy,id)=>{
    const r=pad.getBoundingClientRect()
    ptr(pad,'pointerdown',r.left+r.width*(.5+.36*dx),r.top+r.height*(.5+.36*dy),id)
  }
  for (const k of SHIP_KEYS) {
    setShip(k); keys.KeyD=keys.ArrowUp=keys.KeyW=true; step(5);
    check(k+' flight',P.x>0 && P.y>1.6 && P.speed>6);
    keys.KeyD=keys.ArrowUp=keys.KeyW=false;
  }
  ptr(window,'pointerdown',30,100,4);ptr(window,'pointermove',30,45,4);tap('fire');step(2)
  check('multiTouch',input.alt>0 && shots.length>0)
  tap('pauseBtn');check('pause',paused && !input.fire && joy.id===null)
  tap('hangarBtn');start()
  check('visible banner',hud.banner.style.visibility!=='hidden')
  check('reset shots',shots.length===0);check('reset velocity',P.vx===0 && P.vy===0 && P.cd===0)
  ptr(window,'pointerup',30,45,4); setPaused(false)
  const testShot=(x,fps)=>{
    const z=P.z-11, m=new THREE.Mesh(GEO.shot,M.shot);
    m.position.set(x,3,z+31/fps);scene.add(m);shots.push({m,vx:0,life:1});
    world.walls.push({z,gx:0,gw:4,gy:2,gh:2,top:7,st:stage});
    update(1/fps);world.walls.pop();return m.parent===null
  }
  for(const fps of [20,30,60]) {
    check('wall '+fps,testShot(4,fps));check('opening '+fps,!testShot(0,fps))
  }
  phase='fort';enemyT=0;stage=2;step(1);setPaused(true)
  const n=enemies.length;await new Promise(resolve=>setTimeout(resolve,760))
  check('paused enemy timers',enemies.length===n);setPaused(false);step(16)
  check('enemy spawn',enemies.length>0)
  toTitle();start();phase='space';spaceT=.01;step(1);check('boss spawn',!!boss)
  step(60);check('boss vulnerable',boss.open && boss.dist<28)
  const hp=boss.hp
  const shootCore=()=>{const m=new THREE.Mesh(GEO.shot,M.shot);m.position.copy(boss.root.position);m.position.z+=3.1;scene.add(m);shots.push({m,vx:0,life:1});step(1)}
  shootCore();check('boss hit',boss.hp<hp);boss.open=false;boss.cyc=2;boss.hitCd=0;const left=boss.hp;shootCore();check('shield',left===boss.hp)
  fireLaser();step(23);check('laser',lasers.some(l=>l.beam))
  damageBoss(500,boss.root.position.clone());step(46);check('stage transition',stage===2 && !boss && !lasers.length)
  toTitle();start();spawnFormation();const target=enemies[0],originalZ=target.z;target.cd=0;step(1);
  check('formation attacks',ebullets.length>0 && target.z>originalZ)
  for(const k of ['P','M','S'])collect(k);
  check('pickups',P.wlv===2 && P.missiles===12 && P.shield)
  ops.weapon=2;fire();check('missiles',P.missiles===11 && missiles.length===1)
  P.inv=0;killPlayer();check('shield absorbed',P.alive && !P.shield)
  P.inv=0;killPlayer();step(38);check('respawn',P.alive && lives===2)
  const counts=[]
  for(let i=0;i<5;i++){toTitle();start();step(2);composer.render();counts.push(renderer.info.memory.geometries)}
  checks.gpu=counts
  const times=[]
  for(let i=0;i<9;i++){
    await new Promise(requestAnimationFrame);step(1);composer.render();times.push(performance.now())
  }
  checks.fps=8000/(times[8]-times[0])
  checks.memory=renderer.info.memory
  checks.heap=performance.memory?.usedJSHeapSize
  tap('cam');check('camera',camMode==='chase');tap('pauseBtn');tap('resumeBtn');check('resume',!paused)
  setSound(true);check('audio',!!ac && soundOn)
  const el=id=>document.getElementById(id)
  const key=(code,down=true)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}))
  const choose=(id,v)=>{const node=el(id);node[node.type==='checkbox'?'checked':'value']=v;node.dispatchEvent(new Event('input'))}
  tap('cam');step(1);check('cockpit',camMode==='pilot'&&!ship.visible&&!el('canopy').hidden)
  tap('cam');step(1);check('iso',camMode==='iso')
  key('ShiftLeft');step(10);check('boost',P.speed>12&&energy<100);key('ShiftLeft',false)
  key('KeyB');step(6);check('brake',P.speed<2);key('KeyB',false)
  key('KeyR');step(1);check('roll',spin>0&&cool>1)
  step(40);const x0=P.x;rimAction(-1,0,77);step(4);check('dodge',Math.abs(P.x-x0)>1.7)
  choose('auto',true);step(7);check('auto fire',input.fire&&shots.length>0)
  choose('auto',false);step(1)
  setPaused(true);el('settings').click();check('settings',!el('panel').hidden)
  choose('color','Jade');check('paint',ship.userData.body.children[0].material.color.getHex()===0x40f6a3)
  choose('sky','Day');el('closeCfg').click();setPaused(false);step(1);check('day',sun.intensity>2)
  choose('sky','Night');step(1);check('night',sun.intensity<2)
  stage=2;time=4;step(1);check('weather',scene.fog.far<150)
  choose('weather',false);step(1);check('clear',scene.fog.far===175)
  const sensor=(b,g)=>{const e=new Event('deviceorientation');Object.assign(e,{beta:b,gamma:g});window.dispatchEvent(e)}
  window.DeviceOrientationEvent={requestPermission:async()=>'denied'}
  await el('enable').onclick();check('fallback',!controls.live()&&el('signal').textContent.includes('denied'))
  window.DeviceOrientationEvent.requestPermission=async()=>'granted'
  await el('enable').onclick();sensor(30,0);sensor(30,2);step(2);check('deadzone',input.x===0)
  sensor(42,16);step(4);check('tilt',Math.abs(input.x)>.12&&Math.abs(input.alt)>.12)
  const alt=input.alt;choose('invert',true);step(1);check('invert',alt*input.alt<0)
  el('zero').click();sensor(42,16);step(1);check('center',input.alt===0&&input.x===0)
  choose('invert',false);choose('mode','Stick')
  toTitle();start();key('ArrowUp');key('Space');step(14);key('ArrowUp',false);step(260);key('Space',false)
  const capture=()=>JSON.stringify([P,stage,lives,seed,score,world.targets.map(t=>[t.x,t.z]),enemies.length])
  const saved=capture();toTitle();replay()
  for(const f of tape.frames)update(f[0])
  check('replay',saved===capture())
  toTitle();start();step(1)
  addTarget(world.segs[0],'silo',P.x,P.z-12);const first=world.targets.at(-1)
  first.z=P.z-12;first.x=P.x;first.alive=true;first.ms='idle'
  ops.weapon=2;P.missiles=4;step(1)
  check('missile warning',el('threat').textContent.includes('MISSILE'))
  check('lock indicator',!el('reticle').hidden&&el('reticle').textContent.includes('LOCK'))
  check('range',el('reticle').textContent.includes(' m'))
  check('radar',el('radar8').getContext('2d').getImageData(100,100,1,1).data[3]>0)
  first.ms='gone'
  spawnEnemy();const pursuit=enemies.at(-1);pursuit.tactic='pursuit';pursuit.x=6;step(2);check('pursuit',pursuit.x<6)
  pursuit.tactic='intercept';pursuit.cd=0;step(1);check('intercept',ebullets.length>0)
  let pulse=0;Object.defineProperty(navigator,'vibrate',{value:n=>{pulse=n;return true},configurable:true})
  controls.cfg.vibe=true;P.inv=0;P.shield=true;killPlayer();step(1)
  check('vibration request',pulse===40)
  check('damage flash',el('damage8').style.boxShadow.includes('inset'))
  const tapPlane=()=>ptr(document.body,'pointerdown',350,130,90)
  tapPlane();tapPlane();step(1);check('double tap roll',spin>0)
  choose('mode','Hybrid');sensor(45,20);ptr(window,'pointerdown',30,60,7);ptr(window,'pointermove',30,115,7);step(1)
  check('stick overrides gyro',input.alt<0)
  ptr(window,'pointerup',30,115,7)
  choose('mode','Stick');toTitle();start()
  key('Digit2');step(1);fire()
  check('laser shot',shots.some(s=>s.laser))
  key('Digit4');P.cd=0
  addTarget(world.segs[0],'crates',P.x,P.z-5)
  const crate=world.targets.at(-1),balance=ops.data.credits
  fire();check('bomb drop',bombs.length===1&&ops.bombs===3)
  step(11);check('blast radius',!crate.alive&&ops.data.credits>balance&&bombs.length===0)
  ops.bombs=0;P.cd=0;fire();check('empty fallback',ops.weapon===0)
  phase='fort';ambush();const pair=enemies.slice(-2);step(2)
  check('ambush',pair.length===2&&pair[0].side!==pair[1].side&&Math.abs(pair[0].x)<9)
  step(18);check('synchronized volley',ebullets.length>=2)
  toTitle();start()
  const seg=world.segs.find(s=>s.userData.tunnel)
  const gate=seg.userData.tunnel
  P.x=gate.x;P.y=2.25;P.z=gate.z+.25;P.inv=10
  phase='fort';step(70)
  check('hidden route',gate.done&&gate.entered&&!gate.failed&&ops.bombs===6)
  check('rescue pickup',ops.objective.count===1)
  for(let i=1;i<=4;i++){
    ops.mission(i,3,9);ops.objective.count=12
    check('contract '+i,ops.finish(3)&&!ops.finish(3))
    ops.mission(i,3,9);ops.objective.elapsed=500
    check('missed '+i,!ops.finish(2))
  }
  toTitle()
  for(let i=0;i<4;i++){
    document.querySelector('#levels9 [data-i="'+i+'"]').click()
    start();check('difficulty '+i,ops.rank===i&&lives===[5,3,3,2][i]&&D(1).bossHP===[34,45,54,65][i]);toTitle()
  }
  const cp=(i,p)=>({stage:i,phase:p,score:3500,lives:2,gun:2,ammo:10,bombs:3})
  for(let i=1;i<=5;i++){
    start(false,cp(i,'boss'));step(1)
    boss.fireT=0;step(1)
    check('boss pattern '+i,boss.variant===i-1&&ebullets.length===[3,1,5,2,6][i-1]*boss.pods.length&&(i!==4||enemies.length===2))
    damageBoss(1000,boss.root.position.clone());step(46)
    check('clear '+i,stage===i+1&&phase==='intro'&&ops.data.saves[3].stage===i+1)
    toTitle()
  }
  const creditsBefore=ops.data.credits
  for(let i=0;i<3;i++)document.querySelector('#shop9 [data-i="'+i+'"]').click()
  check('workshop',ops.data.credits===creditsBefore-180&&ops.data.upgrades.every(x=>x===1))
  el('continue9').click()
  check('continue',stage===6&&ops.mods.every(x=>x===1)&&world.genStage===6)
  P.inv=0;P.shield=false;killPlayer();check('armor',P.alive&&ops.armor===0)
  const prevScore=score;phase='space';savePoint()
  toTitle();el('continue9').click()
  check('resume space',stage===6&&phase==='space'&&world.intro===0&&score===prevScore)
  spaceT=.01;step(1);toTitle();el('continue9').click()
  check('resume boss',stage===6&&phase==='boss'&&!!boss)
  check('older save rejected',!ops.checkpoint(cp(3,'intro')))
  const snapshot=localStorage.getItem('a1-fortress-v9')
  step(2);toTitle();replay();award(999);savePoint();check('replay isolation',snapshot===localStorage.getItem('a1-fortress-v9'))
  toTitle();document.querySelector('#levels9 [data-i="0"]').click()
  check('separate difficulty saves',el('continue9').hidden)
  start();P.y=5;step(248)
  check('first gate saved',ops.data.saves[0]?.phase==='fort')
  toTitle();el('continue9').click()
  check('gate restored',world.fortZ===-15&&P.y===4.5)
  step(70);check('safe gate',phase==='fort'&&P.alive&&lives===5)
  toTitle();const oldBalance=ops.data.credits;ops.data.credits=0;ops.screen('title',false)
  document.querySelector('#shop9 button').click();check('credit limit',ops.data.upgrades[0]===1&&ops.data.credits===0)
  ops.data.credits=oldBalance
  start();const snapshot9=JSON.stringify(ops.data.saves)
  key('Digit2');key('Space');step(10);key('Digit3');step(12);key('Digit4');step(20);key('Space',false)
  const end=capture(),balance9=ops.data.credits
  toTitle();replay();for(const f of tape.frames)update(f[0])
  check('weapon replay',end===capture()&&ops.data.credits===balance9&&JSON.stringify(ops.data.saves)===snapshot9)
  toTitle();start();choose('mode','Stick')
  rimAction(0,-1,50);step(6);check('ring boost',P.speed>10)
  ptr(pad,'pointerup',0,0,50)
  rimAction(0,1,51);step(7);check('ring brake',P.speed<2)
  ptr(pad,'pointercancel',0,0,51);step(8);check('ring release',P.speed>3)
  rimAction(1,0,52);step(1);check('ring roll',spin>0)
  ptr(pad,'pointerup',0,0,52)
  const rc=pad.getBoundingClientRect()
  const px=rc.left+rc.width/2,py=rc.top+rc.height/2
  rimAction(0,0,53);ptr(window,'pointermove',px+50,py-22,53)
  rimAction(0,-1,54);step(5);check('dual steer boost',input.x>.4&&input.alt>.15&&P.speed>10)
  ptr(pad,'pointerup',0,0,54);ptr(window,'pointerup',0,0,53)
  check('removed buttons',!document.querySelector('#maneuvers')&&pad.querySelectorAll('#rim span').length===4)
  choose('mode','Hybrid')
  const originalNow=performance.now.bind(performance)
  let ms=originalNow()+1000
  Object.defineProperty(performance,'now',{value:()=>ms,configurable:true})
  const flick=(b,g,delay=100)=>{
    ms+=700;el('zero').click();sensor(20,0);ms+=delay;sensor(b,g)
    return controls.read(.05,{x:0,alt:0,spd:0},keys,false)
  }
  check('forward boost',flick(-2,0)===1)
  check('back brake',flick(43,0)===2)
  check('left evade',flick(20,-26)===8)
  check('right roll',flick(20,26)===4)
  check('normal slow tilt',flick(20,27,360)===0)
  check('no diagonal misfire',flick(40,28)===0)
  delete performance.now
  toTitle();start();choose('mode','Stick');choose('invert',true)
  P.y=4;P.vy=0
  rimAction(0,0,71);ptr(window,'pointermove',px,py-42,71);step(6)
  check('stick up climbs with saved inversion',P.y>4&&P.vy>0)
  const topY=P.y
  ptr(window,'pointermove',px,py+42,71);step(10);check('stick down descends',P.y<topY&&P.vy<0)
  ptr(window,'pointerup',px,py,71)
  choose('invert',false);choose('mode','Gyro');el('zero').click();sensor(25,0);sensor(14,0);step(6)
  check('forward tilt climbs',input.alt>0&&P.vy>0)
  sensor(36,0);step(8);check('back tilt descends',input.alt<0&&P.vy<0)
  choose('mode','Stick');toTitle();start();ops.weapon=2
  const stock=P.missiles
  tap('surge');step(1)
  check('surge burst',surgeTime===5&&shots.length>=6&&P.missiles===stock&&ops.weapon===2)
  check('surge replay flag',!!(tape.frames[0][5]&16))
  step(30);tap('surge');step(1);check('no stacking',surgeTime<4&&surgeTime>3)
  step(69);check('surge ends',!surgeTime&&recharge===30&&P.missiles===stock)
  tap('surge');step(1);check('cooldown blocks',!surgeTime&&recharge>29)
  recharge=.05;step(1);key('KeyF');step(1);key('KeyF',false);check('recharged shortcut',surgeTime===5)
  toTitle();start();check('fresh run',!surgeTime&&!recharge)
  toTitle();start();P.z=-99;P.y=3;P.inv=0;phase='fort';step(1)
  window.drawAfterResize=()=>{step(1);composer.render()};hud.banner.style.display='none';composer.render()
  return checks
}
