import {layout,contacts,push,plan,overlap} from './plan.js'
import {thermal,summary} from "./thermal.js"
import {init} from './scene.js'
import {room,faces,len,valid,space,metrics,rnd} from './model.js'
const $=s=>document.getElementById(s),P=$('panel'),num=v=>rnd(v).toLocaleString('pt-BR'),unit=o=>num(o.largura)+' × '+num(o.altura)+' m'
let m={...room(),nome:"Sala"},i=0,j=-1,tab=0,cut=false,history=[],moving=true,timer
let rooms=[m],active=0

let levels=[layout(rooms)],floor=0,mode=0,map=false,clip
const overlay=document.createElement('div')
overlay.style.cssText='position:absolute;inset:0;background:#eff6f3;display:none'
$('stage').append(overlay)
function snapshot(){history.push(structuredClone({levels,floor,active}));if(history.length>40)history.shift()}
function load(k,n=0){floor=k;rooms=levels[k];active=n;m=rooms[n]||{...room(),nome:'Vazio'};go(4,0)}
function shared(f,n=active){return contacts(rooms).some(e=>e.a===n&&e.face===f||e.b===n&&(e.face+2)%4===f)}
function totals(rs=rooms){
 let area=rs.reduce((s,r)=>s+r.largura*r.profundidade,0),div=contacts(rs).reduce((s,e)=>s+e.area,0)
 return {area,volume:rs.reduce((s,r)=>s+r.largura*r.profundidade*r.altura,0),divisorias:div,perimetroBruto_m2:rs.reduce((s,r)=>s+2*r.altura*(r.largura+r.profundidade),0)-2*div}
}
function place(n,d){
 if(!valid({...rooms[n],...d}))return say('Confira medidas e aberturas.'),render()
 snapshot();Object.assign(rooms[n],d);push(rooms,n);load(floor,n)
}
function insert(f,type='Sala'){
 snapshot()
 let c=type==='Cópia'?structuredClone(m):{...room(type==='Corredor'?8:4,type==='Corredor'?1.5:4,m.altura),nome:type,azimute:m.azimute}
 c.x=(m.x||0)+(f===1?m.largura:f===3?-c.largura:0)
 c.y=(m.y||0)+(f===2?m.profundidade:f===0?-c.profundidade:0)
 if(!rooms.length)c.x=c.y=0
 rooms.push(c);push(rooms,rooms.length-1);load(floor,rooms.length-1)
}
function shape(n){
 snapshot();let x=Math.max(0,...rooms.map(r=>r.x+r.largura)),a=rooms.length
 for(let j=0;j<n;j++)rooms.push({...room(j?2:6,3,m.altura),azimute:m.azimute,x:x+(j===2?4:0),y:j?3:0,nome:(n===2?'L':'U')+' · '+(j+1)})
 load(floor,a)
}
function demo(){
 if(!confirm('Abrir exemplo em outro projeto? Desfazer recupera o anterior.'))return
 snapshot()
 levels=[0,1,2].map(k=>{
 let rs=[]
 for(let n=0;n<4-k;n++){
 let r={...room(5,5,3),nome:'Sala '+(100*k+n+1),x:n*5,y:0}
 r.paredes[0].aberturas.push(space(r,0,'Janela'))
 r.paredes[0].avanco=.6;r.paredes[0].protecao=k===1?'Brise':'Marquise'
 rs.push(r)
 }
 rs.push({...room((4-k)*5,2,3),nome:'Corredor',x:0,y:5})
 return rs
 })
 mode=1;map=false;load(0)
}
function stack(t){
 let a=t===0?[]:t===1?rooms:rooms.filter((r,n)=>$('check'+n).checked)
 if(t===2&&!a.length)return say('Selecione ambientes na lista abaixo.')
 snapshot();levels.splice(floor+1,0,structuredClone(a));map=false;mode=1;load(floor+1)
}
function project(){
 return {formato:'Vao/4',levels,floor,active,resumo:levels.map((rs,k)=>({...totals(rs),paredes:contacts(rs),sobreposicoes:rs.map(r=>(levels[k+1]||[]).map(b=>Math.max(0,overlap(r,b,'x'))*Math.max(0,overlap(r,b,'y'))))}))}
}
function say(s){$('toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',3100)}
let view
try{view=init($('stage'),(f,k=-1,z)=>{if(f===-3)return load(z,k);if(tab===4)return;if(f<0)go(f===-1?0:2);else go(1,f,k)},()=>spin(false))}catch(e){$('toast').textContent='Abra o arquivo no Chrome com WebGL 2 ativado.';throw e}
function spin(b){moving=b;view.spin(b);$('spin').textContent=b?'Ⅱ Pausar':'↻ Girar';$('spin').className=b?'on':''}
function go(t,f=i,k=-1,focus=false){if(!rooms.length)t=4;spin(false);tab=t;i=f;j=k;render();if(focus)view.focus(i);if(t===4&&!map)view.focus(.25,false)}
function edit(fn,k=j,keep=false){
 spin(false);let copy=structuredClone(m);fn(copy,copy.paredes[i],copy.paredes[i].aberturas[j])
 if(!valid(copy)){say('Confira as medidas e o espaço entre os vãos.');render(true);return}
 snapshot();if(history.length>50)history.shift();m=copy;rooms[active]=m;push(rooms,active);for(let r of levels.flat())r.azimute=m.azimute;j=k;render(keep)
}
function add(kind){
 if(kind==='Telhadinho'){edit((_,p)=>(p.protecao='Telhadinho',p.avanco=p.avanco||.9),-2);return}
 let o=space(m,i,kind)
 if(!o)return say('Sem espaço livre. Reduza ou desloque uma abertura.')
 edit((_,p)=>p.aberturas.push(o),m.paredes[i].aberturas.length)
}
const roofs=['Em aberto','Forro PVC + telha de fibrocimento','Laje exposta','Pavimento acima'],bases=['A confirmar','Solo','Pavimento inferior','Exterior'],contact=['A confirmar','Exterior','Sala climatizada','Sala sem climatização','Corredor']
const drawings=['M4 4H28V23H4ZM16 4V23M2 26H30','M7 27V2H25V27M19 15h2M4 27H28','M2 13L6 5H26L30 13ZM4 13V16H28V13M7 16V25M25 16V25M11 5L9 13M21 5L23 13M16 5V13']
function render(keep=false){
 let old=P.scrollTop,l=len(m,i),p=m.paredes[i],o=p.aberturas[j],q=metrics(m),f=q.faces[i],fields=[],actions=[]
 function btn(s,fn,c='',id=''){return '<button id="'+id+'" class="'+c+'" data-a="'+(actions.push(fn)-1)+'">'+s+'</button>'}
 function field(title,key,val,min=.05,max=30,step=.01){
 return '<label>'+title+'<input type="number" inputmode="decimal" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'" data-f="'+(fields.push([key,min,max])-1)+'"></label>'
 }
 function options(title,key,arr,val){return '<label>'+title+'<select data-f="'+(fields.push([key])-1)+'">'+arr.map(s=>'<option '+(val===s?'selected':'')+'>'+s+'</option>').join('')+'</select></label>'}
 let s='',row=(v,c='')=>'<div class="row '+c+'">'+v+'</div>',title=t=>'<h2>'+t+'</h2>',note=v=>'<p>'+v+'</p>'
 const tabs=['Sala','Paredes','Cobertura','Ficha','Pavimento']
 $('tabs').innerHTML=tabs.map((t,n)=>btn(t,()=>go(n),tab===n?'active':'')).join('')
 $('info').innerHTML=num(q.piso_m2)+' m² &nbsp;·&nbsp; '+num(q.volume_m3)+' m³<small>'+[m.largura,m.profundidade,m.altura].map(num).join(' × ')+' m</small>'
 $('cut').textContent=cut?'Ver topo':'Sem teto';$('cut').style.display=m.topo===roofs[0]?'none':''
 $('undo').disabled=!history.length
 const cards=()=>row(['Janela','Porta','Telhadinho'].map((v,n)=>btn('<svg width="36" height="30" viewBox="0 0 32 30"><path d="'+drawings[n]+'" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"/></svg>+ '+v,()=>add(v))).join(''),'cards')
 if(tab===0){
 s='<div class="row" style="margin-top:0;align-items:center">'+title('Dimensões')+'<button id="new">＋ Novo projeto</button></div>'+note('Toque em uma parede para inserir portas e janelas. Arraste para girar a sala.')+row(field('Largura (m)','largura',m.largura,1,60)+field('Profund. (m)','profundidade',m.profundidade,1,60)+field('Pé-direito (m)','altura',m.altura,2.4,8))
 s+=row(btn('Editar parede da frente →',()=>go(1,0,-1,true),'main'))+'<h3>Implantação</h3>'+row(field('Azimute da frente (°)','azimute',m.azimute,0,359.99)+options('Abaixo do piso','piso',bases,m.piso))+note('Norte = 0°, leste = 90°. Girar a câmera não altera o azimute. Medidas internas, em metros.')
 s+='<label>Nome do ambiente<input type="text" maxlength="60" id="label"></label>'
 }else if(tab===4){
 let t=totals()
 s=row(levels.map((_,k)=>btn(k?'P'+k:'Térreo',()=>load(k),floor===k?'on':'')).join(''),'floors')
 s+=row(btn(map?'Ver 3D':'Mover na planta',()=>{map=!map;go(4)},'main')+btn('Isolar',()=>{map=false;mode=0;go(4)},!mode&&!map?'on':'')+btn('Prédio',()=>{map=false;mode=1;go(4)},mode===1&&!map?'on':'')+btn('Transp.',()=>{map=false;mode=2;go(4)},mode===2&&!map?'on':''),'faces')
 if(rooms.length)s+=row(btn('Posição X/Y',()=>{
 let x=prompt('X em metros',m.x);if(x===null)return
 let y=prompt('Y em metros',m.y);if(y===null)return
 x=Number(x.replace(',','.'));y=Number(y.replace(',','.'))
 if(Number.isFinite(x)&&Number.isFinite(y))place(active,{x,y})
 })+btn('Exemplo 3 pisos',demo))
 s+=note(map?'Arraste os módulos. O ponto laranja redimensiona em malha de 10 cm. Interferências deslocam vizinhos.':'Toque no 3D para selecionar. Ativo em verde. Coberturas ocultas.')
 if(rooms.length)s+=row(btn('Editar nº '+(active+1),()=>go(0),'main')+btn('Duplicar',()=>insert(1,'Cópia'))+btn('Excluir',()=>{snapshot();rooms.splice(active,1);load(floor)}))
 s+=row(btn('+ Sala',()=>insert(1))+btn('+ Corredor',()=>insert(0,'Corredor'))+btn('+ L',()=>shape(2))+btn('+ U',()=>shape(3)))
 s+='<h3>Adicionar andar acima</h3>'+row(btn('Vazio',()=>stack(0))+btn('Duplicar piso',()=>stack(1))+btn('Só marcados',()=>stack(2)),'faces')
 rooms.forEach((r,n)=>s+=row('<input style="flex:0 0 23px" type=checkbox id="check'+n+'">'+btn((n+1)+' · '+r.nome.replaceAll('&','&amp;').replaceAll('<','&lt;')+' · '+num(r.largura)+' × '+num(r.profundidade),()=>load(floor,n),active===n?'sel':'')))
 s+=note('Neste piso · '+num(t.volume)+' m³ · Divisórias '+num(t.divisorias)+' m² · Perímetro bruto '+num(t.perimetroBruto_m2)+' m²')
 s+=contacts(rooms).map(e=>note('Nº '+(e.a+1)+' ↔ '+(e.b+1)+' · '+num(e.comprimento)+' m compartilhados')).join('')
 s+=note('L e U são conjuntos de módulos independentes. Revise vãos em paredes que passaram a compartilhar trechos.')
 if(levels.length>1)s+=row(btn('Excluir pavimento atual',()=>{if(confirm('Excluir este andar?')){snapshot();levels.splice(floor,1);load(0)}},'danger'))
 }else if(tab===1){
 if(j===-1){
 s=row(faces.map((v,n)=>btn(v,()=>go(1,n,-1,true),n===i?'on':'')).join(''),'faces')+title(faces[i]+' · '+num(l)+' m')+note(num(f.opaca_m2)+' m² de parede opaca &nbsp;·&nbsp; '+num(f.vaos_m2)+' m² de vãos')+cards()+options('Do outro lado','contato',contact,p.contato)
 s+='<h3>Elementos ('+(p.aberturas.length+Number(!!p.avanco))+')</h3>'+p.aberturas.map((v,k)=>btn(v.tipo+' '+(k+1)+' <small>'+unit(v)+' &nbsp; ›</small>',()=>go(1,i,k),'item')).join('')+(p.avanco?btn('Telhadinho <small>'+num(p.avanco)+' m &nbsp; ›</small>',()=>go(1,i,-2),'item'):'')
 if(!p.avanco&&!p.aberturas.length)s+=note('Parede livre. Escolha um elemento acima.')
 }else{
 s=btn('‹ '+faces[i]+' · adicionar ou trocar elemento',()=>go(1),'','back')
 if(o){
 s+=title(o.tipo+' '+(j+1)+' · '+num(o.altura*o.largura)+' m²')+row(field('Largura (m)','largura',o.largura,.2)+field('Altura (m)','altura',o.altura,.2,8))+row(field('Da esquerda (m)','x',o.x)+(o.tipo==='Janela'?field('Peitoril (m)','peitoril',o.peitoril,0,8):''))
 let left=.05,right=l-o.largura-.05
 for(let a of p.aberturas)if(a.x<o.x)left=Math.max(left,a.x+a.largura+.05);else if(a.x>o.x)right=Math.min(right,a.x-o.largura-.05)
 s+='<input aria-label="Posição" id="range" type="range" min="'+rnd(left)+'" max="'+rnd(right)+'" step=".01" value="'+o.x+'">'+note('Posição medida pela esquerda, olhando a parede de fora.')
 }else{
 s+=title(['Brise','Marquise'].includes(p.protecao)?p.protecao:'Telhadinho')+row(field('Projeção horizontal (m)','avanco',p.avanco,.1,4))+note('Abrange a parede inteira, junto ao topo. É independente da cobertura da sala.')
 }
 s+=row(btn('Excluir',()=>edit((_,p)=>o?p.aberturas.splice(j,1):p.avanco=0,-1),'danger')+btn('Concluir',()=>go(1),'main'))+cards()
 }
 if(j===-1){
 if(shared(i))s+=note('Contato com outro ambiente. Confira os vãos no trecho compartilhado.')
 s+=row(btn('Vista da fachada',()=>view.facade(i)))+row(btn('Adicionar sala nesta parede',()=>insert(i)))+row(btn('Copiar vãos',()=>{clip=structuredClone(p.aberturas);say('Vãos copiados')} )+btn('Colar vãos',()=>{if(!clip)return say('Copie uma parede primeiro');if(!p.aberturas.length||confirm('Substituir aberturas?'))edit((_,p)=>p.aberturas=structuredClone(clip))}))
 s+=row(['Brise','Marquise','Telhadinho'].map(v=>btn(v,()=>edit((_,p)=>{p.protecao=v;p.avanco=v==='Brise'?.35:1},-2))).join(''),'faces')
 }
 }else if(tab===2){
 s=title('Acima da sala')+note('O pé-direito termina na face interna do teto.')+roofs.map(r=>btn(r+(m.topo===r?' ✓':''),()=>{cut=false;edit(m=>m.topo=r)},'item '+(r===m.topo?'sel':''))).join('')
 s+=note('Cobertura esquemática. O pavimento superior indica a vizinhança e não entra no volume da sala. Para editar a proteção da janela, escolha a parede e toque em Telhadinho.')
 }else{
 s=title('Ficha da sala')+note('Piso '+num(q.piso_m2)+' m² · Volume '+num(q.volume_m3)+' m³')+'<table><tr><th>Face</th><th>Bruta</th><th>Vãos</th><th>Opaca</th></tr>'+q.faces.map(f=>'<tr><td>'+f.nome+'</td><td>'+num(f.bruta_m2)+'</td><td>'+num(f.vaos_m2)+'</td><td>'+num(f.opaca_m2)+'</td></tr>').join('')+'<tr><th>Total m²</th>'+['bruta_m2','vaos_m2','opaca_m2'].map(k=>'<th>'+num(q.faces.reduce((s,a)=>s+a[k],0))+'</th>').join('')+'</tr></table>'
 s+='<p class="hint">Topo · '+m.topo+'<br>Piso · '+m.piso+'<br>Azimute inicial de 0° e medidas de partida são exemplos. Confira antes de usar.</p>'
 m.paredes.forEach((p,n)=>{s+=btn(faces[n]+' · '+num(q.faces[n].azimute)+'° <small>'+(shared(n)?'Divisória':p.contato)+' ›</small>',()=>go(1,n,-1,true),'item')+note(p.aberturas.map(v=>v.tipo+' '+unit(v)+' · '+num(v.x)+' m da esquerda'+(v.peitoril?' · peitoril '+num(v.peitoril)+' m':'')).concat(p.avanco?['Telhadinho · projeção '+num(p.avanco)+' m']:[]).join('<br>')||'Sem aberturas')})
 s+=note('Salvar baixa um JSON editável. Use Abrir para continuar. O arquivo descreve a geometria e não calcula a carga térmica.')
 }
 if(tab===1&&j!==-2){
 let target=o||p,A=o?o.largura*o.altura:f.opaca_m2
 let link=btn('Propriedades térmicas  ↗',()=>thermal(o?.tipo||'Parede',A,target.termica,d=>edit((_,p,o)=>(o||p).termica=d,j,true)),'item sel')+(target.termica?note(summary(target.termica,A)):'' )
 let pos=s.indexOf('<h2>'),end=s.indexOf('</h2>',pos)+5
 s=s.slice(0,end)+link+s.slice(end)
 }
 P.innerHTML=s;P.scrollTop=keep?old:0
 let identity=document.createElement('small');identity.textContent=m.nome;$('info').prepend(identity)
 if(tab===0){
 $('new').onclick=()=>$('selectRoom').showModal()
 $('label').value=m.nome
 $('label').onchange=e=>edit(m=>m.nome=e.target.value.trim()||'Sala',j,true)
 }
 document.querySelectorAll('[data-a]').forEach(b=>b.onclick=actions[b.dataset.a])
 P.querySelectorAll('[data-f]').forEach(b=>b.onchange=()=>{
 let [key,a,z]=fields[b.dataset.f],val=a===undefined?b.value:rnd(b.valueAsNumber)
 if(a!==undefined&&!(val>=a&&val<=z)){say('Use um valor entre '+num(a)+' e '+num(z)+'.');render(true);return}
 edit((m,p,o)=>(tab===1?o||p:m)[key]=val,j,true)
 })
 let range=$('range')
 if(range){
 range.oninput=()=>{let c=structuredClone(m);c.paredes[i].aberturas[j].x=+range.value;view.build(c,i,j,cut);P.querySelectorAll('[data-f]')[2].value=range.value}
 range.onchange=()=>edit((_,p,o)=>o.x=+range.value,j,true)
 }
 overlay.style.display=tab===4&&map?'block':'none'
 if(tab===4){
 if(map)plan(overlay,rooms,active,place);else view.row(levels,floor,active,mode)
 $('info').textContent='P'+floor+' · '+num(totals().area)+' m² / '+num(levels.reduce((s,r)=>s+totals(r).area,0))+' m²'
 $('cut').style.display='none'
 }else view.build(m,tab===1?i:-1,j,cut)
}
$('spin').onclick=()=>spin(!moving)
$('front').onclick=()=>{spin(false);view.focus(0)}
$('top').onclick=()=>{spin(false);cut=true;render(true);view.focus(0,true)}
$('cut').onclick=()=>{cut=!cut;render(true)}
$('plus').onclick=()=>view.zoom(1.2);$('minus').onclick=()=>view.zoom(1/1.2)
$('undo').onclick=()=>{if(history.length){let h=history.pop();levels=h.levels;let t=tab;load(h.floor,h.active);if(t!==4)go(t)}}
$('save').onclick=()=>{
 let a=document.createElement('a');a.download=m.nome.replace(/[^a-zA-Z0-9_-]/g,'_')+'-'+Date.now()+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(project(),null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);say('Use Abrir para retomar o arquivo JSON.')
}
$('open').onclick=()=>$('local').click()
$('local').onchange=async e=>{
 try{let file=e.target.files[0];if(!file)return;if(file.size>10000000)throw Error()
 let c=JSON.parse(await file.text()),ls=c.formato==='Vao/4'?c.levels:[layout(c.formato==='Vao/2'?c.rooms:[c])]
 if(!ls.length||!ls.every(rs=>Array.isArray(rs)&&rs.every(r=>valid(r)&&Number.isFinite(r.x)&&Number.isFinite(r.y)&&typeof r.nome==='string'&&contact.includes(r.paredes[0].contato)&&roofs.includes(r.topo)&&bases.includes(r.piso))))throw Error()
 snapshot();levels=ls;cut=false;let k=Number.isInteger(c.floor)&&ls[c.floor]?c.floor:0;load(k,Number.isInteger(c.active)&&ls[k][c.active]?c.active:0)
 if(ls.length===1&&rooms.length===1)go(0)
 }catch{say('Arquivo inválido. Selecione um JSON salvo pelo Vão.')}finally{e.target.value=''}
}
$('cancel').onclick=()=>$('selectRoom').close()
for(let [nome,w,d,h] of [['Sala',5,4,2.8],['Quarto',3.5,3,2.7],['Sala de aula',8,7,3.2],['Laboratório',9,6,3.5],['Escritório',6,4,3]]){
 let b=document.createElement('button');b.className='item';b.innerHTML=nome+'<small>'+[w,d,h].map(num).join(' × ')+' m</small>'
 b.onclick=()=>{snapshot();m={...room(w,d,h),nome};rooms=layout([m]);levels=[rooms];floor=0;active=0;cut=false;$('selectRoom').close();go(0,0,-1,true)}
 $('presets').append(b)
}
render();spin(true)
