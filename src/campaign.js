import * as T from 'three'


const el=id=>document.getElementById(id)
const levels=['Easy','Normal','Hard','Expert']
const costs=[60,140,260]
const items=['Engine','Armor','Weapons']
const tasks=['RESCUE','DEMOLITION','SURVIVAL','TIME TRIAL']
const plans=['Collect two green escape pods','Destroy 12 ground targets','Finish the fortress without losing a life','Reach space before the clock runs out']
export const bosses=['HEX-CORE','SUN LANCE','TIDAL EYE','IRON HIVE','VOID CROWN']
const palette=[0xff4455,0xffae45,0x27eeff,0xb5ff46,0xd278ff]
const phases=['intro','fort','space','boss']
const key='a1-fortress-v9'
const int=(v,max=1e9)=>Number.isInteger(v)&&v>=0&&v<=max
function valid(c){
  return c&&int(c.stage,10000)&&c.stage>0&&phases.includes(c.phase)&&int(c.score)&&
    int(c.lives,8)&&c.lives>0&&int(c.ammo,24)&&int(c.gun,3)&&c.gun>0&&int(c.bombs,8)
}
function load(){
  let s={}
  try{s=JSON.parse(localStorage.getItem(key))||{}}catch{}
  return {difficulty:levels.includes(s.difficulty)?s.difficulty:'Normal',credits:int(s.credits)?s.credits:0,
    upgrades:items.map((_,i)=>int(s.upgrades?.[i],3)?s.upgrades[i]:0),
    saves:levels.map((_,i)=>valid(s.saves?.[i])?s.saves[i]:null)}
}
export function campaign(resume){
  const data=load()
  let durable=true,active=false
  const save=()=>{
    try{localStorage.setItem(key,JSON.stringify(data));durable=true}catch{durable=false}
    el('storage9').textContent=durable?'Saved on this browser':'Storage blocked · session only'
  }
  const div=document.createElement('div')
  div.id='v9'
  div.innerHTML=`
    <div id="dock9"><button id="hangar9">MISSIONS</button><button id="continue9">CONTINUE</button></div>
    <section id="bay9" hidden>
      <header><b>MISSION CONTROL</b><button id="done9">DONE ✓</button></header>
      <div class="bayGrid">
      <article><h3>01 / DIFFICULTY</h3><div id="levels9"></div>
      <h3>02 / OPTIONAL CONTRACTS</h3><ol>${tasks.map((t,i)=>'<li><b>'+t+'</b><br>'+plans[i]+'</li>').join('')}</ol>
      <p>Fly through the blue arches for a cache. Tap the weapon name to switch. Checkpoints save at fortress, space and boss entry.</p></article>
      <article><h3>03 / WORKSHOP · <span id="balance9"></span></h3><div id="shop9"></div>
      <p>Upgrades apply on your next launch. Tap the hangar background for a new run. Continue loads your furthest sector on this difficulty.</p>
      <button id="resume9"></button><p id="storage9"></p></article>
      </div>
    </section>
    <div id="flight9" hidden><button id="weapon9">GUN ▸</button><div id="goal9"></div></div>`
  document.body.append(div)
  const dock=el('dock9'),bay=el('bay9'),weapon=el('weapon9')
  for(const node of [dock,bay,weapon])node.onpointerdown=e=>e.stopPropagation()
  el('hangar9').onclick=()=>{bay.hidden=false;refresh()}
  el('done9').onclick=()=>bay.hidden=true
  document.addEventListener('keydown',e=>{
    if(!bay.hidden){e.stopImmediatePropagation();if(e.code==='Escape')bay.hidden=true}
  },true)
  const slot=()=>levels.indexOf(data.difficulty)
  function refresh(){
    const cp=data.saves[slot()]
    el('balance9').textContent=data.credits+' CR'
    el('levels9').innerHTML=levels.map((name,i)=>`<button data-i="${i}" aria-pressed="${slot()===i}">${name}</button>`).join('')
    el('shop9').innerHTML=items.map((name,i)=>{
      const n=data.upgrades[i],price=costs[n]
      return `<div><span>${name} · ${n}/3<small>${['+8% top speed','+1 armor per life','+15% fire rate & power'][i]}</small></span><button data-i="${i}" ${!price||price>data.credits?'disabled':''}>${price?price+' CR':'MAX'}</button></div>`
    }).join('')
    el('hangar9').textContent='MISSIONS · '+data.difficulty.toUpperCase()+' · '+data.credits+' CR'
    for(const id of ['continue9','resume9']){
      el(id).disabled=!cp
      el(id).textContent=cp?'CONTINUE · '+cp.stage+' '+cp.phase.toUpperCase():'NO SAVE'
    }
    el('continue9').hidden=!cp
  }
  el('levels9').onclick=e=>{
    const name=levels[e.target.dataset.i]
    if(name){data.difficulty=name;save();refresh()}
  }
  el('shop9').onclick=e=>{
    const i=Number(e.target.dataset.i),price=costs[data.upgrades[i]]
    if(!price||price>data.credits||active)return
    data.credits-=price;data.upgrades[i]++;save();refresh()
  }
  el('continue9').onclick=el('resume9').onclick=()=>{
    const c=data.saves[slot()]
    if(c&&!active){bay.hidden=true;resume({...c})}
  }
  const guns=['GUN','LASER','MISSILE','BOMB']
  const c={data,weapon:0,bombs:4,armor:0,rank:1,mods:[0,0,0],earned:0,objective:null,
    blocked:()=>!bay.hidden,
    screen(state,paused){
      dock.hidden=state!=='title'
      el('flight9').hidden=state!=='play'||paused
      active=state!=='title'
      if(!active)refresh()
      else bay.hidden=true
    },
    begin(config){
      c.rank=config.rank;c.mods=config.mods.slice();c.weapon=0;c.armor=c.mods[1]
      c.bombs=config.cp?.bombs??4;c.earned=0
    },
    config(cp){return {rank:slot(),mods:data.upgrades.slice(),cp}},
    reward(amount){
      if(!active||!amount)return
      c.earned+=amount;data.credits+=amount;save()
    },
    checkpoint(cp){
      if(!valid(cp))return false
      const old=data.saves[c.rank]
      if(old&&(old.stage>cp.stage||(old.stage===cp.stage&&phases.indexOf(old.phase)>=phases.indexOf(cp.phase))))return false
      data.saves[c.rank]=cp;save();return true
    },
    mission(stage,lives,walls){
      const type=(stage-1)%4
      c.objective={type,lives,count:0,elapsed:0,limit:Math.ceil((walls*60+90)/7),result:''}
      return plans[type]
    },
    finish(lives){
      const o=c.objective
      if(!o||o.result)return false
      const ok=[o.count>=2,o.count>=12,lives>=o.lives,o.elapsed<=o.limit][o.type]
      o.result=ok?'CONTRACT ✓':'CONTRACT MISSED'
      return ok
    },
    hud(P,lives,phase,replay){
      const o=c.objective
      if(!o)return
      const info=[o.count+'/2',o.count+'/12',lives>=o.lives?'CLEAN':'HIT',Math.max(0,Math.ceil(o.limit-o.elapsed))+'s'][o.type]
      const goal=phase==='boss'?'OPEN CORE ONLY':o.result||tasks[o.type]+' '+info
      const label=goal+' · '+(replay?'REPLAY':data.credits+' CR')+(c.armor?' · ARM '+c.armor:'')
      if(el('goal9').textContent!==label)el('goal9').textContent=label
      const text=guns[c.weapon]+(c.weapon===2?' '+P.missiles:c.weapon===3?' '+c.bombs:'')+' ▸'
      if(weapon.textContent!==text)weapon.textContent=text
    }
  }
  weapon.onclick=()=>{c.weapon=(c.weapon+1)%4}
  window.addEventListener('keydown',e=>{
    if(!el('flight9').hidden&&!e.repeat){
      if(/^Digit[1-4]$/.test(e.code))c.weapon=+e.code.slice(-1)-1
      if(e.code==='KeyQ')weapon.click()
    }
  })
  refresh()
  return c
}

