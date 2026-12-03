const hud=document.getElementById('hud');
const serverBrand=document.getElementById('serverBrand');
const byId=(id)=>document.getElementById(id);
const moneyFormatter=new Intl.NumberFormat('en-US');
function render(data){
  if(!data||typeof data!=='object')return;
  hud.hidden=!data.visible;
  serverBrand.hidden=hud.hidden || !new URLSearchParams(location.search).has('preview');
  if(hud.hidden)return;
  if(Number.isFinite(data.left))hud.style.left=Math.max(0,data.left)+'px';
  if(Number.isFinite(data.bottom))hud.style.bottom=Math.max(0,data.bottom)+'px';
  hud.classList.toggle('numeric',!!data.numericVitals);
  for(const key of ['hunger','thirst','stamina']){
    const known=Number.isFinite(data[key]);const value=known?Math.max(0,Math.min(100,data[key])):0;
    byId(key+'Value').textContent=known?String(Math.round(value)):'—';
    byId(key+'Bar').style.width=value+'%';
    byId(key+'Badge').classList.toggle('unavailable',!known);
  }
  const hp=Math.max(0,Math.min(100,Number(data.health)||0));
  const armor=Math.max(0,Math.min(100,Number(data.armour)||0));
  byId('healthValue').textContent=String(Math.round(hp));
  byId('healthBar').style.width=hp+'%';
  byId('armourBadge').hidden=armor<=0;
  byId('armourValue').textContent=String(Math.round(armor));
  byId('armourBar').style.width=armor+'%';
  const haveMoney=data.money!==undefined&&data.money!==null;
  byId('moneyBadge').hidden=!haveMoney&&!data.showMoneyPlaceholder;
  byId('moneyValue').textContent=haveMoney?'$'+moneyFormatter.format(data.money):'—';
  byId('direction').textContent=String(data.direction||'N').slice(0,3);
  byId('streetName').textContent=String(data.street||'Unknown Road').slice(0,90);
  const v=data.vehicle;byId('car').hidden=!v;
  if(!v)return;
  byId('carName').textContent=String(v.name||'Vehicle').slice(0,70);
  const belt=byId('seatbelt');belt.hidden=!v.seatbeltSupported;belt.classList.toggle('active',!!v.seatbelt);belt.title=v.seatbelt?'Seatbelt ON · B':'Seatbelt OFF · B';
  byId('fuel').querySelector('b').textContent=Math.max(0,Math.min(100,Math.round(v.fuel||0)))+'%';
  byId('lights').classList.toggle('active',!!v.lights);
  byId('lights').classList.toggle('high',!!v.highbeams);
  byId('lights').querySelector('b').textContent=v.highbeams?'HIGH':v.lights?'ON':'OFF';
  const vehicleSpeed=Math.max(0,Number(v.speed)||0);
  byId('speedValue').textContent=String(Math.round(vehicleSpeed));
  byId('speedBar').style.width=Math.min(100,vehicleSpeed / (String(v.speedUnit||'KM/H').toUpperCase()==='MPH'?160:260)*100)+'%';
  byId('speedUnit').textContent=String(v.speedUnit||'KM/H');
  byId('lockIcon').className=v.locked?'fa-solid fa-lock':'fa-solid fa-lock-open';byId('lock').classList.toggle('active',!!v.locked);
  byId('odo').hidden=v.odometer==null&&!data.showOdometerPlaceholder;
  byId('odoValue').textContent=v.odometer==null?'— km':Number(v.odometer).toFixed(1)+' km';
}
window.addEventListener('message',(ev)=>{if(ev.data?.action==='vHud:update')render(ev.data.payload)});
if(new URLSearchParams(location.search).has('preview')){
  const value={visible:true,health:86,armour:38,hunger:75,thirst:62,stamina:94,numericVitals:false,money:null,showMoneyPlaceholder:true,showOdometerPlaceholder:true,direction:'NE',street:'New Empire Way',left:28,bottom:38,vehicle:{name:'Sultan RS',seatbeltSupported:true,seatbelt:false,speed:54,speedUnit:'KM/H',fuel:76,lights:true,highbeams:false,locked:true,odometer:null}};
  window.__vhudPreview={render:(patch)=>{Object.assign(value,patch);render(value)},value};render(value);
}
