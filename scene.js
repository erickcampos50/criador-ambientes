import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {len} from './model.js'
export function init(el,select,stop){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}),canvas=renderer.domElement
 el.prepend(canvas)
 renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 let scene=new T.Scene(),cam=new T.OrthographicCamera(-5,5,5,-5,.01,500)
 cam.position.set(25,27,46)
 let controls=new OrbitControls(cam,canvas)
 controls.enablePan=false;controls.minZoom=.45;controls.maxZoom=4;controls.autoRotateSpeed=.65;controls.maxPolarAngle=1.53;controls.minPolarAngle=.03
 controls.addEventListener('start',stop)
 const sky=new T.HemisphereLight(0xfffaff,0xc5cad6,1.9),sun=new T.DirectionalLight(0xfff3de,2.2)
 sun.position.set(-18,32,18);sun.castShadow=true
 sun.shadow.mapSize.set(2048,2048)
 scene.add(sky,sun)
 let model=new T.Group();scene.add(model)
 let grid=new T.GridHelper(90,180,0x8ea29f,0x8ea29f);grid.material.transparent=true;grid.material.opacity=.15;grid.position.y=-.22;scene.add(grid)
 let floor=new T.Mesh(new T.PlaneGeometry(110,110),new T.ShadowMaterial({opacity:.135}))
 floor.rotation.x=-Math.PI/2;floor.position.y=-.21;floor.receiveShadow=true;scene.add(floor)
 let dim=8,H=3,dirty=true,aim
 function size(){
 let w=el.clientWidth,h=el.clientHeight
 renderer.setSize(w,h);let sy=Math.max(dim*.68,dim*.67*h/w)
 cam.left=-sy*w/h;cam.right=-cam.left;cam.top=sy;cam.bottom=-sy;cam.updateProjectionMatrix();dirty=true
 }
 new ResizeObserver(size).observe(el)
 controls.addEventListener('change',()=>dirty=true)
 let prev,ray=new T.Raycaster()
 canvas.onpointerdown=e=>{aim=null;prev=[e.clientX,e.clientY]}
 canvas.onpointerup=e=>{
 if(!prev||Math.hypot(e.clientX-prev[0],e.clientY-prev[1])>5)return
 let r=canvas.getBoundingClientRect()
 ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},cam)
 let obj=ray.intersectObjects(model.children,true)[0]?.object
 if(obj)select(...obj.userData.hit)
 }
 let last=0
 renderer.setAnimationLoop(ms=>{
 let dt=Math.min(.08,(ms-last)/1000);last=ms
 if(aim){
 cam.position.lerp(aim,1-Math.exp(-dt*8));if(cam.position.distanceTo(aim)<.04)aim=null
 }
 controls.update(dt)
 if(dirty){renderer.render(scene,cam);dirty=false}
 })
 function focus(i=0,top=false){
 let a=i*Math.PI/2+(top?.001:.22)
 aim=new T.Vector3(50*Math.sin(a),top?2300:23,50*Math.cos(a)).normalize().multiplyScalar(58).add(controls.target)
 cam.zoom=1;cam.updateProjectionMatrix();dirty=true
 }
 function build(m,sel,idx,cut){
 model.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});model.clear()
 let w=m.largura,d=m.profundidade,h=m.altura,roof=m.topo!=='Em aberto'&&!cut,high=m.topo.includes('Pavimento'),slope=m.topo.includes('PVC'),e=roof?(high?h:slope?.38+d*.10:.14):0
 H=h+e;dim=Math.max(Math.hypot(w,d)+.45+Math.max(...m.paredes.map(p=>p.avanco)),.7*Math.hypot(w,d)+H*.87)
 let dy=H*.46-controls.target.y;cam.position.y+=dy;controls.target.y+=dy
 let sc=sun.shadow.camera;sc.left=sc.bottom=-dim;sc.right=sc.top=dim;sc.far=120;sc.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.012
 function box(parent,hit,x,y,z,b,t,l,col){
 if(Math.min(b,t,l)<=.0001)return
 let mesh=new T.Mesh(new T.BoxGeometry(b,t,l),new T.MeshStandardMaterial({color:col,roughness:.87}))
 mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;mesh.userData.hit=hit;parent.add(mesh);return mesh
 }
 const ink=0x314448,accent=0xe46232
 box(model,[-1],0,-.112,0,w+.34,.19,d+.34,0x8a918e)
 box(model,[-1],0,-.024,0,w,.045,d,0xd7b893)
 for(let k=.26;k<d;k+=.26)box(model,[-1],0,0,k-d/2,w,.003,.009,0xba9975)
 m.paredes.forEach((p,i)=>{
 let a=i*Math.PI/2,L=len(m,i),R=len(m,i+1)/2,g=new T.Group()
 model.add(g);g.rotation.y=a;g.position.set(R*Math.sin(a),0,R*Math.cos(a))
 let wall=[i],paint=sel===i&&idx===-1?0xaddcd4:0xf7f2e6
 function part(x,b,base,t){box(g,wall,x+b/2-L/2,base+t/2,.06,b,t,.12,paint)}
 let r=-.06
 for(let o of [...p.aberturas].sort((a,b)=>a.x-b.x)){
 let j=p.aberturas.indexOf(o),hit=[i,j],b=o.largura,t=o.altura,z=o.peitoril,x=o.x+b/2-L/2,y=z+t/2
 part(r,o.x-r,0,h);part(o.x,b,0,z);part(o.x,b,z+t,h-z-t);r=o.x+b
 let f=sel===i&&idx===j?accent:ink
 for(let s of [-1,1]){
 box(g,hit,x+s*(b/2-.025),y,.061,.05,t,.178,f)
 box(g,hit,x,y+s*(t/2-.025),.061,b,.05,.178,f)
 }
 if(o.tipo==='Janela'){
 let glass=box(g,hit,x,y,.065,b-.08,t-.08,.025,0x66b8c1)
 glass.material.transparent=true;glass.material.opacity=.68;glass.castShadow=false
 box(g,hit,x,y,.07,.04,t,.105,f);box(g,hit,x,z,.08,b+.05,.045,.26,0xd1d5d3)
 }else{
 box(g,hit,x,y,.062,b-.08,t-.08,.065,0xbd6437)
 for(let k=.15;k<t-.08;k+=.19)box(g,hit,x,z+k,.096,b-.11,.009,.004,0x904322)
 box(g,hit,x+b*.31,y,.15,.045,.22,.065,ink)
 }
 }
 part(r,L+.06-r,0,h)
 box(g,wall,0,h+.006,.06,L+.12,.025,.125,sel===i?0x0d9488:0xdedcd4)
 if(p.avanco){
 if(p.protecao==='Brise'){
 for(let k=0;k<5;k++)box(g,[i,-2],0,h-.2-k*.27,p.avanco/2+.12,L,.04,p.avanco,0x46747a)
 return
 }
 let q=p.avanco/Math.cos(.085)
 let shade=new T.Group();g.add(shade);shade.position.set(0,h-.055,.115);shade.rotation.x=p.protecao==="Marquise"?0:.085
 box(shade,[i,-2],0,0,q/2,L+.22,.067,q,sel===i&&idx===-2?0x398d86:0x405963)
 for(let k=-L/2;k<=L/2;k+=.22)box(shade,[i,-2],k,.04,q/2,.021,.019,q,0x63828a)
 }
 })
 if(roof){
 let hit=[-2]
 if(slope){
 box(model,hit,0,h+.035,0,w+.24,.07,d+.24,0xfffdf7)
 let g=new T.Group();model.add(g);g.rotation.x=Math.atan(.10);g.position.y=h+.34+d*.05
 box(g,hit,0,0,0,w+.54,.07,(d+.54)*1.005,0x838e94)
 for(let x=-w/2-.2;x<w/2+.23;x+=.125)box(g,hit,x,.04,0,.05,.035,(d+.54)*1.005,0xa4adb1)
 }else{
 box(model,hit,0,h+.09,0,w+.32,.16,d+.32,0xb0b4b2)
 if(high)box(model,hit,0,h+h/2+.17,0,w+.23,h,d+.23,0xc7d8dc)
 }
 }
 size()
 }
 function row(levels,floor,active,mode){
 let root=model,z=0,list=[]
 root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});root.clear()
 levels.forEach((rs,k)=>{
 if(mode!==0||floor===k)rs.forEach((r,n)=>list.push({r,n,k,z:mode?z:0}))
 z+=Math.max(2.4,...rs.map(r=>r.altura))
 })
 let bounds=new T.Box3()
 for(let {r,n,k,z} of list){
 model=new T.Group();root.add(model);build(r,-1,-1,true)
 model.position.set(r.x+r.largura/2,z,-r.y-r.profundidade/2)
 model.traverse(o=>{if(o.material){o.userData.hit=[-3,n,k];if(k===floor&&n===active)o.material.color.lerp(new T.Color(0x00bca4),.55)
 if(k!==floor&&mode===2){o.material.transparent=true;o.material.opacity=.14;o.material.depthWrite=false;o.castShadow=false;o.raycast=()=>{}}}})
 bounds.union(new T.Box3().setFromObject(model))
 }
 model=root
 let center=bounds.getCenter(new T.Vector3())
 root.children.forEach(g=>{g.position.x-=center.x;g.position.z-=center.z})
 cam.position.y+=center.y-controls.target.y;controls.target.y=center.y
 dim=Math.max(5,bounds.getSize(new T.Vector3()).length()+1);size()
}
return {row,build,focus,facade(i){let a=i*Math.PI/2;aim=controls.target.clone().add(new T.Vector3(50*Math.sin(a),2.1,50*Math.cos(a)));dirty=true},spin(v){aim=null;controls.autoRotate=v},zoom(s){cam.zoom=T.MathUtils.clamp(cam.zoom*s,.45,4);cam.updateProjectionMatrix();dirty=true}}
}
