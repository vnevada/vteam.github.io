const panel=document.getElementById('panel');
const numeric=document.getElementById('numericVitals');const showHud=document.getElementById('showHud');
const isPreview=new URLSearchParams(location.search).has('preview');
const chatTimestamp=document.getElementById('chatTimestamp');
const page=document.getElementById('chatPageSize'),font=document.getElementById('chatFontSize');for(let i=10;i<=20;i++)page.add(new Option(String(i),String(i)));
const stateEl=document.getElementById('saveState');
let pending=false;let savedChat={timestamp:true,pageSize:10,fontSize:2};
function load(settings){numeric.checked=settings?.numericVitals===true;showHud.checked=settings?.showHud!==false;chatTimestamp.checked=settings?.chatTimestamp!==false;page.value=String(settings?.chatPageSize||10);font.value=String(settings?.chatFontSize||2);savedChat={timestamp:chatTimestamp.checked,pageSize:Number(page.value),fontSize:Number(font.value)}}
function setOpen(visible,settings,title,serverName){panel.hidden=!visible;if(settings)load(settings);if(title)document.getElementById('heading').textContent=title;if(serverName)document.getElementById('serverName').textContent=serverName}
async function nativeCall(name,payload){if(isPreview)return {ok:true};const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);try{const response=await fetch(`https://${GetParentResourceName()}/${name}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload||{}),signal:controller.signal});if(!response.ok)throw new Error('NUI '+response.status);return await response.json()}finally{clearTimeout(timer)}}
async function save(){if(pending)return;pending=true;stateEl.textContent='Đang lưu…';const data={numericVitals:numeric.checked,showHud:showHud.checked,chatTimestamp:chatTimestamp.checked,chatPageSize:Number(page.value),chatFontSize:Number(font.value)};try{const result=await nativeCall('saveHud',data);stateEl.textContent=result.ok?'Đã lưu':'Lỗi lưu';if(isPreview){localStorage.setItem('vSettings:preview',JSON.stringify(data));window.parent.postMessage({action:'vSettings:preview',settings:data},'*')}}catch{stateEl.textContent='Không thể lưu'}finally{pending=false}}
numeric.addEventListener('change',save);showHud.addEventListener('change',save);
async function close(){await nativeCall('close',{}).catch(()=>{});setOpen(false)}
document.getElementById('closeTop').onclick=close;document.getElementById('closeBottom').onclick=close;
window.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}});
for(const tab of document.querySelectorAll('.tab'))tab.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===tab));document.querySelectorAll('[data-content]').forEach(x=>x.hidden=x.dataset.content!==tab.dataset.tab)});
window.addEventListener('message',e=>{const msg=e.data;if(msg?.action==='vSettings:visibility')setOpen(!!msg.visible,msg.settings,msg.title,msg.serverName);if(msg?.action==='vSettings:data')load(msg.settings)});
if(isPreview){let settings={numericVitals:false,showHud:true};try{settings=JSON.parse(localStorage.getItem('vSettings:preview'))||settings}catch{}setOpen(true,settings,'Character Settings','vSettings · Browser Preview')}

let chatPending=false;
async function saveChat(){
 if(chatPending)return;chatPending=true;
 const status=document.getElementById('chatSaveState');status.textContent='Đang lưu…';
 const controls=[chatTimestamp,page,font];controls.forEach(c=>c.disabled=true);
 const data={timestamp:chatTimestamp.checked,pageSize:Number(page.value),fontSize:Number(font.value)};
 try{const result=await nativeCall('saveChat',data);
 if(isPreview){try{localStorage.setItem('vSettings:preview',JSON.stringify({numericVitals:numeric.checked,showHud:showHud.checked,chatTimestamp:data.timestamp,chatPageSize:data.pageSize,chatFontSize:data.fontSize}));}catch{ /* preview storage may be unavailable */ }}
 else if(result.settings)load(result.settings);
 if(result.ok)savedChat=data;
 status.textContent=result.ok?'Đã lưu':'Không thể lưu — kiểm tra resource chat';
 }catch{chatTimestamp.checked=savedChat.timestamp;page.value=String(savedChat.pageSize);font.value=String(savedChat.fontSize);status.textContent='Không thể kết nối chat';}finally{controls.forEach(c=>c.disabled=false);chatPending=false;}
}
[chatTimestamp,page,font].forEach(c=>c.addEventListener('change',saveChat));
