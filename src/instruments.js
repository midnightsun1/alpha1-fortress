import * as T from 'three'
const $=id=>document.getElementById(id)
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
export function instruments(scene,sun,config){
  const ctx=$('radar8').getContext('2d'), point=new T.Vector3()
  const field=new T.BufferGeometry(), count=145, positions=new Float32Array(count*3)
  for(let i=0;i<count;i++){
    positions[i*3]=Math.random()*42-21;positions[i*3+1]=Math.random()*21;positions[i*3+2]=Math.random()*58-45
  }
  field.setAttribute('position',new T.BufferAttribute(positions,3))
  const rain=new T.Points(field,new T.PointsMaterial({size:.11,transparent:true,opacity:.65,depthWrite:false}))
  rain.frustumCulled=false;scene.add(rain)
  let flash=0,prev='',last=0
  function tick({P,stage,view,camMode,threat,track,armed,lives,boost,cool,playing,time,dt,targets,enemies,boss,replay,motion}){
    const day=config.sky==='Day'||(config.sky==='Cycle'&&stage%2===0)
    const wet=config.weather&&stage%5!==1
    const density=wet?Math.max(0,Math.sin(time*.22+stage*.3)):0
    sun.intensity=(day?2.85:1.72)-density*.42
    sun.color.set(day?0xffe6c8:0xc0d8ff)
    scene.fog.far=175-density*56
    scene.backgroundIntensity=day?1.55:.76
    rain.visible=density>.06
    if(rain.visible){
      const dust=stage%5===2||stage%5===4
      rain.material.color.set(dust?0xffbc68:0xa5edff)
      rain.material.opacity=density*.76
      rain.position.set(P.x,0,P.z)
      for(let i=0;i<positions.length;i+=3){
        positions[i]=(positions[i]+21+dt*(dust?6:1.6))%42-21
        positions[i+1]=(positions[i+1]+21-dt*(dust?2:13))%21
        positions[i+2]=(positions[i+2]+45+dt*P.speed)%58-45
      }
      field.attributes.position.needsUpdate=true
    }
    if(!playing)return
    flash=Math.max(0,flash-dt*1.8)
    $('damage8').style.boxShadow=flash||lives===1?'inset 0 0 65px rgba(255,44,30,'+Math.max(flash,.19)+')':'none'
    const cockpit=camMode==='pilot'
    $('canopy').hidden=!cockpit
    if(cockpit)$('canopy').lastElementChild.textContent='ALT '+P.y.toFixed(1)+'    /    SPD '+P.speed.toFixed(1)
    $('boost').style.setProperty('--power',Math.round(boost)+'%')
    for(const k of ['evade','roll'])$(k).textContent=cool>0?cool.toFixed(1)+'s':k.toUpperCase()
    const status=[replay?'REPLAY':motion,day?'DAY':'NIGHT',P.shield?'SHIELD':lives<2?'CRITICAL':lives<3?'HIT':'OK'].join(' · ')
    if(prev!==status){$('status8').textContent=status;prev=status}
    $('threat').textContent=threat
    const ring=$('reticle')
    ring.hidden=true
    if(track){
      view.updateMatrixWorld()
      const dist=track.distanceTo(new T.Vector3(P.x,P.y,P.z))
      point.copy(track).project(view)
      if(Math.abs(point.x)<.92&&Math.abs(point.y)<.86&&Math.abs(point.z)<1){
        ring.hidden=false;ring.style.left=(50+50*point.x)+'%';ring.style.top=(50-50*point.y)+'%'
        ring.style.color=armed?'#7affae':'#ffbb66'
        ring.firstChild.textContent=(armed?'LOCK ':'TRK ')+Math.round(dist)+' m'
      }
    }
    if(time>=last && time-last<.065)return
    last=time
    ctx.clearRect(0,0,200,200)
    function dot(x,y,r,c,fill=true){
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
      if(fill){ctx.fillStyle=c;ctx.fill()}else{ctx.strokeStyle=c;ctx.stroke()}
    }
    dot(100,100,97,'#001b29cc')
    ctx.lineWidth=2
    for(const r of [48,94])dot(100,100,r,'#49e8ed99',false)
    ctx.beginPath();ctx.moveTo(100,6);ctx.lineTo(100,194);ctx.moveTo(6,100);ctx.lineTo(194,100);ctx.stroke()
    function blip(x,z,c,r){
      const dx=clamp((x-P.x)*4,-78,78),dy=(z-P.z)*1.48
      if(dx*dx+dy*dy<8200)dot(100+dx,100+dy,r,c)
    }
    for(const t of targets)if(t.alive)blip(t.x,t.z,t.type==='fuel'?'#60ffac':'#ffb440',4)
    for(const e of enemies)if(!e.dead)blip(e.m.position.x,e.m.position.z,'#ff4466',6)
    if(boss)blip(boss.x,boss.root.position.z,'#ff47ce',10)
    ctx.fillStyle='#a5ffff';ctx.beginPath();ctx.moveTo(100,87);ctx.lineTo(109,110);ctx.lineTo(100,106);ctx.lineTo(91,110);ctx.fill()
  }
  return {tick,hit:()=>flash=.85,reset:()=>{flash=0;last=-1}}
}
