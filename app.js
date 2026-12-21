'use strict';
const samples=[
 ['文章收藏','失败恢复与重复点击','文章详情页新增收藏按钮。\n用户点击收藏后，文章出现在收藏列表。'],
 ['站内搜索','空结果与返回位置','用户输入关键词，点击搜索，按相关度展示搜索结果列表。\n点击结果进入文章详情。'],
 ['活动报名','提交中断与重复提交','用户在活动详情点击报名，填写姓名并提交表单。\n提交成功后进入报名详情页。'],
 ['提醒设置','生效时间与权限','用户在设置页打开提醒开关，授权后每天收到一条待办提醒。']
];
function inspect(raw,scope){
 const rows=[...raw.matchAll(/[^\r\n]+/g)].filter(m=>m[0].trim()).map((m,i)=>({no:i+1,line:m[0].trim(),start:m.index+m[0].indexOf(m[0].trim())}));
 const edits=[],flat=x=>x.replace(/[\s\p{P}]/gu,''),whole=flat(raw),has=re=>re.test(raw);
 const add=(rule,marker,done,title,why,body,test,action='补写')=>{
  const row=rows.find(r=>marker.test(r.line));
  if(!row||has(done)||whole.includes(flat(body)))return;
  edits.push({...row,rule,title,why,body,test,action});
 };
 const save=/点击收藏|取消收藏|添加收藏|加入收藏|点收藏|收藏按钮/;
 add('重复操作',save,/重复点击|连续点击|多次点击|处理中|不可重复|防重复/,'连续点击会不会收藏两次','请求尚未返回时，用户可能再次点击。','收藏请求处理中，重复点击不再发起请求。成功后显示已收藏，列表中同一内容只保留一条。','模拟慢网络连续点击三次，检查只有一次收藏结果。');
 add('失败恢复',save,/收藏.{0,10}(失败|异常)|失败.{0,12}收藏|恢复原状态/,'收藏失败后的按钮状态','列表写入失败时，按钮和列表容易显示不一致。','收藏失败时恢复操作前的按钮状态，提示「收藏失败，请重试」，保留当前阅读位置。','断网收藏，检查按钮和阅读位置。联网重试，返回列表核对。');
 add('逆向操作',save,/取消收藏|移出收藏|移除收藏|再次点击取消|本期不支持取消/,'用户如何撤销收藏','当前只写了加入列表的路径。','点击「已收藏」可取消收藏。取消成功后从收藏列表移除，原内容不受影响。','先收藏再取消，重进列表和详情页核对。');
 const search=/搜索结果|点击搜索|搜索列表|搜索框|执行搜索/;
 add('零结果',search,/无结果|未找到|无匹配|为空|没有匹配|没有找到|空态|无数据|零条|0\s*条/,'搜索成功但没有结果','无匹配与请求失败的下一步不同。','搜索成功但没有匹配项时，显示「未找到相关内容」，保留关键词并允许修改后再搜。','输入无匹配的关键词，再修改为已知关键词。');
 add('失败恢复',search,/搜索失败|请求失败|网络异常|超时|断网|重试/,'搜索失败后如何重试','只写有结果的路径，无法判断异常后是否需要重输。','搜索失败时保留当前关键词，展示失败提示和「重试」按钮。重试成功后更新结果。','断网搜索，再恢复网络点击重试，核对提交的关键词。');
 if(has(search))add('状态保留',/进入.{0,7}详情|打开.{0,7}详情|查看详情/,/返回.{0,30}(位置|关键词|滚动)|恢复搜索/,'从详情返回时保留什么','结果较多时，回到列表顶部会打断用户浏览。','从详情返回搜索页时，恢复原关键词、结果列表和离开前的滚动位置。','滚动三屏后进入详情再返回，核对关键词与所选条目位置。');
 const form=/提交(?!记录)|点击报名|确认报名|保存修改|提交表单|上传文件|点击上传/;
 const verb=has(/上传文件|点击上传/)?'上传':has(/保存修改/)?'保存':'提交';
 add('重复操作',form,/重复提交|重复点击|多次点击|连续点击|不可用|只提交|重复上传|按钮置灰/,'重复'+verb+'如何处理','等待结果时，用户可能重复触发同一操作。',verb+'过程中显示处理状态，重复点击不重复'+verb+'。请求结束后恢复按钮状态。','连续点击并延迟返回，检查最终只产生一条有效结果。');
 add('异常与恢复',form,/(提交|上传|保存|请求|报名).{0,8}(失败|异常)|重试|网络异常/,verb+'失败后能否继续','失败后如果清空输入，用户需要从头开始。',verb+'失败时保留'+(verb==='上传'?'已选文件':'已填内容')+'，说明原因并允许重试。成功前不展示完成状态。','模拟请求超时，核对已有内容，再恢复网络重试。');
 add('上传范围',/上传文件|选择文件|选择图片|上传图片/,/大小|格式|上限|最多|类型限制/,'不符合要求的文件怎么处理','没有说明选择限制、失败后需不需要重新添加其他文件。','选择文件前展示允许的格式、单个文件大小和数量限制。不符合要求时标明具体原因，仅移除不合规的文件。','分别选择超限、类型不符及合法文件，核对哪些文件保留。');
 const setting=/开关|设置偏好|开启提醒|关闭提醒/;
 add('设置范围',setting,/本机|设备|账号|账户|仅本次|当次|会话内|退出后|跨端|同步至|重新进入|重启后/,'重启或换号后开关用哪个值','开关需要明确保存范围和有效期。','当前设备按账号保存开关状态。重新进入时沿用上次选择，切换账号后使用对应账号的设置。','在账号 A 修改后重启，再切换至账号 B，检查两者互不影响。');
 add('生效时点',setting,/立即生效|下次|下一次|下一个|切换后|设置成功后|当次生效|次日生效/,'修改后何时生效','没有说明当前操作和下一次操作如何区分。','开关修改成功后，从下一次操作起使用新设置，进行中的操作保持不变。','在操作进行中切换设置，对比当前和下一次操作。');
 add('权限边界',/授权|申请权限|开启定位|相机|麦克风/,/拒绝|未授权|权限不足|撤回|撤销|撤权|关闭权限/,'拒绝或撤回授权后如何恢复','只写授权成功会遗漏用户取消和系统撤权。','权限被拒绝或撤回时，停止本次受限操作，说明原因并提供返回入口。其他无需权限的功能仍可使用。','首次拒绝和授权后撤回各测试一次，确认没有循环弹窗。');
 add('数据影响',/删除(?!缓存|按钮文案)|移除(?!缓存|按钮)/,/确认删除|二次确认|撤销|仅移除|不删除|回收站|取消后|原内容不受影响/,'删除的影响范围和取消路径','用户需要知道是否会影响原内容和关联数据。','执行前展示操作对象和影响范围。用户取消时返回原位置，原内容和关联数据保持不变。','分别取消和确认，检查列表、原对象和关联数据。');
 add('输入行为',/预填|回填|带入输入框|填入输入框/,/手动发送|自动发送|点击发送|用户发送|确认后发送|不发送/,'填入后是否直接发送','填写和发送是两个不同动作。','内容仅填入输入框，允许继续编辑，用户点击发送后才发出。','填入后先取消，再执行一次并点击发送，核对发送次数。');
 add('输入保护',/预填|回填|填入输入框/,/草稿|已有内容|已有文字|追加|覆盖|已输入/,'已输入的草稿怎样保留','输入框可能已经有未发送内容。','输入框已有内容时，在末尾追加本次填入的文字，保留原草稿。','分别从空白与已有草稿开始，核对原内容是否保留。');
 add('异步状态',/进度|加载中|处理中|排队中/,/失败|取消|超时|终态|结束时/,'等待状态如何结束','失败和取消后若仍显示进行中，用户无法判断下一步。','处理结束后收起进度。失败时显示原因，取消后恢复可操作状态，迟到的进度不再显示。','取消后再返回晚到的进度，确认界面保持结束状态。');
 add('兼容范围',/覆盖升级|老用户升级|低版本升级/,/旧记录|已完成|迁移|已展示|重启|不重复/,'已有用户升级后如何处理','曾经完成和中途中断需要分别定义。','升级时保留已有完成记录。已完成的步骤不重复展示，未完成的步骤允许继续。','准备已完成、未完成和无记录三组进行覆盖升级。');
 if(scope.some(x=>x!=='PC'))add('跨端交互',/右键|悬停|鼠标移入/,/长按|点按|轻触|手机端不涉及|仅限桌面/,'手机端如何触发同一操作','所选平台含移动端，鼠标交互在触屏上不可用。','手机端点击条目右侧的「更多」展开操作菜单，点击外部收起，不触发条目跳转。','分别用桌面和触屏打开菜单并取消，核对结果。');
 if(has(/自动发送/) && has(/不自动发送|仅回填/) && has(/(?:^|[，。；\n])[^不\n。；]{0,18}自动发送/m))add('表述核对',/自动发送/,/分场景|仅当|仅限/,'检查两种发送时机是否属于同一入口','文中同时出现自动发送和仅回填，若针对同一入口，需统一。','当前入口只回填内容，用户确认后再发送。','从同一入口分别取消和确认，核对实际发送次数。','待确认');
 return edits;
}
if(typeof module!=='undefined')module.exports={inspect};
if(typeof document!=='undefined'){
 const el=id=>document.getElementById(id),all=s=>Array.from(document.querySelectorAll(s)),draft=el('text');
 const txt=(tag,s,cls='')=>{const e=document.createElement(tag);e.textContent=s;e.className=cls;return e};
 let run=null,mode='edits',timer,reader,version=0;
 const toast=s=>{el('toast').textContent=s;el('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>el('toast').hidden=true,2600)};
 function change(){version++;run=null;el('report').hidden=true;el('idle').hidden=false;el('export').disabled=el('copy').disabled=true;el('count').textContent=draft.value.trim().length+' 字';el('info').textContent='';el('run').firstChild.nodeValue='开始审查 '}
 const replace=()=>!draft.value.trim()||confirm('替换当前文档及未导出的审查结果？');
 draft.oninput=change;
 const scope=()=>all('.platform button[aria-pressed=true]').map(b=>b.innerText);
 for(const b of all('.platform button'))b.onclick=()=>{if(b.getAttribute('aria-pressed')==='true'&&scope().length===1)return toast('请选择至少一个端');b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));change()};
 const copy=async s=>{try{await navigator.clipboard.writeText(s);toast('已复制')}catch{const t=txt('textarea','');t.value=s;document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();toast(ok?'已复制':'请手动复制建议')}};
 function render(){
  const cards=el('cards');cards.replaceChildren();
  all('[data-show]').forEach(b=>b.classList.toggle('current',b.dataset.show===mode));
  run.forEach((item,i)=>{
   const card=txt('div','','item'),head=txt('div','','row'),go=txt('button','第 '+item.no+' 段 ↗','quiet');
   head.append(txt('h3',(i+1)+'. '+item.title),go);card.append(head);
   go.onclick=()=>{draft.focus();draft.setSelectionRange(item.start,item.start+item.line.length);draft.scrollTop=(item.no-1)/Math.max(1,draft.value.split('\n').length)*draft.scrollHeight};
   if(mode==='edits'){
    const use=txt('button','复制这段','quiet');
    use.onclick=()=>copy(item.body);
    card.append(txt('blockquote',item.line.slice(0,180)),txt('p',item.why),txt('div',item.body,'words'));
    const foot=txt('div','','row');foot.append(txt('span',item.rule+' · 建议稿，待确认','evidence'),use);card.append(foot)
   }else card.append(txt('div',item.test,'words'),txt('p','预期：'+item.body));
   cards.append(card)
  });
  if(!run.length)cards.append(txt('p','未匹配明确缺口。请继续核对文档中的实际业务规则、图片和边界，当前结果不代表验收通过。','item'))
 }
 function start(){
  if(/^https?:\/\/\S+$/.test(draft.value.trim())){help(true);el('url').value=draft.value.trim();return}
  if(draft.value.trim().length<2||draft.value.length>160000){el('info').textContent='请输入 2 至 16 万字的正文。';return}
  run=inspect(draft.value,scope());mode='edits';el('report').hidden=false;el('idle').hidden=true;
  el('summary').replaceChildren(txt('b','建议修改 '+run.length+' 处'),txt('span',scope().join(' / ')+'　·　请按实际产品决定确认后采用'));
  el('export').disabled=el('copy').disabled=false;el('run').firstChild.nodeValue='重新审查 ';render();
  if(innerWidth<=800)el('result').scrollIntoView({behavior:'smooth'})
 }
 const md=()=>['# 文档修改清单',scope().join(' / ')+' · 以下均为建议稿，需确认后采用。',...(run.length?run.map((x,i)=>'## '+(i+1)+'. '+x.title+' · 第 '+x.no+' 段\n\n> '+x.line.slice(0,180)+'\n\n'+x.why+'\n\n'+x.body):['未命中明确缺口。'])].join('\n\n');
 el('run').onclick=start;el('copy').onclick=()=>copy(md());
 el('export').onclick=()=>{const a=txt('a','');a.download='文档修改清单.md';a.href=URL.createObjectURL(new Blob([md()],{type:'text/markdown;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1800)};
 all('[data-show]').forEach(b=>b.onclick=()=>{mode=b.dataset.show;render()});
 function sample(i){if(!replace())return;el('name').textContent='示例 · '+samples[i][0];draft.value=samples[i][2];change();start()}
 samples.forEach(([name,detail],i)=>{const b=txt('button',name+' ↗');b.append(txt('small',detail));b.onclick=()=>sample(i);el('examples').append(b)});
 el('example').onclick=()=>sample(0);
 el('clear').onclick=()=>{if(!replace())return;draft.value='';change();el('name').textContent='直接输入或拖入文档';draft.focus()};
 function help(link){el('title').textContent=link?'从飞书导入':'使用说明';el('explain').hidden=link;el('feishu').hidden=!link;el('help').showModal()}
 el('link').onclick=()=>help(true);el('how').onclick=()=>help(false);el('close').onclick=()=>el('help').close();
 el('open').onclick=()=>{try{const u=new URL(el('url').value.trim());if(u.protocol!=='https:'||!/(^|\.)feishu\.cn$/i.test(u.hostname)||!/^\/(docx|doc|wiki)\/[a-z0-9_-]+\/?$/i.test(u.pathname)||u.username||u.password||u.port)throw Error();window.open(u.origin+u.pathname,'_blank','noreferrer,noopener');el('help').close()}catch{el('urlerror').textContent='请粘贴有效的飞书文档链接。'}};
 el('paste').onclick=()=>{draft.focus();toast('在输入框粘贴需要审查的正文')};
 el('choose').onclick=()=>el('file').click();el('file').onchange=()=>{const f=el('file').files[0];el('file').value='';if(f)load(f)};
 function helpers(){
  if(!reader)reader=new Promise((yes,no)=>{const s=document.createElement('script');s.src='reader.js';s.onload=yes;s.onerror=()=>{reader=null;no(Error('解析组件加载失败，请粘贴正文。'))};document.head.append(s)});
  return reader
 }
 async function load(f){
  if(!/\.(docx|txt|md|markdown|pdf)$/i.test(f.name)||!f.size||f.size>15728640)return toast('只支持 15 MB 以内的 Word、PDF、MD 或 TXT');
  if(!replace())return;const id=++version;el('info').textContent='正在当前浏览器内解析…';el('run').disabled=true;
  try{
   await helpers();const doc=await parse(f);if(version!==id)return;
   if(!doc.body.trim()||doc.body.length>160000)throw Error('未提取到文字或超出 16 万字，请粘贴正文。');
   draft.value=doc.body;change();el('name').textContent=f.name;el('info').textContent=doc.warn||'文档已读取。请核对正文。';
  }catch(e){if(version===id)el('info').textContent=e.message||'请改用粘贴正文。'}finally{el('run').disabled=false}
 }
 document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();el('drop').classList.add('drag')}});
 document.addEventListener('dragleave',e=>{if(!e.relatedTarget)el('drop').classList.remove('drag')});
 document.addEventListener('drop',e=>{e.preventDefault();el('drop').classList.remove('drag');if(e.dataTransfer.files.length===1)load(e.dataTransfer.files[0])});
}
