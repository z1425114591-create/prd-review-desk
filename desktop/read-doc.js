// This runs in a dedicated WebKit browser view's isolated world, only on an allowed document page.
// Read rendered paragraphs only. Do not inspect storage, requests, login controls or editor internals.
(()=>{
 const clean=x=>(x||'').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'').replace(/\u00a0/g,' ').trim();
 const live=document.querySelector('.bear-web-x-container .docx-page-block .page-block-children, .bear-web-x-container .page-block.root-block .page-block-children');
 const root=live||document.querySelector('.docx-page-block .page-block-children, .page-block.root-block .page-block-children, .docx-page-block, .page-block.root-block, .suite-doc-content .editor-container, .doc-content .editor-container');
 if(!root || !root.querySelector('.ace-line,[data-block-type="text"],.text-editor,.paragraph')){
  const notice=clean(document.body?.innerText||'').slice(0,1200);
  if(/申请访问|没有访问权限|无权限访问|无权访问|申请权限|暂无权限|你没有权限|文档已被删除|页面不存在|文档不存在|链接已失效|request access|access denied|no permission/i.test(notice))return {kind:'denied'};
  if(/扫码登录|登录后查看|登录后访问|请先登录|登录飞书|飞书登录|请登录|登录或注册|sign in to|log in to/i.test(notice))return {kind:'login'};
  if(/多维表格|电子表格/.test(document.title)&&!root)return {kind:'unsupported'};
  return {kind:'loading'};
 }
 // Feishu may paint only the first few blocks in a short preview while the editor loads.
 // A scrollbar reaching the end of that preview is not evidence of reaching the document end.
 if(root.closest('[class*="placeholder-wrapper"]')||(!live&&root.closest('.etherpad-container,.scrollbar-container')&&!root.querySelector('.root-render-unit-container')))return {kind:'loading'};
 if(!live&&root.closest('.docx-page-block')&&!root.querySelector('.root-render-unit-container'))return {kind:'loading'};
 const normalize=x=>clean(x).replace(/^\s*(?:\d+(?:\.\d+)*[.、]?|[一二三四五六七八九十]+、)\s*/,'').replace(/\s/g,'');
 const state=globalThis.gateState??={outline:new Map(),rescan:0,sections:new Map(),pictures:new Set(),last:'',frames:0,atEnd:0,started:false,steps:0,lastTop:-1,stuck:0};
 const S=state;
 for(const a of document.querySelectorAll('a.catalogue__item-title[href*="#"]')){
  if(root.contains(a))continue;
  const key=a.getAttribute('href').split('#').pop(),name=clean(a.innerText);
  if(key&&name)S.outline.set(key,name);
 }
 let box=root;
 while(box&&box!==document.body&&!(box.scrollHeight>box.clientHeight+4&&box.clientHeight>140&&/scroll|auto|overlay/.test(getComputedStyle(box).overflowY)))box=box.parentElement;
 if(!box||box===document.body)box=document.scrollingElement;
 if(!box||box.clientHeight<100)return {kind:'loading'};
 if(!S.started||S.box!==box){
   S.started=true;S.box=box;S.walkAt=0;S.slice=null;S.waiting=0;S.sections.clear();S.pictures.clear();S.last='';S.atEnd=0;S.lastTop=-1;S.stuck=0;box.scrollTop=0;return {kind:'loading'}}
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
  const h=el.closest('[data-block-type^="heading"],h1,h2,h3,h4,h5,h6');
  const label=h&&clean(h.innerText).replace(/\s*\n\s*/g,' ');
  S.sections.set(idx,{line:label||line,x,y,table,heading:h?normalize(line):'',id:idx});
  snap.push(idx+line);
 }
 for(const img of root.querySelectorAll('[data-block-type="image"],[data-block-type="file"],[data-block-type="board"],[data-block-type="bitable"],[data-block-type="sheet"]')){
  const id=img.getAttribute('data-block-id');if(id)S.pictures.add(id);
 }
 const height=box.scrollHeight, top=box.scrollTop, visible=box.clientHeight;
 const expectedCount=S.outline.size-(normalize(S.outline.values().next().value)===normalize(title)?1:0);
 const progress={kind:'progress',headings:[...S.sections.values()].filter(e=>e.heading).length,expected:expectedCount,lines:S.sections.size,percent:Math.min(98,Math.floor((top+visible)*100/height))};
 if(S.sections.size>12500)return {kind:'oversize'};
 const slice=snap.join('|')+'/'+Array.from(root.querySelectorAll('[data-block-type="image"],[data-block-type="file"]')).map(e=>e.getAttribute('data-block-id')).join(',');
 // Never race across an unloaded virtual region while the rendered page stays fixed.
 if(S.slice!==slice){S.walkAt=top;S.slice=slice;S.waiting=0}
 if(top-S.walkAt>2.4*visible&&S.outline.size>progress.headings+1&&!Array.from(root.querySelectorAll('img,video,[data-block-type="image"]')).some(el=>{const r=el.getBoundingClientRect();return r.bottom>from&&r.top<from+visible})){
   if(++S.waiting===6)box.scrollTop=Math.max(0,top-8);
   if(S.waiting>25)return {kind:'incomplete'};
   return {...progress,waiting:true}
 }
 const fingerprint=Math.round(top)+'/'+height+'/'+slice;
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
 if(++S.atEnd<7||!S.sections.size)return progress;
 // Blocks can move vertically after tables or pictures load. The scroll walk is top to bottom.
 // Use current positions for adjacent table cells, but keep first-seen order across virtual pages.
 const arr=Array.from(S.sections.values());
 const heads=arr.filter(e=>e.heading);
 const expected=[...S.outline.values()].map(normalize).filter(Boolean);
 if(expected[0]===normalize(title))expected.shift();
 const counts=new Map();
 for(const h of heads)counts.set(h.heading,(counts.get(h.heading)||0)+1);
 const missing=expected.filter(name=>{
  if(!counts.get(name))return true;
  counts.set(name,counts.get(name)-1);return false
 });
 const text=arr.map(x=>x.line).join('\n');
 const refs=[...text.matchAll(/(?:见|参见|详见|按照|以|第|和|及)\s*(\d+(?:\.\d+){1,3})(?!\d)[\s的、和及。]|第\s*(\d+)\s*章/g)].map(m=>m[1]||m[2]);
 const numbered=heads.map(h=>h.line.match(/^\s*(\d+(?:\.\d+)*)/)?.[1]).filter(Boolean);
 const brokenRef=refs.some(ref=>!numbered.some(n=>n===ref||n.startsWith(ref+'.')));
 const shortPreview=!live&&root.closest('.docx-page-block')&&!root.querySelector('.root-render-unit-container');
 const trailingHeading=heads.length>0&&arr.at(-1).heading&&expected.length>1;
 const lastExpected=expected.at(-1);
 const incompleteTail=!!lastExpected&&!heads.some(x=>x.heading===lastExpected);
 if(missing.length||shortPreview||incompleteTail||(trailingHeading&&brokenRef)||(!expected.length&&brokenRef)){
  if(S.rescan===0){
    S.rescan++;S.sections.clear();S.pictures.clear();S.started=false;S.last='';S.steps=0;
    box.scrollTop=0;return {...progress,percent:0,lines:0}
  }
  return {kind:'incomplete'}
 }
 const coverage={version:2,end:true,expected:expected.length,matched:expected.length,headings:heads.length,last:heads.at(-1)?.line.slice(0,75)||''};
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
 return {kind:'ready',coverage,title:title.slice(0,180),body:contents,lines:body.length,pictures:S.pictures.size};
})()
