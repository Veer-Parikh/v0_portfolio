import * as T from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { stack } from "./data"

export function buildToolChest(canvas: HTMLCanvasElement, getActive: () => number) {
  let renderer: T.WebGLRenderer
  try { renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }) }
  catch { return }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  const studio = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromScene(studio, 0.035)
  scene.environment = env.texture
  studio.dispose()
  pmrem.dispose()
  const camera = new T.OrthographicCamera(-4,4,3,-3,0.1,50)
  camera.position.set(5,4.5,9)
  camera.lookAt(0,0,0.65)
  const key = new T.DirectionalLight(0xfff4de, 3)
  key.position.set(-4,8,5)
  key.castShadow = true
  key.shadow.mapSize.set(1024,1024)
  key.shadow.normalBias = 0.012
  scene.add(key)
  const cabinet = new T.Group()
  scene.add(cabinet)
  const finish = (color: number, metalness: number, roughness: number) => new T.MeshStandardMaterial({color, metalness, roughness})
  const enamel = finish(0x244782,.55,.26), trim = finish(0x131820,.48,.32)
  const steel = finish(0xc9d0db,.96,.22), foam = finish(0x20242a,.03,.92)
  const rubber = finish(0x101318,.03,.75), grip = finish(0xd35c27,.08,.48)
  const geometry = new Map<string,T.BufferGeometry>()
  function part(parent:T.Object3D, geo:T.BufferGeometry, mat:T.Material, x:number,y:number,z:number) {
    const mesh = new T.Mesh(geo,mat)
    mesh.position.set(x,y,z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function box(parent:T.Object3D,w:number,h:number,d:number,mat:T.Material,x:number,y:number,z:number) {
    const id = [w,h,d].join(",")
    if (!geometry.has(id)) geometry.set(id,new RoundedBoxGeometry(w,h,d,2,Math.min(.035,w/5,h/5,d/5)))
    return part(parent,geometry.get(id)!,mat,x,y,z)
  }
  // A folded steel shell around six independent runners.
  for (const side of [-1,1]) box(cabinet,.12,2.85,2.06,enamel,side*2.13,0,0)
  box(cabinet,4.22,2.85,.09,enamel,0,0,-.98)
  for (const y of [-1.42,1.42]) box(cabinet,4.4,.16,2.14,enamel,0,y,0)
  box(cabinet,4.14,.055,1.90,rubber,0,1.52,0)
  for (const x of [-.68,.68]) box(cabinet,.11,.24,.14,steel,x,1.64,0)
  box(cabinet,1.46,.14,.20,rubber,0,1.77,0)
  for (const x of [-1.70,1.70]) for (const z of [-.68,.68]) {
    box(cabinet,.29,.23,.30,steel,x,-1.58,z)
    const wheel = part(cabinet,new T.CylinderGeometry(.20,.20,.20,24),rubber,x,-1.72,z)
    wheel.rotation.z = Math.PI/2
  }

  // Forged combination spanner, with a pierced ring and open jaws.
  const outline = new T.Shape()
  outline.moveTo(-.10,.27)
  outline.lineTo(-.055,-.24)
  outline.absarc(0,-.37,.145,2,1.12,false)
  outline.lineTo(.055,.26)
  outline.lineTo(.15,.36)
  outline.lineTo(.15,.53)
  outline.lineTo(.074,.57)
  outline.lineTo(.074,.423)
  outline.lineTo(0,.38)
  outline.lineTo(-.075,.425)
  outline.lineTo(-.075,.56)
  outline.lineTo(-.16,.49)
  outline.lineTo(-.16,.365)
  outline.closePath()
  const hole = new T.Path()
  hole.absarc(0,-.37,.075,0,Math.PI*2,true)
  outline.holes.push(hole)
  const spanner = new T.ExtrudeGeometry(outline,{depth:.036,bevelEnabled:true,bevelSegments:2,bevelSize:.009,bevelThickness:.009})
  spanner.rotateX(-Math.PI/2)
  const socketShape = new T.Shape()
  socketShape.absarc(0,0,.13,0,Math.PI*2,false)
  const hex = new T.Path()
  for(let j=0;j<=6;j++){
    const a=-j*Math.PI/3
    const x=Math.cos(a)*.086,y=Math.sin(a)*.086
    if(j===0) hex.moveTo(x,y)
    else hex.lineTo(x,y)
  }
  socketShape.holes.push(hex)
  const socket = new T.ExtrudeGeometry(socketShape,{depth:.17,bevelSize:.008,bevelThickness:.008,bevelSegments:2})
  socket.rotateX(-Math.PI/2)
  const shaft = new T.CylinderGeometry(.023,.023,.52,12)
  shaft.rotateX(Math.PI/2)
  const handle = new T.CylinderGeometry(.082,.10,.35,8)
  handle.rotateX(Math.PI/2)
  const labels: T.CanvasTexture[] = []
  const drawers = stack.map((domain,index) => {
    const drawer = new T.Group()
    drawer.position.y = 1.10-index*.447
    cabinet.add(drawer)
    box(drawer,4.11,.14,1.86,foam,0,-.10,0)
    box(drawer,4.15,.405,.10,enamel,0,0,.98)
    const label = document.createElement("canvas")
    label.width = 512
    label.height = 84
    const ink = label.getContext("2d")!
    ink.fillStyle = "#deded3"
    ink.fillRect(0, 0, label.width, label.height)
    ink.fillStyle = "#1c222c"
    ink.font = "bold 34px monospace"
    ink.textBaseline = "middle"
    ink.fillText(String(index + 1).padStart(2, "0") + " / " + domain.group.toUpperCase(), 12, 43, 485)
    const texture = new T.CanvasTexture(label)
    texture.colorSpace = T.SRGBColorSpace
    labels.push(texture)
    part(drawer, new T.PlaneGeometry(.93,.155), new T.MeshStandardMaterial({map:texture, roughness:.8}), -1.45,0,1.036)
    for(const x of [-2.01,2.01]) box(drawer,.065,.22,1.89,steel,x,-.04,0)
    box(drawer,4.06,.20,.07,trim,0,-.04,-.90)
    for(const x of [-.78,.78]) box(drawer,.10,.11,.20,steel,x,.02,1.10)
    box(drawer,1.65,.09,.11,steel,0,.035,1.20)
    domain.items.forEach((_,i) => {
      const x=(i-(domain.items.length-1)/2)*.48
      if((i+index)%3===0){
        part(drawer,socket,steel,x,-.025,.27)
        part(drawer,socket,steel,x,-.025,-.22).scale.setScalar(.84)
      } else if((i+index)%3===1){
        const tool=part(drawer,spanner,steel,x,.005,0)
        tool.rotation.y=.13
      } else {
        part(drawer,shaft,steel,x,.067,-.16)
        part(drawer,handle,grip,x,.067,.26)
      }
    })
    return drawer
  })
  const shadow=new T.Mesh(new T.PlaneGeometry(20,20),new T.ShadowMaterial({opacity:.23}))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=-1.93
  shadow.receiveShadow=true
  scene.add(shadow)
  const reduced=matchMedia("(prefers-reduced-motion: reduce)")
  let raf=0, visible=false, previous=0, yaw=0, pointer:number|null=null, lastX=0
  function draw(now:number){
    raf=0
    const dt=Math.min(.05,(now-previous)/1000)
    previous=now
    const t=reduced.matches?1:1-Math.exp(-dt*6)
    let moving=false
    drawers.forEach((drawer,index)=>{
      const target=index===getActive()?1.65:0
      drawer.position.z=T.MathUtils.lerp(drawer.position.z,target,t)
      moving ||= Math.abs(drawer.position.z-target)>.001
    })
    cabinet.rotation.y=T.MathUtils.lerp(cabinet.rotation.y,yaw,t)
    renderer.render(scene,camera)
    if(moving || Math.abs(cabinet.rotation.y-yaw)>.001) refresh()
  }
  function refresh(){if(visible&&!raf) raf=requestAnimationFrame(draw)}
  function resize(){
    const w=canvas.clientWidth,h=Math.max(1,canvas.clientHeight),aspect=w/h
    const extent=Math.max(2.52,3.25/Math.max(.1,aspect))
    camera.left=-extent*aspect;camera.right=extent*aspect
    camera.top=extent;camera.bottom=-extent
    camera.updateProjectionMatrix()
    renderer.setSize(w,h,false)
    refresh()
  }
  const ro=new ResizeObserver(resize)
  ro.observe(canvas)
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()})
  io.observe(canvas)
  function down(e:PointerEvent){if(!e.isPrimary||e.button!==0)return;pointer=e.pointerId;lastX=e.clientX;canvas.setPointerCapture(pointer)}
  function move(e:PointerEvent){if(pointer!==e.pointerId)return;yaw=T.MathUtils.clamp(yaw+(e.clientX-lastX)*.009,-1.1,1.1);lastX=e.clientX;refresh()}
  function up(){pointer=null}
  canvas.addEventListener("pointerdown",down)
  canvas.addEventListener("pointermove",move)
  canvas.addEventListener("lostpointercapture",up)
  resize()
  return {refresh,dispose(){
    io.disconnect();ro.disconnect();cancelAnimationFrame(raf)
    canvas.removeEventListener("pointerdown",down);canvas.removeEventListener("pointermove",move);canvas.removeEventListener("lostpointercapture",up)
    const geometries=new Set<T.BufferGeometry>(), materials=new Set<T.Material>()
    scene.traverse(obj=>{if(obj instanceof T.Mesh){geometries.add(obj.geometry);materials.add(obj.material)}})
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose())
    labels.forEach(texture => texture.dispose())
    key.shadow.dispose();env.dispose();renderer.dispose()
  }}
}
