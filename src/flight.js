const clamp=(n,a=-1,b=1)=>Math.max(a,Math.min(b,n))
const by=id=>document.getElementById(id)
export function flight({playing,paint,replay}){
  const cfg={mode:'Stick',gain:100,dead:3,invert:false,auto:false,vibe:false,color:'Stock',sky:'Cycle',weather:true}
  try { Object.assign(cfg,JSON.parse(localStorage.getItem('a1-flight8')||'{}')) } catch {}
  // The old global inversion option also affected touch and keys.
  if(!cfg.gyroAxisV2){cfg.invert=false;cfg.gyroAxisV2=true}
  const save=()=>{try{localStorage.setItem('a1-flight8',JSON.stringify(cfg))}catch{}}
  const shell=document.createElement('div')
  shell.id='flight'
  shell.innerHTML=`
    <section id="tools"><button id="settings">⚙ FLIGHT SETUP</button><button id="watch" disabled>▶ REPLAY</button></section>
    <aside id="panel" hidden>
      <header><strong>FLIGHT SETUP</strong><button id="closeCfg">DONE ✓</button></header>
      <div class="cols">
      <section><h3>01 / STEERING</h3>
      <label>Input<select id="mode"><option>Stick</option><option>Hybrid</option><option>Gyro</option></select></label>
      <div id="motionBtns"><button id="enable">Enable gyro</button><button id="zero">Recenter</button></div>
      <div id="signal" role="status">Hold your phone in flying position.</div>
      <label>Gain <output id="gainOut"></output><input type="range" id="gain" min="40" max="200" step="5"></label>
      <label>Dead zone <output id="deadOut"></output><input type="range" id="dead" min="0" max="12"></label>
      <label>Invert gyro only<input type="checkbox" id="invert"></label>
      </section>
      <section><h3>02 / AIRCRAFT</h3>
      <label>Finish<select id="color"><option>Stock</option><option>Arctic</option><option>Ember</option><option>Jade</option></select></label>
      <label>Mission light<select id="sky"><option>Cycle</option><option>Day</option><option>Night</option></select></label>
      <label>Dynamic weather<input type="checkbox" id="weather"></label>
      <label>Auto fire<input type="checkbox" id="auto"></label>
      <label>Haptics<input type="checkbox" id="vibe"></label>
      <p>Drag the center to steer. Hold top or bottom for boost or brake. Tap left to evade, right to roll. Tilt forward to climb. SURGE (F) gives 5 seconds of automatic spread fire, then recharges for 30 seconds.</p>
      <p>Shift · Boost &nbsp; B · Brake &nbsp; R · Roll &nbsp; E · Evade &nbsp; C · Camera</p>
      </section></div>
    </aside>
    <div id="flying" hidden><button id="surge" type="button">SURGE</button>

      <div id="status8"></div><div id="threat"></div><div id="reticle" hidden><span></span></div>
      <canvas id="radar8" width="200" height="200"></canvas>
      <div id="canopy" hidden><i></i><b></b><span></span></div>
      <div id="damage8"></div>
    </div>`
  document.body.append(shell)
  const pad=by('stick')
  pad.insertAdjacentHTML('beforeend','<div id="rim"><span id="boost">BOOST</span><span id="brake">BRAKE</span><span id="evade">EVADE</span><span id="roll">ROLL</span></div>')
  const panel=by('panel'),signal=by('signal'),tools=by('tools'),flying=by('flying')
  let lastGesture=-Infinity,pulseUntil=0,pulse='',origin=null,latched=false
  function gesture(now){
    const [x,y]=tilt
    if(!playing()||!panel.hidden){origin=null;return}
    if(Math.hypot(x,y)<6){origin={x,y,t:now};latched=false;return}
    if(!origin||latched||now-origin.t>200||now-lastGesture<480)return
    const dx=x-origin.x,dy=y-origin.y
    const major=Math.max(Math.abs(dx),Math.abs(dy)),minor=Math.min(Math.abs(dx),Math.abs(dy))
    if(major<16||minor>major*.6||major/Math.max(1,now-origin.t)<.105)return
    latched=true;lastGesture=now
    if(Math.abs(dx)>Math.abs(dy))queue[dx<0?'evade':'roll']=true
    else{pulse=dy<0?'boost':'brake';pulseUntil=now+700}
  }
  let armed=false,last=-Infinity,neutral=null,rot=0,tilt=[0,0],timer,filtered=[0,0]
  const angle=()=>screen.orientation?.angle??window.orientation??0
  const center=()=>{origin=null;pulseUntil=0;neutral=null;filtered=[0,0];tilt=[0,0];signal.textContent='Hold steady · waiting for sensor'}
  function orientation(e){
    if(!armed||cfg.mode==='Stick'||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return
    const r=Math.PI/180, a=angle()*r, b=e.beta*r,g=e.gamma*r
    // Project gravity into the current display axes, including landscape-left.
    const x=Math.sin(g)*Math.cos(b),y=Math.sin(b),z=Math.cos(g)*Math.cos(b)
    const sideways=x*Math.cos(a)+y*Math.sin(a),forward=y*Math.cos(a)-x*Math.sin(a)
    const pair=[Math.asin(clamp(sideways))/r,Math.atan2(forward,z)/r]
    const now=performance.now()
    if(rot!==a||now-last>1200||!neutral){
      rot=a;neutral=pair;filtered=[0,0];signal.textContent='Gyro active · centered'
    }
    tilt=pair.map((v,i)=>((v-neutral[i]+540)%360)-180)
    gesture(now)
    last=now
  }
  async function enable(){
    try{
      const api=window.DeviceOrientationEvent
      if(!api||!isSecureContext)throw Error()
      if(api.requestPermission && await api.requestPermission()!=='granted')throw Error()
      armed=true;center()
      if(cfg.mode==='Stick'){cfg.mode='Hybrid';by('mode').value=cfg.mode;save()}
      window.addEventListener('deviceorientation',orientation)
      clearInterval(timer)
      timer=setInterval(()=>{if(performance.now()-last>1200)signal.textContent='No motion data · stick active'},1500)
    }catch{armed=false;signal.textContent='Gyro unavailable or denied · stick active'}
  }
  const live=()=>armed&&cfg.mode!=='Stick'&&neutral&&performance.now()-last<1200
  function buzz(ms){if(cfg.vibe&&navigator.vibrate)try{navigator.vibrate(ms)}catch{}}
  function refresh(){
    by('gainOut').value=cfg.gain+'%';by('deadOut').value=cfg.dead+'°'
  }
  for(const key of ['mode','gain','dead','invert','auto','vibe','color','sky','weather']){
    const el=by(key);if(!el)continue
    const prop=el.type==='checkbox'?'checked':'value'
    el[prop]=cfg[key]
    el.oninput=()=>{
      cfg[key]=el.type==='range'?Number(el.value):el[prop]
      if(key==='color')paint()
      if(key==='vibe')buzz(35)
      if(key==='mode'&&cfg.mode!=='Stick'&&!armed)signal.textContent='Tap Enable gyro · stick active until ready'
      refresh();save()
    }
  }
  refresh()
  if(!navigator.vibrate){by('vibe').disabled=true;by('vibe').parentNode.firstChild.textContent='Haptics unavailable'}
  if(cfg.mode!=='Stick')signal.textContent='Tap Enable gyro to reconnect'
  by('enable').onclick=enable
  by('zero').onclick=()=>armed?center():enable()
  for(const el of [panel,tools])el.onpointerdown=e=>e.stopPropagation()
  by('settings').onclick=()=>{panel.hidden=false;by('closeCfg').focus()}
  by('closeCfg').onclick=()=>{panel.hidden=true;by('settings').blur()}
  by('watch').onclick=()=>{if(!pausedWarning())return;replay()}
  function pausedWarning(){
    return flying.hidden && (document.body.classList.contains('titleon') || confirm('End this flight and replay it from the beginning?'))
  }
  addEventListener('keydown',e=>{
    if(!panel.hidden){
      e.stopImmediatePropagation()
      if(e.code==='Escape')panel.hidden=true
    }else if(e.target instanceof HTMLButtonElement && ['Space','Enter'].includes(e.code))e.stopImmediatePropagation()
  },true)
  const held={},queue={}
  const fingers=new Map()
  function release(){
    fingers.clear();origin=null;pulseUntil=0;latched=false
    for(const k of ['boost','brake','roll','evade']){
      held[k]=queue[k]=false
      by(k).classList.remove('lit')
    }
  }
  // Only a touch starting on the rim triggers a maneuver. A steering drag
  // remains steering even when the finger crosses the outer ring.
  pad.addEventListener('pointerdown',e=>{
    if(!playing())return
    const r=pad.getBoundingClientRect()
    const dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2
    if(Math.hypot(dx,dy)<r.width*.235)return
    e.stopPropagation()
    const k=Math.abs(dx)>Math.abs(dy)?(dx<0?'evade':'roll'):(dy<0?'boost':'brake')
    fingers.set(e.pointerId,k)
    if(e.isTrusted)pad.setPointerCapture(e.pointerId)
    if(k==='roll'||k==='evade')queue[k]=true
    else held[k]=true
    by(k).classList.add('lit')
  })
  function lift(e){
    const k=fingers.get(e.pointerId)
    if(!k)return
    fingers.delete(e.pointerId)
    if([...fingers.values()].includes(k))return
    held[k]=false;by(k).classList.remove('lit')
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,lift)
  let tap=null
  window.addEventListener('blur',release)
  addEventListener('pointerdown',e=>{
    if(!playing()||e.target.closest?.('.btn,button,#panel,#pause,#stick'))return
    const now=performance.now()
    if(tap && now-tap.t<290 && Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<36){
      queue.roll=true;tap=null
    }else tap={x:e.clientX,y:e.clientY,t:now}
  })
  addEventListener('keydown',e=>{
    if(!playing()||e.repeat)return
    if(e.code==='KeyR')queue.roll=true
    if(e.code==='KeyE')queue.evade=true
  })
  function read(dt,input,keys,stick){
    const motion=live()
    if(motion && (!stick||cfg.mode==='Gyro')){
      for(let i=0;i<2;i++){
        const n=tilt[i], amount=Math.max(0,Math.abs(n)-cfg.dead)
        filtered[i]+=(clamp(Math.sign(n)*amount*cfg.gain/2000)-filtered[i])*(1-Math.exp(-dt*14))
      }
      input.x=filtered[0];input.alt=cfg.invert?filtered[1]:-filtered[1]
    }

    input.fire ||= cfg.auto
    const active=motion&&performance.now()<pulseUntil?pulse:''
    const flags=[held.boost||active==='boost'||keys.ShiftLeft||keys.ShiftRight,held.brake||active==='brake'||keys.KeyB,queue.roll,queue.evade]
    if(motion&&latched&&!stick&&performance.now()-lastGesture<260)input.x=input.alt=0
    queue.roll=queue.evade=false
    return flags.reduce((n,v,i)=>n|(v?1<<i:0),0)
  }
  function screenState(state,paused,canReplay){
    flying.hidden=state!=='play'||paused
    tools.hidden=state!=='title'&&!paused
    by('watch').disabled=!canReplay
    if(tools.hidden)panel.hidden=true
    release();tap=null
  }
  return {cfg,read,buzz,screenState,live,release,blocked:()=>!panel.hidden}
}
