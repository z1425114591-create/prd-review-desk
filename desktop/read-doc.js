// This runs in a dedicated WebKit browser view's isolated world, only on an allowed document page.
// Read rendered paragraphs only. Do not inspect storage, requests, login controls or editor internals.
(()=>{
 const clean=x=>(x||'').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'').replace(/\u00a0/g,' ').trim();
 const root=document.querySelector('.docx-page-block .page-block-children, .page-block.root-block .page-block-children, .docx-page-block, .page-block.root-block, .suite-doc-content .editor-container, .doc-content .editor-container');
 if(!root || !root.querySelector('.ace-line,[data-block-type="text"],.text-editor,.paragraph')){
  const notice=clean(document.body?.innerText||'').slice(0,1200);
  if(/申请访问|没有访问权限|无权限访问|无权访问|申请权限|暂无权限|你没有权限|文档已被删除|页面不存在|文档不存在|链接已失效|request access|access denied|no permission/i.test(notice))return {kind:'denied'};
  if(/扫码登录|登录后查看|登录后访问|请先登录|登录飞书|飞书登录|请登录|登录或注册|sign in to|log in to/i.test(notice))return {kind:'login'};
  if(/多维表格|电子表格/.test(document.title)&&!root)return {kind:'unsupported'};
  return {kind:'loading'};
 }
 const state=globalThis.gateState??={sections:new Map(),pictures:new Set(),last:'',frames:0,atEnd:0,started:false,steps:0,lastTop:-1,stuck:0};
 const S=state;
 let box=root;
 while(box&&box!==document.body&&!(box.scrollHeight>box.clientHeight+4&&box.clientHeight>140&&/scroll|auto|overlay/.test(getComputedStyle(box).overflowY)))box=box.parentElement;
 if(!box||box===document.body)box=document.scrollingElement;
 if(!box||box.clientHeight<100)return {kind:'loading'};
 if(!S.started){S.started=true;box.scrollTop=0;return {kind:'loading'}}
 let title=clean(document.querySelector('.docx-page-block .page-block .ace-line, .doc-title .ace-line')?.innerText);
 if(!title||root.contains(document.querySelector('.docx-page-block .page-block .ace-line')))title=clean(document.title).replace(/\s*[-|]\s*飞书云文档.*$/,'').trim();
 const candidates=[...root.querySelectorAll('.ace-line')];
 const nodes=candidates.length?candidates:[...root.querySelectorAll('.text-editor,.paragraph')];
 if(!nodes.length)return {kind:'loading'};
 let seen=new Map(),snap=[],from=box.getBoundingClientRect().top;
 for(const el of nodes){
  if(!el.getClientRects().length||el.closest('aside,nav,[hidden],[aria-hidden="true"],.comment-list,.comments-container'))continue;
  const line=clean(el.innerText);if(!line||line===title)continue;
  const block=el.closest('[data-block-id]');
  const rect=el.getBoundingClientRect();
  const y=Math.round(rect.top-from+box.scrollTop),x=Math.round(rect.left);
  const key=block?.getAttribute('data-block-id')||('p'+y+'x'+x);
  const n=seen.get(key)||0;seen.set(key,n+1);
  const idx=key+':'+n;
  const table=!!el.closest('[data-block-type="table"],table,.docx-table-block');
  S.sections.set(idx,{line,x,y,table});
  snap.push(idx+line);
 }
 for(const img of root.querySelectorAll('[data-block-type="image"],[data-block-type="file"],[data-block-type="board"],[data-block-type="bitable"],[data-block-type="sheet"]')){
  const id=img.getAttribute('data-block-id');if(id)S.pictures.add(id);
 }
 const height=box.scrollHeight, top=box.scrollTop, visible=box.clientHeight;
 const progress={kind:'progress',lines:S.sections.size,percent:Math.min(98,Math.floor((top+visible)*100/height))};
 if(S.sections.size>12500)return {kind:'oversize'};
 const fingerprint=Math.round(top)+'/'+height+'/'+snap.join('|');
 if(S.last!==fingerprint){S.last=fingerprint;S.frames=0;S.atEnd=0;return progress}
 S.frames++;
 if(top+visible<height-4){
   if(Math.abs(top-S.lastTop)<3)S.stuck++;else S.stuck=0;
   S.lastTop=top;
   if(S.stuck>6||S.steps>350)return {kind:'incomplete'};
   box.scrollTop=Math.min(height-visible,top+Math.max(100,Math.floor(visible*.68)));
   S.steps++;S.atEnd=0;
   return progress;
 }
 if(++S.atEnd<5||!S.sections.size)return progress;
 const arr=Array.from(S.sections.values()).sort((a,b)=>a.y-b.y||a.x-b.x);
 let body=[],prev=null;
 for(const e of arr){
  if(prev&&prev.table&&e.table&&Math.abs(prev.y-e.y)<5)body[body.length-1]+=' ｜ '+e.line;
  else body.push(e.line);
  prev=e
 }
 while(body.length&&clean(body[0])===title)body.shift();
 const contents=body.join('\n');
 if(contents.length>160000)return {kind:'oversize'};
 if(contents.length<4||!title||/^(Docs|飞书云文档|Lark Docs|飞书|登录)$/i.test(title))return {kind:'loading'};
 return {kind:'ready',title:title.slice(0,180),body:contents,lines:body.length,pictures:S.pictures.size};
})()
