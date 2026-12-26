import * as T from 'three'

// Sky, horizon, terrain, key light and illuminated deck trim.
const worlds = [
  ['Orbit', '#04071c', '#392260', '#0b0b20', 0xbfd8ff, 0x38e8ff],
  ['Desert', '#28152f', '#f48b52', '#713135', 0xffcc98, 0xffaf44],
  ['Ocean', '#061633', '#24afbf', '#053251', 0x88edff, 0x37ffc5],
  ['Foundry', '#100f28', '#a64647', '#221832', 0xffac89, 0xff6333],
  ['Alien', '#150933', '#754bc7', '#261347', 0xcfa8ff, 0x74ffa3]
]

export function createEffects(scene, key, materials, mobile) {
  const sky = scene.background, orbit = sky.image
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  const stars = scene.children.find(o => o.isPoints)
  let current = -1
  function environment(stage) {
    const i = (stage - 1) % worlds.length
    if (current === i) return
    current = i
    const [,top,mid,base,light,accent] = worlds[i]
    key.color.set(light)
    materials.neon.color.set(accent)
    materials.wallEdge.color.set(accent)
    materials.deck.color.set(i ? light : 0xffffff)
    scene.fog.color.set(i ? base : 0x0b0820)
    stars.visible = i === 0 || i === 4
    if (i) {
      const grad = ctx.createLinearGradient(0,0,0,512)
      grad.addColorStop(0,top)
      grad.addColorStop(0.43,mid)
      grad.addColorStop(1,base)
      ctx.fillStyle = grad
      ctx.fillRect(0,0,512,512)
      const x = i === 4 ? 118 : 386
      const halo = ctx.createRadialGradient(x,145,25,x,145,114)
      halo.addColorStop(0,'#ffeeb977')
      halo.addColorStop(1,'#ffeeb900')
      ctx.fillStyle = halo
      ctx.fillRect(0,0,512,512)
      ctx.fillStyle = i === 4 ? '#86ffda' : '#ffdda6'
      ctx.beginPath()
      ctx.arc(x,145,i === 4 ? 49 : 25,0,2*Math.PI)
      ctx.fill()
      if (i === 4) {
        ctx.strokeStyle = '#efffff99'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.ellipse(x,145,81,12,-0.36,0,2*Math.PI)
        ctx.stroke()
      }
      for (let layer=0; layer<5; layer++) {
        ctx.fillStyle = base
        ctx.globalAlpha = 0.36 + 0.15*layer
        for (let j=0; j<512; j++) {
          const wave = Math.sin(j/43+layer*4) + 0.45*Math.cos(j/21+layer)
          const h = 220 + layer*42
          if (i === 3) {
            const roof = h - 68*Math.abs(Math.sin(Math.floor(j/18)*24+layer))
            ctx.fillRect(j,roof,1,512)
            if (j%6 === 2) {
              ctx.fillStyle = '#ffac56'
              for (let y=roof+7; y<h; y+=13) ctx.fillRect(j,y,2,3)
              ctx.fillStyle = base
            }
          } else ctx.fillRect(j,h+wave*(i === 2 ? 3 : 26),1,512)
        }
      }
      ctx.globalAlpha = 1
      if (i === 2) {
        ctx.fillStyle = '#71efef47'
        for (let n=0; n<480; n++) ctx.fillRect((n*151)%512,225+(n*67)%288,4+n%25,1)
      }
    }
    sky.image = i ? canvas : orbit
    sky.needsUpdate = true
  }

  // One light, two instanced batches. No per-explosion mesh allocations.
  const flash = new T.PointLight(0xff9840,0,12,2)
  scene.add(flash)
  const temp = new T.Object3D(), tint = new T.Color()
  function pool(limit, geometry, material) {
    const mesh = new T.InstancedMesh(geometry,material,limit)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    const slots = Array.from({length:limit},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0}))
    let cursor = 0
    function emit(p,kind,size,ttl,color) {
      const a = slots[cursor++ % limit]
      a.p.copy(p)
      Object.assign(a,{kind,size,life:ttl,ttl,color})
      return a.v
    }
    function step(dt) {
      mesh.count = 0
      for (const a of slots) {
        if (a.life<=0 || (a.life-=dt)<=0) continue
        const k = a.life/a.ttl
        a.p.addScaledVector(a.v,dt)
        temp.position.copy(a.p)
        temp.rotation.set(0,0,0)
        const r = a.size*k
        if (a.kind === 'metal') {
          a.v.y -= 15*dt
          temp.rotation.set(a.life*9,a.life*14,a.p.x)
          temp.scale.set(r,r*0.45,r*1.7)
        } else if (a.kind === 'smoke') temp.scale.setScalar(r*(4-3.6*k))
        else temp.scale.set(r,r,r*2.8)
        temp.updateMatrix()
        mesh.setMatrixAt(mesh.count,temp.matrix)
        mesh.setColorAt(mesh.count++,tint.set(a.color))
      }
      if (mesh.count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
    }
    return {emit,step,clear(){ for(const a of slots) a.life=0; mesh.count=0 }}
  }
  const metal = pool(mobile?32:64,new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:0.55}))
  const plume = pool(mobile?64:110,new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({transparent:true,opacity:0.56,depthWrite:false}))
  function burst(p,color,count) {
    if (count<30) return
    flash.position.copy(p)
    flash.position.y += 1
    flash.color.set(color)
    flash.intensity = Math.min(150,count*1.3)
    if (count<55) return
    for (let i=0; i<(mobile?8:14); i++) {
      metal.emit(p,'metal',0.12+Math.random()*0.3,0.6+Math.random()*0.6,i%3?0x566879:0xff842e)
        .set(Math.random()*10-5,2+Math.random()*5,Math.random()*10-5)
    }
  }
  const nozzle = new T.Vector3()
  let damage = 0, timer = 0
  function tick(dt,stage,ship,player,lives) {
    environment(stage)
    flash.intensity *= Math.exp(-dt*13)
    damage = Math.max(0,damage-dt)
    timer -= dt
    if (timer<=0 && player.alive && ship.visible) {
      timer = 0.032
      ship.updateWorldMatrix(true,true)
      for (const flame of ship.userData.flames) {
        nozzle.setFromMatrixPosition(flame.matrixWorld)
        plume.emit(nozzle,'trail',0.085+player.speed*0.005,0.22+player.speed*0.016,
          player.speed>8 ? 0x69ffff : 0xffb348).set(0,0,2)
      }
      if (damage>0 || lives===1) {
        plume.emit(nozzle,'smoke',0.19,0.7,0x657184).set(Math.random()-0.5,1.4,1)
        plume.emit(nozzle,'spark',0.055,0.33,0xff8b24).set(Math.random()*5-2.5,Math.random()*2,4)
      }
    }
    metal.step(dt)
    plume.step(dt)
  }
  return {tick,burst,hit(){damage=1.5},reset(){metal.clear();plume.clear();flash.intensity=timer=damage=0}}
}