// Each boss has its own silhouette, attack rhythm and firing pattern.
export function bossModel(b,stage){
  const id=(stage-1)%5, color=palette[id]
  b.core.material.color.set(color);b.core.material.emissive.set(color)
  const glow=new T.MeshBasicMaterial({color})
  const add=(geometry,x,y,angle,parent=b.root)=>{
    const m=new T.Mesh(geometry,glow);m.position.set(x,y,.88);m.rotation.z=angle;parent.add(m)
  }
  if(id===0)add(new T.TorusGeometry(3.08,.06,6,6),0,0,0,b.ring)
  if(id===1)for(const side of [-1,1])add(new T.ConeGeometry(.8,4,4),side*4,0,-side*Math.PI/2)
  if(id===2)for(const radius of [3.5,4.2])add(new T.TorusGeometry(radius,.09,6,42),0,0,0)
  if(id===3)for(const side of [-1,1])for(let j=-1;j<=1;j++)add(new T.OctahedronGeometry(.72),side*3.8,j*1.7,.8,b.ring)
  if(id===4)for(let j=0;j<9;j++){
    const a=j*Math.PI*2/9;add(new T.ConeGeometry(.42,2.6,5),Math.sin(a)*3.8,Math.cos(a)*3.8,-a,b.ring)
  }
  return id
}

export function corridor(seg,n,stage,zc,box,mat){
  const x=stage%2?5.8:-5.8
  if(n===2){
    for(const dz of [9,4,-1,-6,-11]){
      for(const sign of [-1,1])seg.add(box(.15,3.9,.22,mat.neon,x+sign*2,1.95,zc+dz))
      seg.add(box(4.2,.2,.3,mat.neon,x,4,zc+dz))
    }
    seg.add(box(3.8,.08,21,mat.strip,x,.06,zc-1))
    seg.userData.tunnel={x,z:zc+9,entered:false,done:false}
  }
  if(n%2===0 && n<=12 && (stage-1)%4===0){
    const px=n===2?x:(n%4===0?-3:3)
    const pod=new T.Group()
    const green=new T.MeshBasicMaterial({color:0x50ff97})
    pod.add(new T.Mesh(new T.TorusGeometry(1.22,.095,6,28),green))
    pod.add(box(.31,1.3,.2,green,0,0,0),box(1.3,.31,.2,green,0,0,0))
    pod.position.set(px,2.25,zc);seg.add(pod);seg.userData.pod=pod
  }
}
