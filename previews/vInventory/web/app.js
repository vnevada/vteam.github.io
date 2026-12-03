(()=>{'use strict';
const $=id=>document.getElementById(id), browser=typeof GetParentResourceName!=='function';
const state={session:null,left:null,right:null,selected:null,transfer:null,trunk:null,equippedSlot:null,filter:{left:'all',right:'all'},query:{left:'',right:''}};
const symbols={water:'♧',bread:'◇',phone:'▯',radio:'▤',bandage:'✚',tool:'⚒',pistol:'⌖',ammo:'▥',bag:'▣',box:'⬡'};
const imageNames=new Set(['water','bread','phone','radio','bandage','repairkit','pistol','ammo_9mm','duffelbag']);
function imageHTML(item){const name=String(item.name||'');if(!imageNames.has(name))return `<span>${symbols[item.icon]||symbols.box}</span>`;return `<img src="assets/items/${name}.png" alt="" draggable="false" loading="lazy" onerror="this.style.display='none';this.parentNode.textContent='${symbols[item.icon]||symbols.box}'">`;} 
const safe=val=>String(val??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=inv=>(inv?.items||[]).reduce((a,x)=>a+x.count,0);
const kg=g=>(Math.round((Number(g)||0)/100)/10).toFixed(1)+' kg';
function toast(text){$('toast').textContent=String(text);$('toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),2200)}
// Item delta feed lives outside the inventory root; no NUI focus required.
const deltaImages=new Set(['water','bread','phone','radio','bandage','repairkit','pistol','ammo_9mm','ammo_556','duffelbag','knife','rifle','smg','cash']);
function itemDelta(data){
  if(!data||!Number.isSafeInteger(data.delta)||data.delta===0)return;
  const positive=data.delta>0, qty=Math.abs(data.delta), cash=data.name==='cash';
  const amount=cash?'$'+qty.toLocaleString('en-US'):'x'+qty+' '+String(data.label||data.name);
  let description=positive?'Bạn đã nhận được '+amount+' trong túi đồ':'Bạn đã mất '+amount+' trong túi đồ';
  const plate=String(data.plate||''), storage=String(data.storageLabel||'kho');
  if(data.reason==='move'){
    if(data.storage==='ground')description=positive?'Bạn đã nhặt '+amount+' từ dưới đất':'Bạn đã vứt '+amount+' xuống dưới đất';
    else if(data.storage==='trunk')description=positive?'Bạn đã lấy '+amount+' từ cốp xe '+plate:'Bạn đã chuyển '+amount+' sang cốp xe '+plate;
    else if(data.storage==='stash')description=positive?'Bạn đã lấy '+amount+' từ '+storage:'Bạn đã chuyển '+amount+' vào '+storage;
  }else if(!positive&&data.reason==='use')description='Bạn đã sử dụng '+amount;
  else if(!positive&&data.reason==='reload')description='Bạn đã nạp '+amount+' từ túi đồ';
  const root=$('itemNotices'), card=document.createElement('div');
  card.className='item-delta '+(positive?'gain':'loss');
  const icon=document.createElement('div');icon.className='delta-icon';
  const name=String(data.name||'');const asset=deltaImages.has(name)?name:(data.icon==='pistol'?'pistol':null);
  if(asset){const img=document.createElement('img');img.src='assets/items/'+asset+'.png';img.alt='';img.onerror=()=>{icon.textContent=cash?'$':'◇'};icon.append(img)}else icon.textContent=cash?'$':'◇';
  const text=document.createElement('span');text.className='delta-text';text.textContent=description;
  const sign=document.createElement('span');sign.className='delta-sign';sign.textContent=(positive?'+':'−')+(cash?'$'+qty.toLocaleString('en-US'):qty);
  card.append(icon,text,sign);root.append(card);
  while(root.children.length>5)root.firstElementChild.remove();
  setTimeout(()=>{card.classList.add('leaving');setTimeout(()=>card.remove(),250)},3800);
}
window.addEventListener('message',e=>{if(e.data?.action==='itemDelta')itemDelta(e.data.data)});
// NUI requests must be made against the exact current resource name.
// Always check response.ok before parsing; strict-mode blocked requests can have an empty body.
async function send(action,data={}){
  if(browser){toast('Browser preview: không gửi dữ liệu thật');return {ok:false,preview:true}}
  const resource=GetParentResourceName();
  try{
    const response=await fetch(`https://${resource}/${action}`,{
      method:'POST',headers:{'Content-Type':'application/json; charset=UTF-8'},
      body:JSON.stringify(data)
    });
    if(!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    const body=await response.text();
    if(!body) throw new Error('NUI returned empty response');
    return JSON.parse(body);
  }catch(error){
    console.error(`[vInventory:NUI] ${action} failed; resource=${resource}`,error);
    toast(`NUI ${action} lỗi — F8: ${String(error.message||error).slice(0,46)}`);
    return {ok:false,error:String(error.message||error)};
  }
}
let closing=false, pendingMove=null, moveSequence=0;
function clearMove(){if(pendingMove)clearTimeout(pendingMove.timer);pendingMove=null;$('root').classList.remove('move-pending');}
function applySnapshot(data){
  if(!data?.left||!data?.right||data.session!==state.session)return false;
  if(state.left&&((data.left.revision||0)<(state.left.revision||0)||(data.right.revision||0)<(state.right.revision||0)))return false;
  const changed=state.left&&(data.left.revision!==state.left.revision||data.right.revision!==state.right.revision);
  if(changed){clearDrag();$('context').hidden=true;$('modal').hidden=true;state.transfer=null;state.selected=null;}
  state.left=data.left;state.right=data.right;render();return true;
}
function recoverMove(op,delay=3000){
  clearTimeout(op.timer);
  op.timer=setTimeout(()=>{
    if(pendingMove!==op)return;
    send('moveSync',{session:op.session,requestId:op.requestId});
    recoverMove(op,2500);
  },delay);
}
function requestMove(data){
  if(pendingMove||closing||!state.session)return;
  const op={session:state.session,requestId:++moveSequence};
  pendingMove=op;$('root').classList.add('move-pending');
  $('context').hidden=true;state.selected=null;
  recoverMove(op,5000);
  send('move',{...data,session:op.session,requestId:op.requestId,leftRevision:state.left.revision||0,rightRevision:state.right.revision||0}).then(r=>{
    if(pendingMove===op&&!r?.ok)recoverMove(op,100);
  });
}
function handleMoveResult(result){
  const op=pendingMove;
  if(!op||result?.session!==op.session||result.requestId!==op.requestId)return;
  if(result.pending){recoverMove(op,350);return;}
  if(result.data){applySnapshot(result.data);clearMove();
    if(!result.ok&&result.reason!=='Inventory synchronized')toast(result.reason==='Inventory changed'?'Kho đồ đã đồng bộ. Vui lòng thử lại.':result.reason||'Không thể chuyển vật phẩm');
  }else if(result.reason==='Session changed'||result.reason==='Container not accessible'){clearMove();close();}
  else recoverMove(op,500);
}

async function close(){
  if(closing)return;
  closing=true;
  if(browser){hideUI();closing=false;return}
  // Do not hide the menu until Lua acknowledges focus release. Otherwise the
  // player is left with invisible UI and a locked cursor if the fetch fails.
  const result=await send('close',{});
  if(result&&result.ok){hideUI()}
  else{
    console.error('[vInventory:NUI] Could not release cursor. Run vinv_unfocus in F8.');
    toast('Không thể đóng NUI. F8 → vinv_unfocus');
  }
  closing=false;
}
function expandOutside(){
  $('outside').hidden=false;
  $('expand').hidden=true;
  document.querySelector('.workspace').classList.remove('collapsed');
  updateTrunkTag();
}
function hideUI(){
  clearMove();state.session=null;state.left=null;state.right=null;
  clearDrag();
  document.activeElement?.blur?.();
  $('root').hidden=true;$('modal').hidden=true;$('context').hidden=true;
  state.transfer=null;state.selected=null;state.trunk=null;$('trunkQuick').hidden=true;
}
function inv(side){return state[side]||{items:[],slots:0,weight:0,maxWeight:0,label:'Inventory'}}
// FiveM CEF: pointer-driven drag, with empty-slot and occupied-slot targets.
let pendingDrag=null;
function attachPointerDrag(el,side,item){
  el.addEventListener('pointerdown',e=>{
    if(pendingMove||closing||e.button!==0||!$('modal').hidden)return;
    pendingDrag={side,item,origin:el,x:e.clientX,y:e.clientY,active:false,ghost:null};
  });
}
function clearDrag(){
  if(!pendingDrag)return;
  pendingDrag.origin.classList.remove('pointer-dragging');
  pendingDrag.ghost?.remove();
  document.querySelectorAll('.is-drop-target').forEach(x=>x.classList.remove('is-drop-target'));
  pendingDrag=null;
}
document.addEventListener('pointermove',e=>{
  const d=pendingDrag;if(!d)return;
  if(!d.active && Math.hypot(e.clientX-d.x,e.clientY-d.y)>7){
    d.active=true;d.origin.classList.add('pointer-dragging');
    d.ghost=document.createElement('div');d.ghost.className='drag-ghost';d.ghost.textContent=d.item.label+' ×'+d.item.count;
    document.body.append(d.ghost);
  }
  if(!d.active)return;
  d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';
  document.querySelectorAll('.is-drop-target').forEach(x=>x.classList.remove('is-drop-target'));
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-side][data-slot]');
  if(target)target.classList.add('is-drop-target');
});
document.addEventListener('pointerup',e=>{
  const d=pendingDrag;if(!d)return;
  if(d.active){
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-side][data-slot]');
    if(target){
      const targetSide=target.dataset.side;
      const targetSlot=Number(target.dataset.slot);
      if(targetSide===d.side){
        if(targetSlot!==d.item.slot)requestMove({from:d.side,to:targetSide,fromSlot:d.item.slot,toSlot:targetSlot,count:d.item.count});
      }else startMove(d.side,d.item,targetSlot,targetSide);
    }
  }
  clearDrag();
});
document.addEventListener('pointercancel',clearDrag);
function renderSide(side){const data=inv(side),list=data.items||[],filter=state.filter[side],query=state.query[side];const root=$(side+'Items'),previousScroll=root.scrollTop;root.replaceChildren();const mapped=new Map(list.map(item=>[item.slot,item]));for(let i=1;i<=Math.min(data.slots||0,200);i++){const item=mapped.get(i);if(!item){const el=document.createElement('div');el.className='empty';el.dataset.slot=i;el.dataset.side=side;root.append(el);continue}const matches=(filter==='all'||filter===item.category||(filter==='other'&&!['weapon','food','clothing'].includes(item.category)))&&item.label.toLowerCase().includes(query);const b=document.createElement('button');b.className='slot';b.type='button';b.dataset.slot=i;b.dataset.side=side;b.draggable=false;b.title=item.label;b.style.visibility=matches?'visible':'hidden';b.innerHTML=`${side==='right'&&item.category==='weapon'&&state.equippedSlot===i?'<span class="used-tag">USED</span>':''}<span class="slotname"><em>${i}</em> ${safe(item.label)}</span><span class="itemicon">${imageHTML(item)}</span><span class="slotfooter"><span>${kg(item.weight*item.count)}</span><b>${item.count>1?'×'+item.count:''}</b></span>`;b.addEventListener('contextmenu',e=>{e.preventDefault();context(side,item,e.clientX,e.clientY)});b.addEventListener('dblclick',()=>startMove(side,item));attachPointerDrag(b,side,item);root.append(b)}root.scrollTop=previousScroll;$(side+'Count').textContent=count(data)+' vật phẩm';$(side==='left'?'outsideWeight':'playerWeight').textContent=kg(data.weight)+' / '+kg(data.maxWeight)}
function render(){if(!state.left||!state.right)return;$('outsideTitle').textContent=state.left.label;$('outsideType').textContent=(state.left.type||'storage').toUpperCase()+' · STORAGE';$('playerTitle').textContent=state.right.label;$('expandLabel').textContent='Ground';renderSide('left');renderSide('right');updateTrunkTag()}
function updateTrunkTag(){
  const isTrunk=inv('left').type==='trunk';
  const collapsed=document.querySelector('.workspace').classList.contains('collapsed');
  const available=!!state.trunk;
  // Each shortcut always represents its own inventory type, never the active title.
  $('expandLabel').textContent='Ground';
  $('trunkQuickLabel').textContent='Trunk · '+String(state.trunk?.plate||'Vehicle').trim();
  $('trunkQuick').hidden=!available||!collapsed;
  $('expand').hidden=!collapsed;
  $('trunkQuick').classList.toggle('active-tag',isTrunk);
  $('expand').classList.toggle('active-tag',!isTrunk);
  $('trunkQuick').title=isTrunk?'Hiện kho Trunk đang mở':'Mở cốp xe gần nhất';
  $('expand').title=isTrunk?'Chuyển sang Ground theo vị trí hiện tại':'Hiện Ground đang mở';
}
function context(side,item,x,y){if(pendingMove||closing)return;state.selected={side,item};$('context').style.left=Math.min(x,innerWidth-210)+'px';$('context').style.top=Math.min(y,innerHeight-175)+'px';$('context').hidden=false;$('use').disabled=side!=='right';$('use').textContent=(side==='right'&&item.category==='weapon'&&state.equippedSlot===item.slot)?'Cất vật phẩm':'Sử dụng vật phẩm';$('split').disabled=item.stack===false||item.count<=1||!findEmpty(side)}
function findEmpty(side){
  const data=inv(side),occupied=new Set((data.items||[]).map(x=>x.slot));
  for(let i=1;i<=data.slots;i++)if(!occupied.has(i))return i;
  return 0;
}
function startSplit(side,item){
  if(pendingMove||closing)return;
  $('context').hidden=true;
  if(!item||item.count<2||item.stack===false){toast('Vật phẩm không thể tách');return}
  const slot=findEmpty(side);
  if(!slot){toast('Không có slot trống để tách');return}
  state.transfer={from:side,to:side,fromSlot:item.slot,toSlot:slot,count:item.count-1};
  $('modalTitle').textContent='Tách số lượng';
  $('confirm').textContent='Tách';
  $('modalLabel').textContent=item.label+' · còn '+item.count+' (giữ lại ít nhất 1)';
  $('quantity').value=Math.floor(item.count/2);
  $('quantity').max=item.count-1;
  $('modal').hidden=false;$('quantity').focus();$('quantity').select();
}
function startMove(side,item,targetSlot,requestedSide){
  if(pendingMove||closing)return;
  $('modalTitle').textContent='Chuyển vật phẩm';$('confirm').textContent='Chuyển';
  $('context').hidden=true;if(!item)return;
  const target=requestedSide|| (side==='left'?'right':'left'),targetInv=inv(target);
  const existing=new Map((targetInv.items||[]).map(x=>[x.slot,x]));
  let chosen=targetSlot||0;
  if(!chosen){
    for(const x of targetInv.items||[]){
      if(x.name===item.name&&x.stack!==false&&JSON.stringify(x.metadata||{})===JSON.stringify(item.metadata||{})){
        chosen=x.slot;break;
      }
    }
  }
  if(!chosen){for(let s=1;s<=targetInv.slots;s++)if(!existing.has(s)){chosen=s;break}}
  if(!chosen){toast('Kho đích đã đầy');return}
  const transfer={from:side,to:target,fromSlot:item.slot,toSlot:chosen,count:item.count};
  // A single item has no quantity choice: move it immediately.
  // Keep the quantity dialog for stacks of two or more items.
  if(item.count===1){
    state.transfer=null;
    $('modal').hidden=true;
    requestMove(transfer);
    return;
  }
  state.transfer=transfer;
  $('modalLabel').textContent=item.label+' · có '+item.count;
  $('quantity').value=item.count;$('quantity').max=item.count;
  $('modal').hidden=false;$('quantity').focus();
}
function cancel(){if(!$('modal').hidden){$('modal').hidden=true;state.transfer=null;return}if(!$('context').hidden){$('context').hidden=true;return}close()}

for(const side of ['left','right']){
  $('search'+side[0].toUpperCase()+side.slice(1)).addEventListener('input',e=>{
    state.query[side]=e.target.value.toLowerCase().trim();renderSide(side)
  });
}
document.querySelectorAll('.filters').forEach(nav=>nav.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{state.filter[nav.dataset.side]=b.dataset.filter;nav.querySelectorAll('button').forEach(x=>x.classList.toggle('selected',x===b));renderSide(nav.dataset.side)})));
$('close').addEventListener('click',close);
$('trunkQuick').addEventListener('click',async()=>{
  if(pendingMove)return;
  if(inv('left').type==='trunk'){expandOutside();return}
  const r=await send('openTrunk');
  if(!r.ok)toast(r.reason||'Không mở được cốp xe');
});
$('collapse').addEventListener('click',()=>{
  $('outside').hidden=true;
  document.querySelector('.workspace').classList.add('collapsed');
  updateTrunkTag();
});
$('expand').addEventListener('click',async()=>{
  if(pendingMove)return;
  if(inv('left').type==='ground'){expandOutside();return}
  const r=await send('openGround');
  if(!r.ok)toast(r.reason||'Không mở được Ground');
});
$('cancel').addEventListener('click',cancel);
$('confirm').addEventListener('click',()=>{const x=state.transfer;if(!x)return;const n=Number($('quantity').value);if(!Number.isSafeInteger(n)||n<1||n>x.count){toast('Số lượng không hợp lệ');return}requestMove({from:x.from,to:x.to,fromSlot:x.fromSlot,toSlot:x.toSlot,count:n});$('modal').hidden=true;state.transfer=null});
$('move').addEventListener('click',()=>{if(state.selected)startMove(state.selected.side,state.selected.item)});$('split').addEventListener('click',()=>{if(state.selected)startSplit(state.selected.side,state.selected.item)});$('use').addEventListener('click',()=>{if(!pendingMove&&state.selected?.side==='right')send('use',{slot:state.selected.item.slot});$('context').hidden=true});$('details').addEventListener('click',()=>{const item=state.selected?.item;if(item)toast(item.label+' | '+item.count+' × '+kg(item.weight)+' | '+JSON.stringify(item.metadata||{}).slice(0,75));$('context').hidden=true});document.addEventListener('click',e=>{if(!e.target.closest('#context')&&!e.target.closest('.slot'))$('context').hidden=true});document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}if(e.key==='Enter'&&!$('modal').hidden)$('confirm').click()});
window.addEventListener('message',e=>{const m=e.data;if(!m||typeof m!=='object')return;if(m.action==='open'||m.action==='data'){if(m.action==='open'){clearMove();state.session=m.data?.session;state.left=null;state.right=null;moveSequence=0;clearDrag();$('modal').hidden=true;$('context').hidden=true;expandOutside();}if(!state.session||m.data?.session!==state.session)return;applySnapshot(m.data);$('root').hidden=false;if(m.action==='open'&&!browser){send('ping').then(r=>{if(!r.ok)toast('NUI callback chưa kết nối! F8 kiểm tra lỗi')})}}if(m.action==='moveResult')handleMoveResult(m.data);if(m.action==='weaponEquipState'){state.equippedSlot=m.slot||null;if(state.right)renderSide('right');}if(m.action==='trunkNearby'){state.trunk=m.trunk||null;updateTrunkTag();}if(m.action==='close'){hideUI();closing=false}if(m.action==='toast')toast(m.text)});
if(browser){const mock=(id,type,label,slots,maxWeight,items)=>({id,type,label,slots,maxWeight,items,weight:items.reduce((s,i)=>s+i.weight*i.count,0)});state.left=mock('stash:demo','stash','Wooden Crate',25,60000,[{slot:1,name:'water',label:'Water Bottle',weight:500,count:5,icon:'water',category:'food',metadata:{}},{slot:2,name:'repairkit',label:'Repair Kit',weight:1800,count:2,icon:'tool',category:'utility',metadata:{}}]);state.right=mock('player:demo','player','Lucas Foreman’s Inventory',30,30000,[{slot:1,name:'phone',label:'Phone',weight:200,count:1,icon:'phone',category:'utility',metadata:{}},{slot:2,name:'pistol',label:'Pistol',weight:1500,count:1,icon:'pistol',category:'weapon',metadata:{}},{slot:3,name:'bandage',label:'Bandage',weight:100,count:4,icon:'bandage',category:'medical',metadata:{}}]);render();$('root').hidden=false;document.body.classList.add('preview')}
})();
