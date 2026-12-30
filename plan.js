export function layout(rs){
 let x=0
 for(let r of rs){r.x??=x;r.y??=0;x=r.x+r.largura}
 return rs
}
const end=(r,k)=>r[k]+r[k==='x'?'largura':'profundidade']
export function overlap(a,b,k){return Math.round(1000*(Math.min(end(a,k),end(b,k))-Math.max(a[k],b[k])))/1000}
export function contacts(rs){
 let edges=[]
 rs.forEach((a,i)=>rs.slice(i+1).forEach((b,j)=>{
 for(let [k,l,f] of [['x','y',1],['y','x',2]]){
 let w=overlap(a,b,l)
 if(w<=0)continue
 let side=Math.abs(end(a,k)-b[k])<.0001?f:Math.abs(end(b,k)-a[k])<.0001?(f+2)%4:-1
 if(side>=0)edges.push({a:i,b:i+j+1,face:side,inicio:Math.max(a[l],b[l]),comprimento:w,area:w*Math.min(a.altura,b.altura)})
 }
 }))
 return edges
}
export function push(rs,n){
 let done=[rs[n]]
 for(let b of rs)if(b!==rs[n]){
 for(let a of done)if(overlap(a,b,'x')>0&&overlap(a,b,'y')>0){
 let choices=['x','y'].flatMap(k=>[Math.max(...done.map(r=>end(r,k))),Math.min(...done.map(r=>r[k]))-(end(b,k)-b[k])].map(v=>[k,v,Math.abs(v-b[k])]))
 for(let k of ['x','y'])for(let v of [end(a,k),a[k]-(end(b,k)-b[k])]){
 let c={...b,[k]:v}
 if(done.every(r=>overlap(r,c,'x')<=0||overlap(r,c,'y')<=0))choices.push([k,v,Math.abs(v-b[k])])
 }
 let [k,v]=choices.sort((u,v)=>u[2]-v[2])[0];b[k]=+v.toFixed(3)
 }
 done.push(b)
 }
}
export function plan(el,rs,n,move){
 let lo=k=>Math.min(0,...rs.map(r=>r[k]))-1,hi=k=>Math.max(4,...rs.map(r=>end(r,k)))+1
 let x=lo('x'),y=lo('y'),w=hi('x')-x,h=hi('y')-y
 let a=Math.max(w,h)/33
 el.innerHTML='<svg style="width:100%;height:100%;touch-action:none" viewBox="'+[x,y,w,h].join(' ')+'"><defs><pattern id="mesh" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M0 1V0H1" fill="none" stroke="#a0b9b4" stroke-width=".025"/></pattern></defs><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="url(#mesh)"/>'+rs.map((r,j)=>'<g data-r="'+j+'" transform="translate('+r.x+' '+r.y+')"><rect width="'+r.largura+'" height="'+r.profundidade+'" fill="'+(j===n?'#96dfcb':'#fffdfa')+'" stroke="#14544b" stroke-width=".07"/><text x="'+r.largura/2+'" y="'+r.profundidade/2+'" text-anchor="middle" font-size="'+Math.min(a,r.largura/4)+'">'+(j+1)+'</text><circle cx="'+r.largura+'" cy="'+r.profundidade+'" r="'+a*.39+'" fill="#cc6024"/></g>').join('')+'</svg>'
 let svg=el.firstChild
 svg.querySelectorAll('g').forEach((g,j)=>{
 g.onpointerdown=e=>{
 let r=rs[j],start=[e.clientX,e.clientY],scale=svg.getScreenCTM().a,resize=e.target.tagName==='circle',u=r.x,v=r.y
 g.setPointerCapture(e.pointerId)
 g.onpointermove=t=>{
 let snap=(k,v)=>{let z=Math.round(v*10)/10
 if(!resize)for(let b of rs)if(b!==r)for(let p of [b[k],end(b,k),b[k]+r[k]-end(r,k),end(b,k)+r[k]-end(r,k)])if(Math.abs(p-v)<.12)return +p.toFixed(3)
 return z}
 u=snap('x',(resize?r.largura:r.x)+(t.clientX-start[0])/scale)
 v=snap('y',(resize?r.profundidade:r.y)-(t.clientY-start[1])/scale)
 if(resize){g.firstChild.setAttribute('width',Math.max(.5,u));g.firstChild.setAttribute('height',Math.max(.5,v))}
 else g.setAttribute('transform','translate('+u+' '+v+')')
 }
 g.onpointerup=t=>{g.onpointermove=null;move(j,Math.hypot(t.clientX-start[0],t.clientY-start[1])<4?{}:resize?{largura:u,profundidade:v}:{x:u,y:v})}
 }
 })
 svg.style.transform='scaleY(-1)'
 svg.querySelectorAll('text').forEach(t=>t.setAttribute('transform','translate(0 '+2*t.getAttribute('y')+') scale(1 -1)'))
}
