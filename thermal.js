const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
const fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:4})
function layer(nome='Material',mm=20,k=1,rho=1800,cp=900){return {nome,mm,k,rho,cp,modo:'Maciça',R:.15,solar:.6,termica:.9,visivel:.6,rugosidade:'MediumRough'}}
function start(tipo){return {modelo:tipo==='Janela'?'Vidro':'Camadas',origem:'Exemplo',fonte:'',U:tipo==='Janela'?5.7:2,SHGC:.75,TV:.8,escopo:'Conjunto com caixilho',Rse:.04,Rsi:.13,camadas:tipo==='Porta'?[layer('Madeira',35,.15,600,1600)]:[layer('Reboco externo'),layer('Núcleo equivalente',140,.7,1200,850),layer('Reboco interno')]}}
function result(d,A){
 let R=0,C=0,incomplete=false
 if(d.modelo==='Camadas'){
 R=d.Rse+d.Rsi
 for(let l of d.camadas)if(l.modo==='Maciça'){R+=l.mm/1000/l.k;C+=l.mm*l.rho*l.cp/1e6}else{R+=l.R;incomplete=true}
 }
 let U=R?1/R:d.U
 return {U,UA:U*A,R,C,incomplete}
}
export function summary(d,A){
 let r=result(d,A)
 return esc(d.origem)+' · U '+fmt(r.U)+' W/(m²·K) · UA '+fmt(r.UA)+' W/K'+(d.modelo==='Vidro'?' · SHGC '+fmt(d.SHGC):'')
}
export function thermal(tipo,A,prior,save){
 let dlg=document.createElement('dialog');document.body.append(dlg)
 dlg.style.cssText='width:min(96vw,570px);padding:0;max-height:93dvh'
 dlg.innerHTML='<form id="tf"><div style="padding:18px" id="bodyT"></div><footer style="position:sticky;bottom:0;background:#eff7f5;padding:10px 16px;border-top:1px solid #bedad3"><div id="resT" style="font-size:13px"></div><div class="row" style="margin-bottom:0"><button type="button" id="cancelT">Cancelar</button><button class="main">Aplicar</button></div></footer></form>'
 dlg.onclose=()=>dlg.remove()
 let d=structuredClone(prior||start(tipo)),form=$('tf')
 $('cancelT').onclick=()=>dlg.close()
 function update(){
 if(!form.checkValidity()){$('resT').textContent='Confira os campos indicados.';return}
 let r=result(d,A)
 $('resT').innerHTML='<b>'+summary(d,A)+'</b>'+(r.R?'<br>R total '+fmt(r.R)+' m²·K/W · C '+fmt(r.C)+' kJ/(m²·K)'+(r.incomplete?' (parcial)':''):'')
 }
 function draw(){
 let fields=[],acts=[]
 function f(obj,k,t,low=0,high=1e7){
 let id=fields.push([obj,k])-1
 let content=Array.isArray(low)?'<select data-id="'+id+'">'+low.map(v=>'<option '+(obj[k]===v?'selected':'')+'>'+v+'</option>').join('')+'</select>':'<input data-id="'+id+'" '+(low===null?'maxlength="130"':'required type="number" inputmode="decimal" step="any" min="'+low+'" max="'+high+'"')+' value="'+esc(obj[k])+'">'
 return '<label>'+t+content+'</label>'
 }
 const F=(...args)=>f(d,...args),row=v=>'<div class="row">'+v+'</div>',act=(t,cb)=>'<button type="button" data-do="'+(acts.push(cb)-1)+'">'+t+'</button>'
 let s='<h2>'+tipo+' · '+fmt(A)+' m²</h2><p>Propriedades térmicas · unidades SI. Os valores iniciais são ilustrativos. Confira cada campo antes de usar.</p>'
 s+=F('origem','Origem dos dados',['Exemplo','Estimativa','Ficha técnica','Ensaio','Referência bibliográfica'])+row(F('fonte','Referência, produto ou observações',null))
 if(tipo!=='Janela')s+=F('modelo','Caracterização',tipo==='Porta'?['Camadas','U global','Vidro']:['Camadas','U global'])
 if(d.modelo==='Camadas'){
 s+='<h3>Do lado externo para o interno</h3><p>Condução unidimensional em série. Para material vazado, use propriedades equivalentes. C soma a capacidade por área das camadas com massa.</p>'
 d.camadas.forEach((l,n)=>{
 const L=(...args)=>f(l,...args)
 s+='<div class="hint"><b>Camada '+(n+1)+'</b>'+row(L('nome','Material',null)+L('modo','Tipo',['Maciça','Só resistência']))+(l.modo==='Maciça'?row(L('mm','Espessura (mm)',.001)+L('k','λ (W/m·K)',.00001))+row(L('rho','ρ (kg/m³)',.001)+L('cp','cₚ (J/kg·K)',.001)):row(L('R','R da camada (m²·K/W)',.00001)))+'<details><summary>Superfície e radiação</summary>'+row(L('solar','α solar',0,1)+L('termica','ε térmica',0,1)+L('visivel','α visível',0,1))+L('rugosidade','Rugosidade',['VeryRough','Rough','MediumRough','MediumSmooth','Smooth','VerySmooth'])+'<p>As propriedades das faces expostas são as relevantes para o balanço superficial.</p></details>'+row((n?act('↑',()=>d.camadas.splice(n-1,0,d.camadas.splice(n,1)[0])):'')+(n<d.camadas.length-1?act('↓',()=>d.camadas.splice(n+1,0,d.camadas.splice(n,1)[0])):'')+(d.camadas.length>1?act('Retirar',()=>d.camadas.splice(n,1)):''))+'</div>'
 })
 s+=row(act('+ Camada',()=>d.camadas.push(layer())))+'<h3>Resistências superficiais (m²·K/W)</h3>'+row(F('Rse','Externa')+F('Rsi','Interna'))+'<p>Incluídas no U de referência. Ajuste conforme exposição. Não representam coeficientes dinâmicos de convecção.</p>'
 }else{
 s+=row(F('U','U com filmes superficiais (W/m²·K)',.001,100))
 if(d.modelo==='Vidro')s+=F('escopo','Dados referentes a',['Conjunto com caixilho','Apenas vidro'])+row(F('SHGC','Fator solar SHGC',.001,1)+F('TV','Transm. visível',0,1))+'<p>UA usa a área do vão inteiro. Com dados apenas do vidro, o efeito do caixilho fica fora da estimativa.</p>'
 }
 s+='<p>UA é a condutância em regime permanente. Não inclui infiltração, abertura de portas ou ganhos solares.</p>'
 $('bodyT').innerHTML=s
 form.querySelectorAll('[data-id]').forEach(el=>{
 let [obj,k]=fields[el.dataset.id]
 el.oninput=()=>{obj[k]=el.type==='number'?el.valueAsNumber:el.value;update()}
 if(el.tagName==='SELECT')el.onchange=()=>{obj[k]=el.value;draw()}
 })
 form.querySelectorAll('[data-do]').forEach(el=>el.onclick=()=>{acts[el.dataset.do]();draw()})
 update()
 }
 form.onsubmit=e=>{e.preventDefault();if(d.origem!=='Exemplo'&&!d.fonte.trim()){alert('Registre a origem ou hipótese nas observações.');return}save(d);dlg.close()}
 draw();dlg.showModal()
}
