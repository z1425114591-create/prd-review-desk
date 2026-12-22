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

;
'use strict';
// Assess the current draft only. Never infer release, policy or permission from an older implementation.
function missingReferences(raw){
 const rows=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const refs=new Set(),present=new Set();
 for(const x of rows){
   const head=x.match(/^(?:#{1,6}\s*)?(?:第\s*)?(\d+(?:\.\d+)*)(?:[、.．](?!\d)\s*|\s+|章|节|$)/);
   if(head)present.add(head[1]);
   for(const clause of x.split(/[；。！？\n]/)){
    if(/外部|另见文档|其他文档|其他需求|参见附件|上一版|旧版文档/.test(clause))continue;
    // Treat a list of named sections as separate references, not just its first item.
    for(const m of clause.matchAll(/(?:(?:详见|参见|见|参照|以)\s*(?:(?:本稿|本文|下文)\s*)?(?:第\s*)?|第\s*)(\d+(?:\.\d+){1,3}(?:\s*(?:节\s*)?(?:和|或|以及|及|与|、|，|,|\/)\s*(?:第\s*)?\d+(?:\.\d+){1,3})*)(?=\s*(?:节|的|为准|所述|中|[，、,：:）)】]|$))/g)){
     if(m[0].startsWith('以')&&!/^为准/.test(clause.slice(m.index+m[0].length).trim()))continue;
     for(const id of m[1].match(/\d+(?:\.\d+)+/g))refs.add(id)
    }
    for(const m of clause.matchAll(/第\s*(\d+)\s*章(?:为准|所述|说明|详述|执行|规定|中)|(?:详见|参见|见)\s*第\s*(\d+)\s*章/g))refs.add(m[1]||m[2])
   }
 }
 return [...refs].filter(key=>![...present].some(x=>x===key||x.startsWith(key+'.')))
}
function outstandingRows(raw){
 const rows=(typeof lineMap==='function'?lineMap:require('./gaps.js').lineMap)(raw),out=[];let active=false,chapter=0,listIndex=0;
 for(const row of rows){
  const x=row.quote;
  const label=x.replace(/^#{1,6}\s*/,'').replace(/^(?:第\s*[一二三四五六七八九十0-9]+\s*章|[一二三四五六七八九十]+、|\d+(?:\.\d+)*(?:[.、．)）]|\s+)|[-*•])\s*/,'');
  if(/^(?:待确认(?:事项|项|问题|内容)?|未决问题|待决事项|待对齐事项)[：:]?$/.test(label)){
   active=true;listIndex=0;chapter=Number(x.match(/^(?:#+\s*)?第?\s*(\d+)/)?.[1]||0);continue
  }
  const numbered=Number(x.match(/^(\d+)[.、．)）](?!\d)/)?.[1]||0);
  if(active&&(/^(?:#{1,6}\s|第\s*[一二三四五六七八九十0-9]+\s*章)/.test(x)||
   /^(?:旧版留档|旧版原型|留档说明|历史参考|附录|参考资料|修订记录)(?:[\s：:｜|]|$)/.test(label)||
   /^(?:[|｜]\s*)?(?:前置条件\s*[|｜]\s*输入或操作\s*[|｜]\s*通过条件|场景\s*[|｜]\s*处理规则\s*[|｜]\s*预期效果)/.test(label)||
   /^(?:验收(?:标准|条件|步骤|用例)?|附录|后续章节|修订记录|历史记录|发布计划|旧版留档|参考资料|埋点(?:需求|方案)?|变更记录)[：:]?$/.test(label)||
   (chapter&&numbered>chapter&&numbered!==listIndex+1&&!/[，。？?！]/.test(label)&&label.length<25)))active=false;
  if(active&&numbered)listIndex=numbered;
  if(/^(?:旧版留档|旧版方案|旧版原型|留档说明|历史参考|历史方案|已解决|已确认|已废弃|已决定|不再需要确认|历史记录|已结论|无待确认|已关闭|无需确认|暂无|无$)/.test(label))continue;
  if(active&&label.length>=2&&!/^https?:|^[-—\s]+$/.test(label) ||
    /(?:待确认|待核对|仍需确认|待联调|待产品决定|有待确认|暂未明确)/.test(label)&&!/(?:无需|不用|已经|已完成)确认/.test(label))out.push({...row,section:active});
 }
 const named=out.filter(x=>x.section);
 return named.length?named:out
}
function reviewCandidates(r,rows,suggestions){
 const lineOK=x=>Number.isInteger(x?.n)&&typeof x.quote==='string'&&x.quote.trim().length>=3&&rows[x.n-1]?.quote.includes(x.quote);
 const kept=[],removed=[...(r.sourceExcluded||[])],seen=new Set();
 const ready=r.reconciliation;
 const localIndex=new Map((ready?.candidates||[]).map((x,i)=>[x,i+1]));
 const clean=s=>String(s||'').toLowerCase().replace(/[\s\p{S}\p{P}]/gu,'');
 const full=clean(rows.map(e=>e.quote).join('\n'));
 for(const x of suggestions){
  let why='',cite;
  const key=clean(x.body);
  // A near-identical suggestion with a different title must not be repeated in another paragraph.
  if(x.tag==='模型建议'&&key.length>=10&&kept.some(prev=>{
   const a=clean(prev.body);
   return a.length>=10&&(a.includes(key)||key.includes(a)&&a.length/key.length>0.88)
  }))why='重复建议';
  const id=localIndex.get(x.title),choice=['已选择','待选择'].includes(x.tag);
  if(!choice&&x.tag==='已有依据'&&!r.history)x.tag='复盘建议';
  if(!choice&&ready&&id&&x.tag!=='模型建议'){
   const check=ready.checks.find(c=>c.index===id);
   if(!lineOK(check))why='缺少可定位的复核证据';
   else{
    cite=check;
    if(check.status!=='未覆盖')why=check.status;
    else x.basis+=' · 对照第 '+check.n+' 段「'+check.quote+'」。'+check.reason
   }
  }
  if(!choice&&!why&&(seen.has(key)||full.includes(key)))why='原文已覆盖或建议重复';
  if(!choice&&!why&&x.tag==='模型建议'){
    const z=r.suggestions?.find(e=>e.n===x.n&&e.title===x.title);
    if(ready&&(!lineOK(z)||!z.delta||!Array.isArray(z.related)||!z.related.every(lineOK)))why='缺少可定位的复核证据';
    if(z?.delta)x.delta=z.delta;
    if(z?.related?.length)x.basis+=' · 另见 '+z.related.map(y=>'第 '+y.n+' 段「'+y.quote+'」').join('、')
  }
  if(why){removed.push({title:x.title,why,cite,model:x.tag==='模型建议'});continue}
  seen.add(key);kept.push(x)
 }
 r.excluded=removed;
 suggestions.splice(0,suggestions.length,...kept)
}
function coverageLine(r){
 const origin=r.coverage?(r.coverage.expected?'目录与正文标题 '+r.coverage.matched+'/'+r.coverage.expected:'已滚动到文末，未取得目录')+(r.coverage.last?' · 最后标题「'+r.coverage.last+'」':''):r.url?'未验证链接全文，仅按当前文字审查':'仅按本次输入的文字审查';
 return origin+' · '+(r.paragraphs||0)+' 个非空段落（含标题）'+(r.hasImages?' · '+r.hasImages+' 处图片或嵌入内容未读图':'')
}
function auditExcerpt(r){
 const lines=[coverageLine(r)];
 if(r.aiReceipt){
  const a=r.aiReceipt;
  lines.push('模型请求 '+a.request+' · '+a.model+' · '+a.time+' · 输入 '+a.paragraphs+' 段，复核本机候选 '+r.reconciliation.checks.length+'/'+a.candidates+' 条。此编号由本机生成。')
 }
 if(r.excluded?.length)lines.push('未计入修改稿的候选',...r.excluded.map(e=>e.title+' · '+e.why+(e.cite?' · 第 '+e.cite.n+' 段「'+e.cite.quote+'」 '+e.cite.reason:'')));
 if(r.pendingSource?.length)lines.push('原稿列出的待确认内容',...r.pendingSource.map(x=>'第 '+x.n+' 段　'+x.quote));
 return lines.join('\n')
}
if(typeof module!=='undefined')module.exports={missingReferences,outstandingRows,reviewCandidates,coverageLine,auditExcerpt};


;
const rules=[
 ['版本与范围','产品','先对齐人群、迭代与生效稿。文件较新不代表已经定稿。'],
 ['入口覆盖','产品 / 设计','拆开谁看得到、谁能改、改动影响谁，并检查复用面板和排除入口。'],
 ['操作与数据','产品 / 测试','区分点击、回填与提交。检查重复触发、已有草稿、取消和保留。'],
 ['状态与返回','设计 / 测试','核等待、空数据、失败、恢复和重新进入。只对涉及的状态提出检查。'],
 ['版本与存量','产品 / 研发','区分升级、新装、换号、旧状态，核对首显、完成与中断。'],
 ['依赖与回退','研发 / 测试','区分失败、拒绝、不可用与迟到。核用户可见结果和恢复条件。'],
 ['资格与补齐','产品 / 测试','按入口核入选、数量、来源、去重和禁补条件。'],
 ['双端变更','产品','改期、拆单或重开须核当前单号、原文与变更记录。旧摘要可能没同步。'],
 ['发布与实现','研发','核版本、渠道、完整提交与逐入口行为。标签、工单状态和仅搜到关键词均不足。'],
 ['评审收尾','决策人','对照明确决定和适用范围。没有直接依据不代任何人表态。']
];
function evaluateDraft(text,scope,answers={},example=null){
 const t=text.trim(), lines=t.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const title=(lines[0]||'未命名需求').replace(/^[\s#*>\-]+/,'').slice(0,55)||'需求草稿';
 const r={title,scope,patch:[],notes:[],questions:[],tests:[],summary:'',source:'本次输入的文档，行号按非空段落计。尚未核对外部原文及发布基线。',selected:[],history:false};
 const match=re=>re.test(t), src=re=>{let i=lines.findIndex(s=>re.test(s));return i<0?'':'第 '+(i+1)+' 段 · '+lines[i].slice(0,115)};
 const note=(kind,rule,body,re)=>r.notes.push([kind,rule,body,re?src(re):'']);
 const test=(entry,action,expect)=>r.tests.push([entry,action,expect]);
 const ask=(id,rule,q,why,opts,re)=>{
   const ans=answers[id];
   if(ans && ans.trim()){(r.selectionSource??={})[q]=src(re);r.selected.push([q,ans]);r.patch.push(ans);return}
   r.questions.push({id,rule,q,why,opts,source:src(re)});
 };
 const hist=example && example.text===t && example.scope.join()===scope.join() && example.patch;
 if(hist){
   Object.assign(r,{history:true,source:example.source,url:example.url,summary:example.summary,notes:example.notes.slice(),tests:example.tests.slice(),patch:[example.patch]});
 }else{
 const lib=false,featured=false,task=false,landing=false,negative=false,inspiration=match(/推荐位|推荐卡/);
 const ui=match(/点击|点按|打开|入口|面板|按钮|列表|卡片|切换|对话|页面|界面|首页|搜索|滑动|展示|显示/);
 const pending=/待定|待决|未决定|尚未确定|看情况|待拍板|二选一|待产品确认|未定|待商议/;
 const clauses=t.split(/[，。！；\n,;！]/).map(s=>s.trim()).filter(Boolean);
 const entryRe=/普通列表|首页|搜索结果|搜索页|详情页|对话页|列表页|设置页|个人中心|登录页|工作台|通知栏|侧边栏|输入框|引导页|更多菜单|新对话|分享页|编辑页|推荐区|(?:上传|收藏|提交|删除|发送|复制|下载|确认|授权|取消|忽略|重试|分享|连接|保存|编辑|添加|开始|继续|购买|导入|发布|导出|搜索|预览|生成|登录|退出|同步|查看|下一步|返回|重置)按钮/g;
 let entries=[...new Set(t.match(entryRe)||[])].slice(0,14);
 const quantified=/(?:至少|保底|不少于|不低于|固定(?:展示|显示)?|每次(?:展示|显示)|必须(?:展示|显示)|补(?:齐)?[至到])\s*(?:展示|显示|提供|推荐|返回|有|为)?\s*(\d{1,3}|[一二两三四五六七八九十])\s*(条|张|个|项|款)/;
 const count=t.match(quantified)||t.match(/不足\s*(\d{1,3}|[一二两三四五六七八九十])\s*(条|张|个|项|款).{0,10}(?:需要|要|必须|应)补齐/);
 const listed=match(/列表|卡片|推荐|展示|显示|结果/);
 const fallback=match(/云控|运营池|备用池|兜底池|后台精选|预设(?:内容|卡片|问题)|默认列表|本地(?:内容|卡片|预设)/);
 if(!match(/(?:\d+\.){1,2}\d+|本期|一期|二期|版本|本次|新增|本轮|这次|目标用户/))note('缺证据','R01','标注本次适用的用户、迭代与明确排除范围，便于核对前后两版。');
 if(match(/#\d{5,}|调期|拆单|替代工单|原单/))note('产品核实','R08','对照关联单的当前迭代、改动记录和生效条款，不能只看旧摘要。',/#\d{5,}|调期|拆单|替代工单/);
 if(count&&listed&&(!featured||inspiration)&&!negative){
   const n=Number(count[1])||('零一二三四五六七八九十'.indexOf(count[1].replace('两','二'))), unit=count[2],target=n+' '+unit;
   const promise=match(/(?:必须|需要|应当|需|要|用|会|做|进行|自动|云控|预设|兜底|后|来)补齐|补(?:齐)?[至到]|不足.{0,12}(?:则|时|就|，)补齐|不足.{0,16}补齐(?![？?])/)&&!clauses.some(s=>/不补齐|无需补齐|不用补齐|是否补齐|是否需要补齐|补齐.{0,6}待定/.test(s));
   const all=match(/不足|不够|少于|缺少|缺口|少返回|低于/);
   const resolved=answers.qty||'';
   if(!promise&&!match(/不补齐|不拼接|仅展示实际|只展示已有|按实际|按有效|有几条展示几条/)){
     ask('qty','R07','有效结果不足 '+target+'时，用户看到什么？','当前有最低数量承诺。不同兜底会影响内容来源和用户实际看到的数量。',[
     ['云控内容补足','有效结果不足 '+target+'时，保留已有结果，按云控顺序去重补至 '+target+'。云控也不足时按有效数量展示。'],
     ['预设内容补足','有效结果不足 '+target+'时，用预设内容去重补至 '+target+'，不足时按实际数量展示。'],
     ['按实际数量展示','取消最低 '+target+' 的承诺，按合规结果的实际数量展示，不拼接内容。']],count[0]?new RegExp(count[0]):quantified);
   }else if(promise){
     if(!fallback)note('缺证据','R06','补齐目标已定。核对候选来自哪里、是否去重，以及全部候选仍不足时的已有约定。',/补齐|补至/);
     if(!all)note('产品核实','R07','确认补齐触发条件是否仅限合规候选不足。',/补齐|补至/);
   }else if(!resolved)note('产品核实','R07','最低数量与按实际条数展示可能冲突，先核同一入口的适用稿及豁免条件。',quantified);
   test('数量边界','分别返回 '+n+'、'+Math.max(n-1,0)+'、0 '+unit+'，另备一条可用且不重复的候选。',resolved||(promise?'缺一条且有合规候选时应补至 '+target+'，足量不得多补。零条和来源不足分别核对。':'按选定的数量策略核对展示数与来源，尚未决定时保留待测。'));
 }else if(!featured&&!negative&&inspiration&&match(/补齐|补足/)){
  test('推荐内容','准备刚好足量、少一条、零条三组，检查可用候选和重复项。','对照本入口明确的补齐要求，记录展示结果、顺序和来源。');
 }
 const asyncUI=match(/加载|拉取|请求|网络|接口|推荐|搜索|上传|导入|同步|提交|权限|云控|保存/);
 const fail=/失败|断网|超时|弱网|出错|加载不了|网络异常/;
 if(asyncUI&&!lib&&!task&&!landing){
   if(clauses.some(s=>fail.test(s)&&pending.test(s)) && !match(/(?:支付|扣款|删除)/)){
     ask('failure','R04','加载失败时，用户怎么继续？','重试、保留旧内容和退出会产生不同的下一步。',[['提示并重试','加载失败时展示失败说明与「重试」，点击后重新加载，不重复追加结果。'],['保留上次内容','加载失败时保留上次成功内容并标明未更新，无历史内容时展示说明和重试入口。'],['提示并返回','加载失败时说明原因并提供返回入口，保留进入前的上下文。']],fail);
   }else if(!match(fail)&&!answers.failure)note('设计核实','R04','未定位到异常后的可见结果。核原型是否已有失败提示及恢复入口，避免把无数据误当成失败。',/加载|请求|推荐|搜索|上传|同步|接口|权限/);
   if(!match(/加载|等待|骨架|占位|处理中|进度/)&&listed)note('设计核实','R04','核对等待期间显示内容，以及请求结束后如何退出等待态。',/推荐|接口|列表|搜索/);
   if(listed&&!match(/无结果|空态|为空|空列表|没有数据|暂无|无数据|零条|0\s*条|隐藏该|0\s*个/))note('缺证据','R04','未定位到零结果的表现。单测请求成功但结果为空，明确保留哪些区域、用户还能做什么。',/列表|推荐|卡片|结果/);
   test('异常与恢复','断网进入，再恢复网络。与请求成功但没有内容的一组对照。',answers.failure||'核对异常提示、恢复入口和重复请求。未写明的表现请对照原型。');
 }
 if(!task&&match(/回填|带入|填入|预填|一键发送/)){
  if(!match(/确认后发送|手动发送|点击发送|不自动发送|自动发送|直接发送|不发送|用户发送|由用户发送/)){
    if(clauses.some(s=>pending.test(s)&&/发出|发起|发送|回填|带入|预填|提交/.test(s)))ask('send','R03','内容填入后何时发出？','直接发送会跳过用户检查内容的机会。',[['等待用户发送','点击后只填入输入框，允许编辑，由用户点击发送。'],['点击立即发送','点击后立即发送一次，操作入口明确标示会发送，重复点击不重复提交。']],/填入|回填|带入|预填/);
    else note('缺证据','R03','未找到回填与真正发送的分界，先对照交互稿和请求记录。',/填入|回填|带入|预填/);
  }
  test('输入与发送','预留未发送草稿，点击入口，观察内容和发送次数，返回后再进。',answers.send||(match(/确认后发送|手动发送|不自动发送|由用户发送|不发送/)?'确认前不发送。确认一次只发一条，另核原草稿如何保留。':'按正文对照发送时机与草稿保留，不把填入等同于发送。'));
 }
 if(!lib&&!task&&match(/开关|设置项|偏好/) && !match(/保存|重启|重登|账号|下次|本次|本轮|仅当次/)){
  if(clauses.some(s=>pending.test(s)&&/记住|范围|生效|保留|偏好|开关/.test(s)))ask('save','R02','切换后，对哪些操作生效？','不同保存范围会改变下次进入时的结果。',[['仅这一次','本次操作生效，结束后还原原有设置。'],['仅当前会话','本会话内保留选择，其他会话不变。'],['本机同账号','同一设备同一账号保存选择，下次进入继续使用，切换账号互不影响。']],/开关|设置项|偏好/);
  else note('缺证据','R02','未定位到设置保留范围。请核会话、设备、账号与下一次操作的生效边界。',/开关|设置项|偏好/);
  test('设置入口','切换后返回，再重启、换号。',answers.save||'核对选择在哪些入口保留，未决时记录差异。');
 }
 if(match(/授权|权限|相机|麦克风|地理定位|定位服务|位置访问|获取位置|日历/)&&!lib&&!match(/拒绝|无权限|未授权|关闭权限|权限不足|撤销|撤权/)){
  note('研发核实','R06','核首次未授权、明确拒绝、授权后再撤回三个分支，记录哪些功能仍能使用。',/授权|权限|相机|麦克风|地理定位|定位服务|位置访问|获取位置|日历/);
  test('权限入口','分别拒绝和撤回权限后进入目标页。','不越权读取，记录可继续操作的范围及恢复入口。');
 }
 const deletion=/(?:删除|移除|清空)(?!(?:了|本地|的|所有|已有|旧|本机|全部|应用|客户端|页面|当前|历史|用户|对话|相关|对应|\s){0,5}(?:缓存|进度|状态|动画|提示|高亮|焦点|输入框|图标|占位|标记|搜索词|搜索框|加载态|选中态|选择态|入口|气泡|弹窗|面板|按钮|文案))/;
 if(match(deletion)&&!match(/撤销|确认删除|二次确认|不可恢复|仅移除|不删除|回收站/)){
  note('产品核实','R03','区分从列表移除和删除原数据，核对取消、关联内容和可恢复范围。',deletion);
  test('删除入口','用可恢复的测试数据，比较取消和确认，返回后重进。','核对原对象、关联内容和同步范围，取消不得变更数据。');
 }
 if(match(/PC|桌面端|电脑端|跨端|多端/i)&&scope.some(p=>p!=='PC')&&!match(/本期不含PC|PC 不涉及|不涉及 PC|排除 PC|不做 PC/i)){
  if(!match(/差异|各端|长按|手势|点按|独立保存|不互通|分端|触摸/))note('研发核实','R02','对齐实际涉及的端、字段缺失和旧端兼容。PC 悬停或右键操作需给手机上的入口。',/PC|桌面端|电脑端|跨端|多端/i);
  test('跨端对照','用相同账号和对象分别操作涉及的端。','核对数据、操作方式、状态保留和允许的差异。');
 }
 if(match(/Redis|Protobuf|RecyclerView|SQLite|数据库索引|技术选型|缓存框架|WebSocket/i))note('技术选择','R03','不改变用户可见结果的实现方式交给研发。验收正文保留用户动作与可观察结果。',/Redis|Protobuf|RecyclerView|SQLite|数据库索引|技术选型|缓存框架|WebSocket/i);
 if(!lib&&!task&&!landing&&!featured){
  let n=0;
  for(const clause of clauses){
   if(!pending.test(clause)||clause.length>82||!/(?:是否|还是)/.test(clause))continue;
   if(/技术选型|数据库|缓存|框架|SDK|接口字段|代码|服务端|客户端实现|领导|权限审批/.test(clause))continue;
   if((r.questions.some(x=>x.id==='failure')||answers.failure)&&fail.test(clause))continue;
   if((r.questions.some(x=>x.id==='qty')||answers.qty)&&/补齐|不足|保底|补足/.test(clause))continue;
   if((r.questions.some(x=>x.id==='send')||answers.send)&&/发送|发出|回填/.test(clause))continue;
   if((r.questions.some(x=>x.id==='save')||answers.save)&&/保留|生效|开关/.test(clause))continue;
   const phrase=clause.replace(/(?:待定|待决|未决定|尚未确定|待拍板|二选一|待产品确认|未定|待商议|[？?：:])/g,'').trim();
   const ref=new RegExp(clause.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&'));
   if(phrase.includes('是否')){
    const [condition,what]=phrase.split('是否');
    if(!what||what.length<2||what.length>32)continue;
    const act=what.replace(/^需要|^要/,'');
    const prefix=condition?condition+'，':'';
    ask('branch'+n++,'R10',phrase+'？','该条明确标注待决。核对选项是否符合原意，也可直接写下选择。',[['是，'+what,prefix+what+'。'],['否，'+(what.startsWith('需要')?'无需':'不')+act,prefix+(what.startsWith('需要')?'无需':'不')+act+'。']],ref);
   }else{
    const choices=phrase.split('还是');if(choices.length!==2||!choices.every(x=>x.length>1&&x.length<=30))continue;
    ask('branch'+n++,'R10',phrase+'？','原文列出两种行为。选择实际生效的一种，补充适用条件。',choices.map(x=>[x,'该场景采用「'+x+'」。']),ref);
   }
   if(n>=4)break
  }
 }
 if(match(/线上已|已经上线|已发布|已合入|已修复|漏做|已提测/))note('缺证据','R09','文档描述不能证明实际发布或实现漏做。请补同一构建、配置、预期与复现记录。',/线上已|已经上线|已发布|已合入|已修复|漏做|已提测/);
 if(!entries.length&&!task&&!lib&&!landing&&!featured)note('缺证据','R02','未定位到明确的触发入口。补充谁在什么条件下，从哪里执行哪个动作。');
 if(match(pending)&&!r.questions.length&&!r.selected.length)note('产品核实','R10','原文有待定表述，先比对最近明确反馈。若仍影响用户行为，再交产品选择。',pending);
 const direct=lines.filter(s=>!pending.test(s)&&!/^#|原型|旧版|已废弃|历史|曾经|原来|建议|待核|技术|可能|接口|Redis|Protobuf|RecyclerView|[？?]/.test(s)&&s.length<=180&&/点击|点按|进入|长按|返回|禁止|不得|仅展示|不允许|不自动|保留|选择后|只展示|切换后|完成后|显示|上传后/.test(s));
 if(!r.questions.length&&!r.patch.length&&!lib&&!task&&!landing){r.patch.push(...direct.filter(s=>!answers.qty||!quantified.test(s)).slice(0,3));if(r.patch.length)r.quoted=true;}
 if(!lib&&!task&&!landing)for(const e of entries.slice(0,7)){
   const s=direct.find(x=>x.includes(e)&&x.length>5&&(!answers.qty||!quantified.test(x)));
   test(e,'按文档从「'+e+'」触发，完成后返回并再次进入。',s?'核对原句「'+s+'」并记录返回状态。':'核对触发对象、操作结果与返回状态，缺少明确预期时先补证。');
 }
 if(!r.tests.length)test(ui?'主流程':'入口待定位','准备目标人群样本和不符合条件的对照组，分别执行核心操作。','补充可观察结果、禁止行为和重复进入的预期后再验收。');
 if(!ui&&!direct.length)note('缺证据','R03','尚未识别具体的用户动作与结果，需核原文中的触发条件和验收预期。');
 r.summary=r.questions.length?'先确定会改变用户体验的选择，再核对剩余证据。':r.selected.length?'已把本轮选择整理进补充稿。请核对余下的文档与代码证据。':'未识别到必须二选一的产品问题。请核对正文依据、入口与代码证据。';
 }
 r.status=r.questions.length?'需补决策':'待核实';
 r.notes.push(['代码预审','R09',r.history?'历史资料仅供对照，不能证明当前版本。重新提需前须核本次发布与入口链路。':'缺少本需求同批发布与代码证据。核对 '+scope.join('、')+' 的渠道版本、完整提交、逐入口调用和返回结果。']);
 return r;
}

;
// Compare the actual text with the applicable user-visible results. No code hit can decide a product rule.
function compactDraft(s){return String(s||'').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase()}
function lineMap(raw){
 let group='',section='',out=[];
 for(const row of raw.split(/\r?\n/)){
  const quote=row.trim();if(!quote)continue;
  if(/^(?:[一二三四五六七八九十]+、|#{1,3}\s)/.test(quote)&&quote.length<56){group=quote.replace(/^#+\s*/,'');section=''}
  if(/^(?:\d{1,2}[.、]\s*需求|[0-9]+(?:\.[0-9]+)+[ \u3000])/.test(quote)&&quote.length<45)section=quote;
  out.push({n:out.length+1,quote,where:section||group||'需求正文'})
 }
 return out
}
function docGaps(raw,r,answers={},model=[]){
 const rows=lineMap(raw),t=rows.map(l=>l.quote).join('\n'),full=compactDraft(t);
 const active=rows.filter(l=>!/^旧版(?:原型|方案)|^已废弃|^历史参考|^原型已作废/.test(l.quote));
 const seen=re=>re.test(t),hit=id=>(r.cases||[]).some(c=>c.id===id),suggestions=[],done=new Set();
 const find=pat=>typeof pat==='number'?rows[pat-1]:active.find(l=>pat.test(l.quote))||rows[0];
 const best=(...p)=>p.find(seen)||p[0];
 const add=(title,pattern,why,body,basis,tag='建议稿',op='补写')=>{
  const loc=find(pattern),clean=compactDraft(body);
  const undecided=loc&&/是否|还是|待定|待决|未决定|待产品确认/.test(loc.quote);
  const present=full.includes(clean)&&!(undecided&&['待选择','已选择'].includes(tag));
  if(!loc||!clean||present||done.has(clean)||suggestions.some(e=>e.title===title))return;
  done.add(clean);
  const focus=typeof pattern==='number'?'':loc.quote.match(pattern)?.[0]||'';
  suggestions.push({...loc,title,why,body,basis,tag,op,focus});
 };

 for(const e of r.findings||[])add(e.title,e.no,e.why,e.body,e.rule+' · 需核对当前交互稿','建议稿',e.action);
 const linkId={qty:/不足|至少|保底/,send:/回填|发送|带入|预填/,failure:/失败|异常|超时/,save:/开关|生效/};
 for(const q of r.questions){
  const n=Number((q.source||'').match(/^第 (\d+)/)?.[1]);
  add(q.q,n||linkId[q.id]||/待定/,q.why,q.opts[0][1],q.rule+' · 可在「待决」选择其他写法','待选择','改写')
 }
 for(const [title,answer] of r.selected){
  const id=Object.keys(answers).find(id=>answers[id]===answer);
  const selectedN=Number(r.selectionSource?.[title]?.match(/^第 (\d+)/)?.[1]);
  add(title,selectedN||linkId[id]||/待定|待决/,'本轮已确认，需把决定写回对应条款。',answer,'你在本轮确认的选择','已选择','改写')
 }
 for(const e of r.reviewEdits||[])if(e&&e.quote&&e.body&&t.includes(e.quote))add(e.title,rows.find(x=>x.quote.includes(e.quote))?.n,e.why,e.body,e.basis,'审查建议',e.op);
 for(const z of model){
  if(!rows[z.n-1]?.quote.includes(z.quote)||!z.quote.trim()||z.quote.length<3||z.body.trim().length<5)continue;
  if(suggestions.some(x=>x.n===z.n&&(x.title===z.title||compactDraft(x.body).includes(compactDraft(z.body)))))continue;
  add(z.title,z.n,z.why,z.body,'GPT-6.3 Astra · '+z.basis,'模型建议',z.op)
 }
 suggestions.sort((a,b)=>['待选择','已选择','已有依据'].indexOf(b.tag)<0&&['待选择','已选择','已有依据'].includes(a.tag)?-1:['待选择','已选择','已有依据'].includes(b.tag)&&!['待选择','已选择','已有依据'].includes(a.tag)?1:a.n-b.n);
 const audit=typeof reviewCandidates==='function'?reviewCandidates:require('./review-guard.js').reviewCandidates;
 audit(r,rows,suggestions);
 r.edits=suggestions;
 r.patch=suggestions.filter(x=>x.tag!=='待选择').map(x=>x.body);
 r.quoted=false;
 r.docSummary=overview(r,rows);
 return r
}
function overview(r,rows){
 const items=r.edits,questions=items.filter(x=>x.tag==='待选择').length;
 const ready=items.filter(x=>['已有依据','已选择'].includes(x.tag)).length;
 const n=items.length-ready-questions;
 const count=[ready&&ready+' 处已有选择或回放依据',questions&&questions+' 处待你决定',n&&n+' 处建议待确认'].filter(Boolean).join('，');
 if(!items.length)return rows.length<3?'现有正文较短，暂未定位到可直接修改的条款。可用完整稿复审。':'在已读正文和适用规则内，暂未发现有依据的补写或改写项。';
 const labels=items.slice(0,2).map(x=>'「'+x.title.replace(/[？。]$/,'')+'」').join('、');
 const gap=items.some(x=>/失败|重复|撤回/.test(x.title))?'重点检查中断和恢复后的用户体验。':'优先看'+labels+'。';
 return count+'。'+gap
}



;
// Only request metadata is stored. No titles, URLs, excerpts, raw errors or credentials.
const callKey='review-desk-model-events-v1';
let progress=null,callFallback=[],storageUnavailable=false;
const clockText=ms=>{const s=Math.max(0,Math.floor(ms/1000));return [Math.floor(s/60),s%60].map(v=>String(v).padStart(2,'0')).join(':')};
function duration(ms){return ms<1000?'不到 1 秒':(ms>=60000?Math.floor(ms/60000)+' 分 ':'')+Math.floor(ms/1000)%60+' 秒'}
function calls(){
 if(storageUnavailable)return callFallback;
 try{
  const rows=JSON.parse(localStorage.getItem(callKey)||'[]');
  return Array.isArray(rows)?rows.filter(x=>x&&Number.isFinite(x.start)&&typeof x.id==='string').slice(0,50):[]
 }catch{storageUnavailable=true;return callFallback}
}
function storeCall(c){
 const rows=[c,...calls().filter(x=>x.id!==c.id)].sort((a,b)=>b.start-a.start).slice(0,50);
 callFallback=rows;
 try{localStorage.setItem(callKey,JSON.stringify(rows))}catch{storageUnavailable=true}
 updateCallLabel()
}
function updateCallLabel(){
 const rows=calls();
 $('callCount').textContent=rows.length?String(rows.length):'';
 if($('modal').open&&$('modalTitle').textContent==='模型调用记录')$('info').innerHTML=callList()
}
function estimate(source){
 const recent=calls().filter(x=>x.status==='ok'&&x.source===source&&Number.isFinite(x.total)&&x.total>0).slice(0,10);
 if(recent.length<3)return source==='link'?'文档越长，读取和核对越久。模型单次最多等待 3 分钟。':'模型单次最多等待 3 分钟，代码预审另计。';
 const vals=recent.map(x=>x.total).sort((a,b)=>a-b),k=Math.floor(vals.length/2);
 return '最近 '+vals.length+' 次'+(source==='link'?'飞书':'正文')+'审查总用时中位数约 '+duration((vals[k]+vals[vals.length-1-k])/2)+'。'
}
function callList(){
 const items=calls();
 const labels={ok:'收到回执',error:'请求失败',timeout:'等待超时',invalid:'回执不完整',detached:'结果未确认',sent:'等待回执'};
 const rows=items.map(x=>{
  const local=progress?.call?.id===x.id;
  const state=x.status==='sent'&&!local?'detached':x.status;
  const status=labels[state]||'结果未确认';
  const stamp=new Date(x.start).toLocaleString('zh-CN',{hour12:false});
  const cost=x.end!=null?duration(x.end-x.start):local?'<span id="callClock">'+clockText(Date.now()-x.start)+'</span>':'未记录';
  return `<article class="callLine"><div class="row"><b>GPT-6.3 Astra</b><span class="callTag ${state==='ok'?'good':state==='sent'?'live':'warn'}">${status}</span></div>
   <div>${esc(stamp)} · ${x.source==='link'?'飞书':'正文或文件'} · ${esc(x.lines)} 段</div>
   <div>请求耗时 ${cost}${x.total!=null?'　整轮用时 '+duration(x.total):''}</div>
   <div class="source">${x.receipt?'本机回执 '+esc(x.receipt):'浏览器请求 '+esc(x.id)}${state==='ok'?' · 已核对 '+esc(x.checked)+' 条候选':''}${x.reason?' · '+esc(x.reason):''}</div></article>`
 }).join('');
 return '<p class="logNote">'+(storageUnavailable?'浏览器存储不可用，仅保留本页记录。':'本浏览器最近 50 次请求，仅保存时间、状态和数量等信息，不保存正文。')+'本机回执由工作台生成，无法核实账单或额度。</p>'+
 (rows||'<div class="emptyCalls"><b>暂无模型请求</b><p>'+(server?'本轮进入模型审查后会在这里显示。样例和读取文档不会调用模型。':'浏览器初审不调用模型。请进入本机完整版查看调用记录。')+'</p></div>')
}
function openCalls(){modal('模型调用记录',callList())}
function startCall(r,payload){
 const c={id:globalThis.crypto?.randomUUID?.().slice(0,12)||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),
  start:Date.now(),lines:payload.正文.length,status:'sent',source:progress.source};
 progress.call=c;storeCall(c);return c
}
function recordEnd(c,status,details={}){
 if(!c)return;
 Object.assign(c,details,{end:Date.now(),status});
 storeCall(c)
}
function clearProgress(){
 $('loginAction').hidden=true;
 if(progress?.interval!=null)clearInterval(progress.interval);
 progress=null;
 $('syncDetails').innerHTML='';
 $('running').hidden=true;$('run').classList?.remove('waiting');
 $('resultTitle').textContent='审查结果';
 $('report').setAttribute?.('aria-busy','false');
 $('stageFour').textContent='文档修改';
}
function paintClock(){
 const p=progress;if(!p)return;
 const now=Date.now(),model=p.call;
 $('elapsed').textContent=clockText(now-p.start);
 if(model&&model.status==='sent'){
  const elapsed=now-model.start;
  $('modelDuration').textContent='请求已等待 '+clockText(elapsed);
  if($('callClock'))$('callClock').textContent=clockText(elapsed);
  if(elapsed>=120000)$('progressNote').textContent='仍在等待模型返回。模型单次等待上限为 3 分钟，无需重复提交。'
 }
}
function showStage(n,title,description){
 const p=progress;if(!p)return;
 p.step=n;
 $('stepLabel').textContent='第 '+n+' / 4 步';
 $('progressTitle').textContent=title;$('progressHint').textContent=description;
 $('modelSummary').textContent=n<4?'模型尚未调用':'GPT-6.3 Astra';
 $('modelDuration').textContent='';
 all('.rail div').forEach((el,i)=>el.className=i===n-1?'current':i<n-1?i===2&&!report?.code?.passed?'todo':'done':'');
 paintClock()
}
function beginProgress(source,started=Date.now()){
 clearProgress();progress={start:started,source};
 $('idle').hidden=true;$('report').hidden=true;$('report').innerHTML='';
 $('report').setAttribute?.('aria-busy','true');$('resultTitle').textContent='审查进度';
 $('running').hidden=false;$('running').className='progressBox';$('run').classList?.add('waiting');
 $('save').disabled=$('export').disabled=true;
 $('stageFour').textContent='模型审查';
 $('progressNote').textContent=estimate(source);
 if(source==='link')showStage(1,'正在读取飞书文档','等待正文加载，随后核对目录和文末。');
 else showStage(1,'正在解析文档','核对正文和引用章节。');
 progress.interval=setInterval(paintClock,1000);
}
function failProgress(message){
 if(!progress)return;
 const p=progress;paintClock();clearInterval(p.interval);p.interval=null;
 $('running').className='progressBox interrupted';
 $('resultTitle').textContent='审查未完成';$('progressTitle').textContent='本次未生成报告';
 $('progressHint').textContent=message;
 $('modelSummary').textContent=!p.call?'模型未调用':p.call.status==='invalid'?'回执不完整':'模型请求未完成';
 $('modelDuration').textContent=p.call?.end?'请求耗时 '+duration(p.call.end-p.call.start):'';
 $('progressNote').textContent='原稿仍在左侧，处理后可重新审查。';
 $('run').classList?.remove('waiting');$('report').setAttribute?.('aria-busy','false');
 $('report').hidden=true;$('report').innerHTML='';$('save').disabled=$('export').disabled=true;
 all('.rail div').forEach((el,i)=>{if(i===p.step-1)el.className='todo'})
}
function showReport(r){
 if(report!==r||r.aiBusy||r.aiError||r.code?.busy)return;
 clearProgress();$('idle').hidden=true;$('report').hidden=false;
 render()
}
function receiptStrip(r){
 const a=r.aiReceipt;
 if(!r.aiDone||!a)return '';
 return `<button type="button" class="receiptStrip" data-log="1"><span><b>GPT-6.3 Astra · 已收到回执</b><small>整轮 ${duration(r.elapsed)}　模型请求 ${duration(r.modelElapsed)}　·　${esc(a.paragraphs)} 段</small></span><span>调用记录 ↗</span></button>`
}
function initProgress(){
 $('modelLog').onclick=openCalls;$('runLog').onclick=openCalls;
 updateCallLabel();
 window.addEventListener?.('storage',e=>{if(e.key===callKey)updateCallLabel()});
 window.addEventListener?.('pagehide',()=>{const c=progress?.call;if(c?.status==='sent')storeCall({...c,status:'detached'})})
}

;
// A reference to a historical scan never confirms current release behavior.
function syncRows(r){
 const rows=r.code?.rows||[];
 return [...new Set([...(r.scope||[]),...rows.map(x=>x.label)])].map(label=>rows.find(b=>b.label===label)||{label,sync:'未取得该端核查记录'})
}
function syncText(b){
 const sync=b.sync||'未取得远端依据';
 const target=b.safe&&b.sha?('固定提交 '+b.sha.slice(0,10)):'未确认固定提交';
 return [b.label+(b.selected===false?'（对照）':''),sync,b.version,target,b.scanError].filter(Boolean).join(' · ')
}
function syncPanel(r,live=false){
 if(!server||demo||r.history)return '';
 const rows=syncRows(r),ready=rows.filter(b=>b.selected!==false&&b.safe&&b.remote&&b.tagMatched&&!b.scanError).length;
 const text=rows.map(b=>`<div><b>${esc(b.label)}${b.selected===false?'（对照）':''}</b><span>${esc(b.sync||'未取得远端依据')}<small>${esc([b.version,b.safe&&b.sha?b.sha:'未确认固定提交',b.when].filter(Boolean).join(' · '))}</small></span></div>`).join('');
 return `<details class="syncDetails" ${live?'open':''}><summary>代码同步核查 · ${ready}/${r.scope.length} 端核对到指定标签与提交</summary>${text}<p>仅比对远端引用和固定提交，未改动工作区。渠道上线与实际行为需另行核实。</p></details>`
}
function progressSync(r){
 if(report!==r||!r.aiBusy||!progress)return;
 $('syncDetails').innerHTML=syncPanel(r,true);
}
function signals(r){
 const rows=syncRows(r).filter(b=>b.selected!==false);
 // Only labels, reference status, and historical behavior summaries may go to the reviewer.
 const result=[];
 for(const b of rows){
  if(!b.safe||!b.sha||b.scanError)continue;
  for(const loc of (b.locations||[]).filter(z=>z.behavior).slice(0,5)){
   result.push({summary:b.label+' 历史对照，当前行为未核实。'+loc.behavior,
     local:b.label+' · '+(b.version||'历史提交')+' · '+b.sha.slice(0,10)+' · '+loc.path+':'+loc.lines})
  }
 }
 for(const note of (r.code?.risks||[]).slice(0,6)){
  if(!note||/待核实|未取得有效定位|缺本机仓库|未能复核|本机仓库或固定提交|未取得预审|未自动同步|已检索指定提交/.test(note))continue;
  result.push({summary:'历史风险，需核实适用范围。'+note,local:'历史对照，当前提交和入口仍需核实'})
 }
 return result
}
function promptSignals(r,clip){
 r.probeSources=signals(r);
 return [...r.probeSources.map((s,i)=>'线索 '+(i+1)+'　'+clip(s.summary)),
  ...syncRows(r).filter(b=>b.selected!==false).map(b=>b.label+' 本轮同步核查。'+(b.safe&&b.remote&&b.tagMatched?'指定标签与固定提交一致，实际发布仍待核。':'远端或发布映射未核齐。')+'禁止据此断言线上行为。')]
}
function questionsFor(r){
 const out=[],seen=new Set();
 const add=(x,n,quote,entry,technical=false)=>{
  const probe=x?.probe;
  if(!probe?.question||!probe.verify||!Number.isInteger(n)||!quote)return;
  const key=probe.question.replace(/[\s\p{P}]/gu,'');
  if(!key||seen.has(key))return;
  const evidence=probe.clue>0?r.probeSources?.[probe.clue-1]:null;
  if((technical||probe.clue>0)&&!evidence)return;
  seen.add(key);
  out.push({n,quote,title:entry,question:probe.question,verify:probe.verify,evidence,
    type:technical?'代码追问':evidence?'场景与代码追问':'场景追问'})
 };
 for(const item of r.edits||[]){
  if(['已选择','待选择'].includes(item.tag))continue;
  const check=item.tag==='模型建议'?r.suggestions?.find(v=>v.n===item.n&&v.title===item.title):
   r.reconciliation?.checks?.find(v=>v.status==='未覆盖'&&r.reconciliation.candidates[v.index-1]===item.title);
  if(check?.probe)add(check,check.n,check.quote,item.title);
  else if(!r.aiDone&&!r.aiBusy){
   const found=r.findings?.find(e=>e.title===item.title);
   if(found?.test){
    const q=item.title.replace(/[。？?]$/,'');
    add({probe:{question:q+'？',verify:found.test,clue:0}},item.n,item.quote.slice(0,90),item.title)
   }
  }
 }
 const extra=r.codeQuestions||[];
 for(const x of extra)add(x,x.n,x.quote,'实现核实',true);
 const main=out.filter(x=>x.type!=='代码追问'),tech=out.filter(x=>x.type==='代码追问');
 const prioritized=main.filter(x=>x.evidence).concat(main.filter(x=>!x.evidence));
 return [...prioritized.slice(0,tech.length?3:4),...tech.slice(0,Math.max(0,4-Math.min(main.length,3)))]
}
function probeLines(r){
 const rows=questionsFor(r);
 if(!rows.length)return '';
 return ['## 评审追问',...rows.map((q,i)=>[ (i+1)+'. '+q.type+' · 第 '+q.n+' 段「'+q.quote+'」',q.question,
  q.evidence?'依据　'+q.evidence.summary+'　'+q.evidence.local:'实现待核，未援引代码结论。','核实方法　'+q.verify].join('\n'))].join('\n\n')
}
function probePanel(r){
 const rows=questionsFor(r);
 if(!rows.length)return '';
 return `<section class="probePanel"><div class="row"><h3>评审追问 · ${rows.length}</h3><button class="ghost green" id="copyProbes">复制追问</button></div>
 ${rows.map(q=>`<article><div class="source">${q.type} · 第 ${q.n} 段「${esc(q.quote)}」</div><h4>${esc(q.question)}</h4>
 ${q.evidence?`<div class="clue"><b>代码线索</b> ${esc(q.evidence.summary)}<small>${esc(q.evidence.local)}</small></div>`:''}
 <p><b>${q.evidence?'验证方法':'实现待核'}</b>　${esc(q.verify)}</p></article>`).join('')}</section>`
}

;
// Compose only from this review's surviving paragraphs. Never execute document markup.
function revisionKey(e){return JSON.stringify([e.n,e.quote,e.title,e.op,e.tag,e.body])}
function revisionPlan(r){
 if(r.aiBusy||r.aiError||r.code?.busy||typeof r.originalText!=='string')return null;
 const lines=r.originalText.split(/\r?\n/),byNumber=[null],items=[],outside=[];
 const parts=lines.map(raw=>{
  const part={raw,entries:[]};
  if(raw.trim()){part.n=byNumber.length;byNumber.push(part)}
  return part
 });
 for(const [i,e] of r.edits.entries()){
  const p=byNumber[e.n],decision=r.revisions?.[revisionKey(e)]||{};
  const choice=e.tag==='待选择',answered=e.tag==='已选择';
  const model=e.tag==='模型建议'?r.suggestions?.find(x=>x.title===e.title&&x.n===e.n):null;
  const anchored=p&&p.raw.trim()===e.quote;
  // Only remove a resolved standalone question. Preserve any context in mixed paragraphs.
  const singleQuestion=answered&&/^(?:待决|待定|待确认)?[^。！？；，、,\n]{2,70}(?:[？?]|待定。?|待决。?|待确认。?)$/.test(e.quote)&&/是否|还是/.test(e.quote);
  const replace=singleQuestion||(!choice&&!answered&&e.op!=='补写');
  const quote=replace&&model?model.quote:e.quote;
  const start=anchored&&quote?p.raw.indexOf(quote):-1;
  const ambiguous=replace&&(start<0||p.raw.lastIndexOf(quote)!==start);
  const approved=answered||e.tag==='已有依据';
  const state=choice?'question':decision.state||(approved?'accept':'pending');
  const body=choice?e.title:decision.text||editCopy(e);
  const a={i,e,body,quote,choice,answered,state,replace,start,end:start+(quote||'').length,
    warning:!anchored?'原句位置已改变':ambiguous?'引文无法唯一定位':''};
  if(!a.warning&&replace&&state==='accept'&&p.entries.some(b=>b.replace&&b.state==='accept'&&!b.warning&&a.start<b.end&&b.start<a.end))a.warning='与已采纳的改写重叠';
  if(!anchored)outside.push(a);else p.entries.push(a);
  items.push(a)
 }
 for(const p of parts){
  let content=p.raw;
  const accepted=p.entries.filter(x=>x.state==='accept'&&!x.warning);
  for(const a of accepted.filter(x=>x.replace).sort((a,b)=>b.start-a.start)){
   content=content.slice(0,a.start)+a.body+content.slice(a.end)
  }
  p.content=content;p.extra=[];
  for(const x of p.entries){
   if(x.state==='skip')continue;
   if(x.warning)p.extra.push('【待核实 · '+x.warning+'】'+x.body);
   else if(x.choice)p.extra.push('【待确认】'+x.body);
   else if(x.state==='pending')p.extra.push('【建议'+(x.replace?'改写':'补充')+' · 待确认】'+x.body);
   else if(!x.replace&&!content.includes(x.body))p.extra.push(x.body)
  }
  p.updated=content!==p.raw;
 }
 const full=parts.map(p=>[p.content,...p.extra].join('\n')).join('\n');
 const applied=items.filter(x=>x.state==='accept'&&!x.warning).length,skipped=items.filter(x=>x.state==='skip').length;
 const pending=items.length-applied-skipped;
 const warning=[Object.values(r.revisions||{}).some(a=>a.state==='accept')?'合入后的正文尚未复审':'',r.aiDone?'已完成模型审查':'仅规则检查，未调用模型',r.code?.passed?'已核对预审回执':'代码证据待核实',
   r.originalOpen?'原文另有 '+r.originalOpen+' 段待确认':'',r.hasImages?'另有 '+r.hasImages+' 处图片或嵌入内容需对照原稿':'',
   outside.length?'有 '+outside.length+' 处无法定位，已保留在修改清单':''].filter(Boolean).join(' · ');
 const counts='已合入 '+applied+' 处　待确认 '+pending+' 处　未采纳 '+skipped+' 处';
 const header='# '+r.title+' · 完整修订稿\n\n> '+counts+'。'+warning+'。本稿仅供评审，未写回原文。';
 return {items,parts,counts,warning,full,markdown:header+'\n\n'+full}
}
function revisionPanel(r){
 const plan=revisionPlan(r);
 if(!plan)return '';
 const probes=questionsFor(r);
 function card(a){
  const {e,i}=a;
  const selected=a.state==='accept'&&!a.warning,skipped=a.state==='skip';
  const label=skipped?'未采纳':a.warning|| (selected?'已合入':a.choice?'待选择':'待确认');
  const q=probes.find(v=>v.title===e.title);
  const action=(v,s)=>`<button class="ghost green" data-revise="${v}" data-index="${i}">${s}</button>`;
  return `<div id="rev-${i}" class="revCard ${skipped?'muted':selected?'accepted':''}">
   <div class="revLine"><strong>${label} · 第 ${e.n} 段 · ${esc(e.title)}</strong>
   <div class="actions">${a.choice?'<button class="ghost green" data-tab="ask">去选择 →</button>':a.answered?'<button class="ghost green" data-tab="ask">已选决定</button>':
   (a.state==='pending'&&!a.warning?action('accept',a.replace?'采纳改写':'采纳')+action('edit','调整'):'')+
   (a.state!=='pending'?action('reset','撤销'):'')+(!skipped?action('skip','不采纳'):'')}</div></div>
   <details><summary>${a.replace?'对照原句':'修改依据'}${q?'与追问':''}</summary>
    <p>原文　${esc(a.quote)}</p>${!a.choice?'<p>拟写入　'+esc(a.body)+'</p>':''}
    <p>${esc(e.why)}　${esc(e.basis)}</p>${q?'<p>'+esc(q.question)+'</p><p>验证　'+esc(q.verify)+'</p>':''}
   </details></div>`
 }
 const body=plan.parts.map(p=>`<div class="revText${p.updated?' rewritten':''}">${esc(p.content)||'<br>'}</div>`+
   p.extra.map(s=>`<div class="revText ${s.startsWith('【')?'proposed':'rewritten'}">${esc(s)}</div>`).join('')+
   p.entries.map(card).join('')).join('');
 return `<section class="revision"><div class="editTools"><b>完整修订稿</b><div class="actions"><button id="copyRevision" class="ghost green">复制正文</button><button id="saveRevision" class="soft">导出修订稿</button></div></div>
  <p class="revCounts">${plan.counts}</p><p class="source">${esc(plan.warning)}。按已读文字排版，原文件不变。橙色建议保留待确认标记，采纳后合入正文。调整只在本机生效。</p>
  ${plan.items.length?'<div class="revJump">'+plan.items.map(x=>'<a href="#rev-'+x.i+'">第 '+x.e.n+' 段 · '+esc(x.e.title)+'</a>').join('')+'</div>':'<p class="notice">本轮没有可定位的改动，以下保留已读原文。</p>'}
  <article class="revPaper">${body}${plan.items.filter(a=>a.warning==='原句位置已改变').map(card).join('')}</article></section>`
}
function exportRevision(){
 if(!report||$('report').hidden||report.originalText!==text())return;
 const plan=revisionPlan(report);
 if(plan)download('完整修订稿-'+report.title.replace(/[\\/:*?"<>|\s]+/g,'-').slice(0,40)+'.md',plan.markdown)
}
function revisionButtons(r){
 if($('saveRevision'))$('saveRevision').onclick=exportRevision;
 if($('copyRevision'))$('copyRevision').onclick=()=>copy(revisionPlan(r).full);
 if($('downloadEdits'))$('downloadEdits').onclick=()=>download('文档修改清单.md',editsMarkdown(r));
 all('[data-revise]').forEach(btn=>btn.onclick=()=>{
  if(report!==r||$('report').hidden)return;
  const i=Number(btn.dataset.index),a=revisionPlan(r).items[i],k=revisionKey(a.e);
  const applyChange=(state,value)=>{
   if(report!==r||$('report').hidden)return;
   r.revisions??={};
   if(state==='reset')delete r.revisions[k];else r.revisions[k]={state,text:value};
   const top=$('rev-'+i).getBoundingClientRect().top;
   render();window.scrollBy(0,$('rev-'+i).getBoundingClientRect().top-top)
  };
  if(btn.dataset.revise!=='edit')return applyChange(btn.dataset.revise,a.body);
  modal('调整后采纳','<p>'+esc(a.replace?'仅替换下面的原句':'在下面这段之后补入')+'</p><blockquote>'+esc(a.quote)+'</blockquote><textarea id="revisionInput" aria-label="修订文字" maxlength="4000"></textarea><button class="soft" id="confirmRevision">确认并合入</button>');
  $('revisionInput').value=a.body;$('revisionInput').focus();
  $('confirmRevision').onclick=()=>{
   const value=$('revisionInput').value.trim();if(!value)return toast('请填写要合入的内容。');
   $('modal').close();applyChange('accept',value)
  }
 })
}

;
function editCopy(e){return e.body}
function kindLabel(e){return e.tag==='待选择'?'备选写法，待你选择':e.tag==='模型建议'?'模型建议，待确认':e.tag==='建议稿'?'建议稿，待确认':e.tag}
function quoteGap(e){
 const i=e.quote.length<=155?0:Math.max(0,e.quote.indexOf(e.focus||e.quote.slice(0,6))-20);
 return (i?'…':'')+e.quote.slice(i,i+155)+(i+155<e.quote.length?'…':'')
}
function editsMarkdown(r){
 const rows=r.edits||[];
 return ['# '+r.title+' · 文档修改清单',r.docSummary,r.aiInfo||'本机规则检查',probeLines(r),...(r.code?.rows||[]).map(syncText),auditExcerpt(r),r.source||'',r.status?'提需结论　'+r.status:'','依据为已读正文。建议稿和备选项需确认，未写回原文。'+(r.hasImages?' 图片或嵌入内容需另行核对。':''),
 ...rows.map((e,i)=>['## '+(i+1)+'. '+e.title+' · '+e.op+' · '+kindLabel(e),e.where+'　·　第 '+e.n+' 段','> '+quoteGap(e),'**修改原因**　'+e.why+(e.delta?'\n\n**与原文的差异**　'+e.delta:''),'**'+(e.op==='补写'?'建议补入':'建议替换')+'**　'+editCopy(e),'**依据**　'+e.basis].join('\n\n'))].filter(Boolean).join('\n\n')
}
function grade(e){return ['已选择','已有依据'].includes(e.tag)?'confirmed':e.tag==='待选择'?'decide':'recommend'}
function modelPayload(r){
 const clip=s=>String(s).replace(/https?:\/\/[^\s<>]+/gi,'[链接]').replace(/\b[a-f0-9]{40,64}\b/ig,'[提交]').replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/ig,'[邮箱]');
 return {正文:lineMap(text()).map(e=>clip(e.quote)),范围:[...r.scope],本次选择:r.selected.map(s=>s.map(clip)),匹配复盘:r.cases.slice(0,9).map(x=>clip(x.id+' '+x.check)),预审提示:promptSignals(r,clip),已有修改建议:r.edits.filter(e=>!['模型建议','已选择','待选择'].includes(e.tag)).map(e=>clip(e.title+' '+e.body))}
}
function editsPanel(r){
 const list=r.edits;
 const intro=probePanel(r)+`<details class="reviewProof"><summary>${esc(coverageLine(r))} · 查看核对记录</summary><div class="copytext">${esc(auditExcerpt(r))}</div></details><div class="editTools"><b>按原文修改</b>
 <div class="actions">${list.length?'<button class="ghost green" id="allEdits">复制修改清单</button><button class="ghost" id="downloadEdits">导出修改清单</button>':''}</div></div>
  ${r.hasImages?'<p class="picwarn">本次依据文字判断。请对照 '+r.hasImages+' 处图片或嵌入内容，避免重复补写。</p>':''}`;
 return intro+(list.length?list.map((e,i)=>`<article class="editItem ${grade(e)}">
 <div class="kicker"><span>${esc(e.op)} · ${esc(kindLabel(e))}</span><button class="ghost green" data-locate="${i}">定位第 ${e.n} 段 ↗</button></div>
 <h4>${i+1}. ${esc(e.title)}</h4><div class="source">${esc(e.where)}</div><blockquote>${esc(quoteGap(e))}</blockquote>
 <p>${esc(e.why)}</p>${e.delta?'<div class="source">与原文的差异　'+esc(e.delta)+'</div>':''}<section><b>${e.tag==='待选择'?'可选写法':e.op==='补写'?'建议在此补充':e.op==='改词'?'替换后的原句':'建议改成'}</b><p>${esc(editCopy(e))}</p></section>
 <div class="kicker"><span class="source">${esc(e.basis)}</span>${e.tag==='待选择'?'<button class="ghost green" data-tab="ask">去选择 →</button>':'<button class="ghost green" data-snippet="'+i+'">复制这段</button>'}</div>
 </article>`).join(''):'<div class="notice">本轮没有可定位的改动。发布和实测证据请单独查看「代码预审」。</div>')+
 `<div class="source">${esc(r.source)} ${r.url?'<a target="_blank" rel="noreferrer" href="'+esc(r.url)+'">打开飞书原文 ↗</a>':''}</div>`
}
function locateEdit(e){
 const draft=$('draft');mode('text');
 const list=[...draft.value.matchAll(/[^\r\n]+/g)].filter(m=>m[0].trim()),m=list[e.n-1];
 if(!m||m[0].trim()!==e.quote)return toast('原文已变化，请重新审查。');
 const a=m.index+m[0].indexOf(e.quote);
 draft.focus({preventScroll:true});
 const before=draft.value.slice(0,a),mirror=document.createElement('div'),style=getComputedStyle(draft);
 for(const k of ['font','lineHeight','padding','boxSizing','wordBreak','letterSpacing','overflowWrap','whiteSpace'])mirror.style[k]=style[k];
 Object.assign(mirror.style,{position:'absolute',visibility:'hidden',width:draft.clientWidth+'px',height:'auto'});
 mirror.textContent=before+'|';document.body.append(mirror);
 draft.setSelectionRange(a,a+e.quote.length);draft.scrollTop=Math.max(0,mirror.offsetHeight-72);mirror.remove();
 if(innerWidth<831)draft.scrollIntoView({block:'center'})
}
function setRunButton(){
 const busy=report?.aiBusy;
 const btn=$('run');btn.disabled=!!busy||loading;
 btn.querySelector('span').textContent=busy?(report.aiSending?'GPT-6.3 审查中…':'准备审查材料…'):!$('linkform').hidden?'读取并审查':report?'重新审查':'开始审查';
 $('save').disabled=$('export').disabled=!report||!!busy;
 for(const id of ['apply','retryCode','proof','fullEvidence','allEdits','refreshDoc'])if($(id))$(id).disabled=!!busy;
}
async function directReview(r,refresh){
 const current=()=>report===r;
 let call,requestTimer,invalid=false,timedOut=false;
 const started=progress.start;
 try{
  showStage(3,'正在核查代码同步','检查 '+r.scope.join(' / ')+' 的仓库状态、远端分支和发布标签。');
  await auto03(r,true);
  if(!current()||!r.aiBusy)return;
  if(r.code?.error&&!r.code.finished)throw Error('代码预审未完成。请检查工作台服务后重试。');
  progressSync(r);
  const payload=modelPayload(r);
  const requestBody=JSON.stringify({protocol:3,confirmed:'gpt-6.3-astra',payload});
  const controller=new AbortController();
  requestTimer=setTimeout(()=>{timedOut=true;controller.abort()},200000);
  r.aiSending=true;
  showStage(4,'正在等待 GPT-6.3 审查','已整理 '+payload.正文.length+' 段原文，核对引文后展示报告。');
  setRunButton();
  call=startCall(r,payload);paintClock();
  const res=await fetch('/astra',{method:'POST',headers:jsonHeaders,body:requestBody,signal:controller.signal});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'模型服务没有返回结果。');
  invalid=true;
  const receipt=data.receipt;
  if(!Array.isArray(data.edits)||receipt?.model!=='gpt-6.3-astra'||!receipt.request||!receipt.time||receipt.paragraphs!==payload.正文.length||receipt.candidates!==payload.已有修改建议.length||!Array.isArray(data.checks))throw Error('模型回执和本次原文不一致，请重新审查。');
  if(data.checks.length!==receipt.candidates||new Set(data.checks.map(x=>x.index)).size!==receipt.candidates||
     data.checks.some(x=>!Number.isInteger(x.index)||x.index<1||x.index>receipt.candidates||!Number.isInteger(x.n)||!x.quote||!payload.正文[x.n-1]?.includes(x.quote)))throw Error('部分候选没有完整的逐条复核记录，请重新审查。');
  const end=Date.now();
  if(!current()){recordEnd(call,'ok',{receipt:receipt.request,checked:data.checks.length});return}
  r.modelElapsed=end-call.start;
  r.aiReceipt=receipt;
  r.reconciliation={candidates:r.edits.filter(e=>!['模型建议','已选择','待选择'].includes(e.tag)).map(e=>e.title),checks:data.checks};
  r.codeQuestions=data.codeQuestions||[];r.suggestions=data.edits;docGaps(text(),r,answers,r.suggestions);
  if(r.edits.some(e=>!['已选择','待选择'].includes(e.tag))&&!questionsFor(r).length){
   throw Error('未收到可定位的场景追问，请重新审查。')
  }
  r.aiIncomplete=data.checks.length!==receipt.candidates||r.excluded.some(x=>x.why==='证据不足'||x.why.includes('缺少可定位'));
  if(r.aiIncomplete)r.notes.unshift(['缺证据','模型复核','部分候选没有可定位的复核证据，未计入修改建议。请查看核对记录。']);
  const n=r.edits.filter(x=>x.tag==='模型建议').length;
  r.aiDone=true;
  const omitted=r.excluded.filter(x=>!x.model).length+(data.skipped||0)+Math.max(0,data.edits.length-n);
  r.aiInfo='GPT-6.3 Astra 已审阅 '+receipt.paragraphs+' 段文字。'+(n?'新增 '+n+' 条模型建议。':'未新增可定位的模型建议。')+(omitted?'有 '+omitted+' 条候选未列入修改稿。':'')+(r.aiIncomplete?'部分依据待核。':'')+' 代码和实测结果单独核实。';
  if((r.edits.length||r.aiIncomplete||r.originalOpen||questionsFor(r).length)&&r.status==='可提需'){r.status='待核实';trail.push(r.status);r.summary='模型建议需与当前稿核对。'}
  r.elapsed=Date.now()-started;
  recordEnd(call,'ok',{receipt:receipt.request,checked:data.checks.length,total:r.elapsed});
 }catch(err){
  const timeout=timedOut||/超时|等待超过/.test(err.message);
  const reason=timeout?'等待超时':invalid?'复核信息不完整':/登录/.test(err.message)?'请检查登录':/额度|请求过快/.test(err.message)?'额度或频率受限':/正在运行/.test(err.message)?'本机服务忙':'未取得有效回复';
  recordEnd(call,timeout?'timeout':invalid?'invalid':'error',{reason});
  if(!current())return;
  r.aiError=true;r.aiDone=false;
  r.aiInfo=timedOut?'等待工作台返回超时。请稍后重试。':err.message==='Failed to fetch'?'未收到工作台回复，请检查本机服务。':String(err.message).replace(/[，。]?(?:已保留本地结果|仍可使用本地审查|本轮不生成报告)。/g,'。');
  if(r.status==='可提需'){r.status='待核实';trail.push(r.status)}
 }finally{
  clearTimeout(requestTimer);
  if(current()){
   r.aiBusy=false;r.aiSending=false;
   if(r.aiError){setRunButton();failProgress(r.aiInfo)}
   else if(r.aiDone)showReport(r)
  }
 }
}
function editButtons(r){
 setRunButton();
 if($('copyProbes'))$('copyProbes').onclick=()=>copy(probeLines(r));
 if($('allEdits'))$('allEdits').onclick=()=>copy(editsMarkdown(r));
 all('[data-snippet]').forEach(b=>b.onclick=()=>copy(editCopy(r.edits[Number(b.dataset.snippet)])));
 all('[data-locate]').forEach(b=>b.onclick=()=>locateEdit(r.edits[Number(b.dataset.locate)]));
}


;
function stageLabel(){
 if(report?.aiBusy||$('report').hidden)return;
 const p=report?.code;
 const el=$('codeState');if(!el||!p)return;
 el.className='codeState '+(p.busy?'progressing':p.passed?'ok':'');
 el.textContent=report?.history||demo?'查看样例说明':p.busy?'代码预审中…':p.passed?'代码记录已核验':p.error?'代码预审受限 · 查看原因':'代码待核实 · 查看逐端依据';
 const summary=$('current03');
 if(summary){
  const rows=p.rows||[];
  summary.textContent=p.busy?(rows.length?'已对照发布记录，正在检索固定提交…':'正在核对本机预审配置…'):p.error||p.passed?'':rows.length?rows.map(b=>b.label+(b.selected===false?'（对照）':'')+' '+(b.safe?b.version:'未核实')).join('　')+'　· 当前线上待核':p.note||'';
  summary.hidden=!summary.textContent;
 }
 const bar=document.querySelectorAll('.rail div')[2];
 if(bar)bar.className=p.passed?'done':'todo'
}



;

const jsonHeaders={'Content-Type':'application/json','X-Desk-Review':'1'};
const demos=samples.map(([name,label,text],i)=>({key:['inspire','search','signup','settings'][i],color:['mint','orange','blue','purple'][i],icon:['file','scan','list','check'][i],name,label,text,scope:['iOS','Android']}));
function apply01(raw,r,answers={}){
 const skip=new Set();
 const decided=id=>answers[id]||r.questions.some(q=>q.id===id);
 if(decided('save')){skip.add('设置范围');skip.add('生效时点')}
 if(decided('send'))skip.add('输入行为');
 if(decided('failure')){skip.add('异常与恢复');skip.add('失败恢复')}
 r.findings=inspect(raw,r.scope).filter(x=>!skip.has(x.rule));
 r.cases=r.findings.map(e=>({id:e.rule,check:e.title,why:e.why,test:e.test,no:e.no}));
 r.tests.push(...r.findings.map(e=>[e.rule+' · 第 '+e.no+' 段',e.test,'对照确认后的条款。当前建议为「'+e.body+'」']));
 if(r.questions.length)r.status='需补决策';
 return r
}
function retroView(r){
 return '<div class="notice">按当前原稿匹配通用场景。以下是需要对照的风险，写法可在「文档修改」查看。</div>'+
 (r.cases.map(c=>`<div class="item"><div class="label">${esc(c.id)}　·　第 ${c.no} 段</div><h4>${esc(c.check)}</h4><p>${esc(c.why)}</p><div class="source">验收　${esc(c.test)}</div></div>`).join('')||'<p class="source">没有命中专门场景。仍需核对当前原文、待决项和证据。</p>')
}
function codeView(r){
 const c=r.code||{};
 return `<div class="notice">${esc(c.busy?'正在核对本机资料…':c.error||c.note||'等待核对本机资料。')}</div>`+
 (c.rows||[]).map(b=>`<div class="item"><div class="label">${esc(b.label)}　·　${esc(b.version||'线上未确认')}</div><h4>${esc(b.note)}</h4>
 ${b.sha?'<div class="source">'+esc(b.sha)+'</div>':''}
 ${(b.locations||[]).map(l=>'<div class="source">'+esc(l.file+' · 第 '+l.line+' 行')+'</div>').join('')}
 <p>分别核对入口、触发条件、状态变化、返回与异常。单凭文字命中无法证明已实现或漏做。</p></div>`).join('')+
 (server?'<button class="ghost green" id="retryCode">重新预审</button>':'<button class="ghost green" id="setupCode">如何启动本机完整版 →</button>')
}
function codeExport(r){
 const c=r.code||{};
 return ['## 代码预审',c.error||c.note||'待核实',...(c.rows||[]).map(b=>[b.label,b.version||'线上未确认',b.sha||'',b.note,...(b.locations||[]).map(l=>l.file+'#'+l.line)].join('　'))].join('\n\n')
}
async function auto03(r,refresh=false){
 const local=server&&!demo;
 const c=r.code={rows:[],risks:[],busy:!!local,passed:false};
 const reason=demo?'试跑样例不读取仓库。':!server?'浏览器版未连接本机仓库。进入本机完整版后，在自己的设备上核对代码。':'';
 c.note=reason;
 if(!local)c.rows=r.scope.map(label=>({label,note:'缺少已核实的发布记录和本次提交证据'}));
 else try{
  stageLabel();
  const terms=[...new Set(text().match(/收藏|搜索|报名|提醒|登录|上传|提交|设置|保存|删除|重试|取消|返回|超时|授权|预填|回填|发送|加载|下载|导入|导出|分享|开关|升级|同步|编辑|刷新|[a-zA-Z][a-zA-Z0-9_]{3,40}/g)||[])].slice(0,10);
  const res=await fetch('/preflight',{method:'POST',headers:jsonHeaders,body:JSON.stringify({scope:r.scope,terms})});
  const body=await res.json();
  if(!res.ok||!Array.isArray(body.rows))throw Error(body.error||'未取得预审证据');
  c.rows=body.rows;c.note=body.note;c.risks=body.rows.map(b=>b.label+' · '+b.note.split(' 本机分支')[0]);
 }catch(e){c.error='预审待核实。'+e.message}
 c.busy=false;c.finished=!c.error;
 if(report===r){if(tab==='code')render();else stageLabel()}
}
function setup(){
 modal('在自己的电脑上使用完整版',`<p>本机完整版在浏览器里打开，可读取飞书原文并调用本人已登录的 Codex。个人账号、浏览器登录和代码库彼此独立。</p>
 <p><b>已经启动过</b><br>确认本机服务仍在运行，直接<a href="http://127.0.0.1:18762/" target="_blank" rel="noopener noreferrer"> 打开本机完整版 ↗</a>。有未保存的正文时，可在新页面粘贴。</p>
 <p><b>第一次使用 Mac</b><br><a href="https://github.com/z1425114591-create/prd-review-desk/archive/refs/heads/main.zip" rel="noreferrer">下载工作台源码与启动器 ↓</a><br>解压后按 README 配置 Python 3、Swift 与 Codex，检查源码后运行 start.command。使用飞书时在阅读器中完成登录。</p>
 <p>没有本机服务时，仍可直接粘贴正文或上传文件进行浏览器规则检查。网页版不保存账号，也不会代你调用别人的模型或仓库。</p>`)
}


;
'use strict';
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const svgPaths={log:'M3 10a9 9 0 1 1 1.6 7.1 M3 4v6h6 M12 7v5l3 2',lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',shield:'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6z M8 12l3 3 5-6',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17v.1',file:'M5 2h9l5 5v15H5z M14 2v6h5 M9 12h6m-6 4h4',undo:'M3 10a9 9 0 1 1 2 8 M3 4v6h6',upload:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',paste:'M8 5H5v16h14V5h-3M8 3h8v4H8z M9 11h6m-6 5h5',link:'M9 15l6-6m-4-2 3-3a5 5 0 0 1 7 7l-3 3m-5 3-3 3a5 5 0 0 1-7-7l3-3',scan:'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M3 12h18',arrow:'M3 12h17m-7-7 7 7-7 7',list:'M9 5h12M9 12h12M9 19h12 M2 4l2 2 3-4M2 11l2 2 3-4M2 18l2 2 3-4',save:'M4 3h13l4 4v14H4zM8 3v6h8V3M8 21v-7h9v7',spark:'M10 4l2.2 6.8L19 13l-6.8 2.2L10 22l-2.2-6.8L1 13l6.8-2.2zM19 1v7m-3.5-3.5h7',check:'m4 12 5 5L20 6',bulb:'M8 17c0-3-4-4-4-8a8 8 0 0 1 16 0c0 4-4 5-4 8ZM9 21h6M12 17v-6l3-3m-3 3L9 8',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 3',arrowup:'M4 20h16M12 16V3M6 9l6-6 6 6',book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',right:'m9 5 7 7-7 7',x:'M5 5l14 14M5 19 19 5'};
const icon=k=>`<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${svgPaths[k]}"/></svg>`;
all('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i));
const order=['iOS','Android','PC'], key='prd-review-desk-v2', server=location.origin==='http://127.0.0.1:18762';
let scope=order.slice(0,2),name='',demo=null,report=null,answers={},pending={},round=0,tab='ask',trail=[],version=0,timer,loading=false;
const text=()=>$('draft').value.trim();
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3000)}
function modal(title,html){$('modalTitle').textContent=title;$('info').innerHTML=html;if(!$('modal').open)$('modal').showModal()}
initProgress();
$('close').onclick=()=>$('modal').close();
function navigate(k){for(let n of ['work','rules','history'])$(n).hidden=n!==k;all('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===k));if(k==='history')records();window.scrollTo(0,0)}
function mode(k){all('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===k);b.setAttribute('aria-pressed',b.dataset.mode===k)});$('drop').hidden=k!=='file';$('editor').hidden=k!=='text';$('linkform').hidden=k!=='link';$('run').querySelector('span').textContent=k==='link'?'读取并审查':report?'重新审查':'开始审查';if(k==='link'){$('url').focus({preventScroll:true});setReadState('支持 Doc、Docx 和知识库文档页')}if(k==='text')$('draft').focus({preventScroll:true});if(report?.aiBusy)setRunButton()}
function platforms(){all('[data-p]').forEach(b=>{let on=scope.includes(b.dataset.p);b.setAttribute('aria-pressed',on);b.classList.toggle('on',on);b.innerHTML=(on?icon('check'):'')+b.dataset.p})}
function meta(){$('length').textContent=text().length+' 字';$('name').textContent=name||'需求正文';platforms()}
function invalidate(reset=true){
 clearProgress();
 stopReading();fromFeishu=null;$('refreshDoc').hidden=true;
 version++;loading=false;$('run').disabled=false;report=null;pending={};if(reset){demo=null;answers={};round=0;trail=[]}
 $('idle').hidden=false;$('report').hidden=true;$('report').innerHTML='';$('save').disabled=$('export').disabled=true;all('.rail div').forEach(b=>b.className='');document.querySelector('.workspace').classList.remove('reviewing');
 $('hint').textContent='';setRunButton();meta()
}
function insert(content,filename='',ex=null){invalidate();$('draft').value=content;name=filename;demo=ex;
 if(ex)scope=ex.scope.slice();else{scope=order.slice(0,2);detect()}
 meta();mode('text');$('draft').scrollTop=0}
function detect(){let t=text(),p=[];if(/iOS|iPhone|苹果端|移动端|手机端/i.test(t))p.push('iOS');if(/Android|安卓|移动端|手机端/i.test(t))p.push('Android');if(/PC端|\bPC\b|桌面端|电脑端|PC侧|PC版/i.test(t)&&!/暂不涉及\s*PC|不涉及\s*PC|不含\s*PC|排除\s*PC/i.test(t))p.push('PC');if(p.length)scope=p}
function protect(action){if(!text()&&!$('url').value){action();return}
 modal('替换当前文档？','<p>未保存的正文和审查结果会被替换。已经保存的记录不受影响。</p><div class="actions"><button id="replace" class="soft">继续替换</button><button id="cancel" class="ghost">保留当前文档</button></div>');
 $('replace').onclick=()=>{$('modal').close();action()};$('cancel').onclick=()=>$('modal').close()}
$('reset').onclick=()=>protect(()=>{$('draft').value=$('url').value=name='';scope=order.slice(0,2);scopeChosen=false;invalidate();mode('link')});
$('draft').oninput=ev=>{let had=!!report,wasExample=demo;if(wasExample)name='样例改稿 · 重新初审';invalidate();if(ev.inputType==='insertFromPaste'){detect();meta()}if(had)$('hint').textContent='正文已改变，旧结论与选项已失效。请重新审查。'};
$('url').oninput=()=>{if(report||progress)invalidate();$('hint').textContent='';setReadState('支持 Doc、Docx 和知识库文档页')};
function feishu(s){return linkOnly(s)}
function getLink(){const u=feishu($('url').value);if(!u)$('hint').textContent='请粘贴一条有效的飞书 docx、doc 或 wiki 文档链接。';return u}
$('drop').onclick=()=>$('file').click();
$('file').onchange=()=>{let list=Array.from($('file').files);$('file').value='';if(list.length)accept(list)};
document.ondragover=e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();document.body.classList.add('drag')};
document.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drag')};
document.ondrop=e=>{document.body.classList.remove('drag');if(!e.dataTransfer.files.length)return;e.preventDefault();if(!loading&&!$('work').hidden&&!$('modal').open)accept([...e.dataTransfer.files])};
const maxChars=160000;
function validText(s){return s.length>=2&&!s.includes('\u0000')&&/[\p{L}\p{N}]/u.test(s)}
function accept(files){
 if(files.length!==1)return toast('请一次审一份文档。');
 const f=files[0];if(!/\.(pdf|docx|md|markdown|txt)$/i.test(f.name))return toast('支持 DOCX、文字 PDF、MD 和 TXT。请将其他格式转为正文。');
 if(f.size>15728640||!f.size)return toast('请使用不超过 15 MB 的非空文件。');
 protect(async()=>{
  const v=++version;loading=true;$('run').disabled=true;$('hint').textContent='正在本机提取文字…';
  try{
   const result=await getContent(f);if(v!==version)return;
   if(!validText(result.body.trim()))throw Error('没有读到可审查的正文。图片或扫描件请先转成文字。');
   if(result.body.length>maxChars)throw Error('正文超过 16 万字，请按章节拆分后再审。');
   $('url').value='';insert(result.body,f.name);$('hint').textContent=result.warn||'';
  }catch(e){if(v===version)$('hint').textContent=e.message.slice(0,160)||'读取失败，请改用粘贴正文。'}
  finally{if(v===version){loading=false;$('run').disabled=false}}
 });
}
let formatReady;
async function getContent(f){
 if(!formatReady)formatReady=new Promise((ok,fail)=>{
  const s=document.createElement('script');s.src='reader.js';
  s.onload=ok;s.onerror=()=>{formatReady=null;fail(Error('解析器加载失败，请刷新页面重试。'))};document.head.append(s);
 });
 await formatReady;return window.parse(f)
}
$('run').onclick=()=>{
 if(loading||report?.aiBusy)return;
 if(!$('linkform').hidden)return startRead();
 
 if(!text()){mode('text');$('hint').textContent='请粘贴需求，或切换到上传文档。';return}
 if(/^https?:\/\/\S+$/i.test(text())){let url=feishu(text());if(url){$('url').value=url;$('draft').value='';name='';invalidate();mode('link');startRead()}else $('hint').textContent='链接本身无法用于审查，请粘贴正文。';return}
 if(text().length>maxChars||!validText(text()))return toast('请输入 2 至 16 万字的有效需求正文。');
 if(report&&Object.values(pending).some(Boolean))return apply();
 review(false,true)
};
function review(refresh=false,invoke=false,started=Date.now(),source='text'){
 if(report?.aiBusy)return;
 const refs=missingReferences(text());
 if(!demo&&refs.length){
  const oldLink=$('url').value;
  invalidate();$('url').value=oldLink;
  if(feishu(oldLink))$('refreshDoc').hidden=false;
  $('hint').textContent='正文引用了未找到的章节 '+refs.join('、')+'。请补齐这些章节或标明外部引用。本次未调用模型，未生成修改稿。';
  return false
 }
 if(invoke&&server){beginProgress(source,started);showStage(2,'正在核对复盘规则','比对当前原文、适用场景和已列待确认项。')}
 const retained=report?.originalText===text()&&round>1?report.revisions:null;
 version++;round=round||1;report=evaluateDraft(text(),scope,answers,demo);pending={};
 report.originalText=text();report.revisions=retained||{};
 if($('url').value&&feishu($('url').value))report.url=feishu($('url').value);
 apply01(text(),report,answers,report.url||"");addDocSource(report);
 report.paragraphs=lineMap(text()).length;
 report.coverage=fromFeishu?.coverageInfo;
 report.pendingSource=outstandingRows(text());
 report.originalOpen=report.pendingSource.length;
 if(report.originalOpen)report.notes.unshift(...report.pendingSource.map(x=>['原稿待确认','第 '+x.n+' 段',x.quote]));
 report.hasImages=fromFeishu?.pictures||0;docGaps(text(),report,answers);tab='patch';
 if(!trail.length||trail.at(-1)!==report.status)trail.push(report.status);
 $('idle').hidden=true;$('report').hidden=true;$('report').innerHTML='';$('save').disabled=$('export').disabled=true;document.querySelector('.workspace').classList.add('reviewing');
 const current=report;
 current.aiBusy=!!(invoke&&server);
 setRunButton();focusReport();
 if(current.aiBusy)return directReview(current,refresh);
 const task=auto03(current,refresh);
 if(current.code?.busy)return task.then(()=>showReport(current));
 showReport(current);return task
}
function focusReport(){const b=document.querySelector('.output');if(innerWidth<831||b.getBoundingClientRect().top<0)b.scrollIntoView({block:'start',behavior:'smooth'})}
function apply(){
 if(report?.aiBusy)return;
 if(round>=3)return toast('已到第 3 轮。请人工确认并修改正文，保留未决项。');
 let n=0;for(const q of report.questions)if(pending[q.id]?.trim()){answers[q.id]=pending[q.id].trim();n++}
 if(!n)return toast('请选择一个结果或填写自己的决定。');round++;review(false,!demo);toast('已记录 '+n+' 项选择，正在复审')
}
function render(){
 if(!report||report.aiBusy||report.aiError||report.code?.busy||$('report').hidden)return;
 const r=report, q=r.questions, p=r.patch, n=r.notes, t=r.tests;
 all('.rail div').forEach((el,i)=>el.className=i===2&&!r.code?.passed?'todo':'done');
 let tabs=[['patch','文档修改',r.edits.length],['revision','完整修订稿',''],['ask','待决',q.length],['notes','核实项',n.filter(x=>!['已决','技术选择','历史对照','产品未决定'].includes(x[0])&&!(x[0]==='代码预审'&&x[1]==='复核')).length],['retro','复盘',r.cases.length],['code','代码预审',''],['tests','验收',t.length]];
 const extra=(r.extraAsk||[]).filter(s=>!q.some(x=>x.q===s));const numQ=q.length+extra.length;tabs[2][2]=numQ;const previous=r.aiDone?'GPT-6.3 Astra':r.aiBusy?'GPT-6.3 处理中':r.aiError?'仅本机结果':r.checked?'复核回执':r.history?'样例回放':demo?'练习草稿':'本地规则初审';
 let head=`<div class="banner ${numQ?'alert':r.status==='可提需'?'pass':''}"><div class="row"><h3>修改建议 · ${r.edits.length} 条</h3><span class="tiny">${previous}　·　第 ${round} 轮</span></div><p>${esc(r.docSummary)}</p><span class="tiny">提需结论　${esc(r.status)}　·　${esc(scope.join(' / '))}　·　${numQ} 项新增待决${r.originalOpen?` · 原稿待确认 ${r.originalOpen} 段`:''}　·　${t.length} 项待验收</span></div>
 ${r.aiInfo?'<div role="status" class="notice modelState '+(r.aiError?'failed':r.aiBusy?'busy':'complete')+'">'+esc(r.aiInfo)+'</div>':''}<div class="statusRow"><button id="matched" data-tab="retro">相关复盘 · ${r.cases.length} 项</button><button data-tab="code" class="codeState" id="codeState">正在预审代码…</button></div><div class="source" role="status" hidden id="current03"></div><div class="tabs">${tabs.map(([k,label,num])=>`<button data-tab="${k}" class="${k===tab?'active':''}">${label} ${num}</button>`).join('')}</div>`;
 let body='';
 if(tab==='ask'){
   if(r.originalOpen)body+='<div class="notice">原稿已列出 '+r.originalOpen+' 段待确认内容，详见「核实项」。这些内容不会重复计入新增问题。</div>';
   if(extra.length)body+=extra.map(s=>'<div class="item"><div class="label">深审待决 · 请修改原文后再审</div>'+esc(s)+'</div>').join('');if(!numQ&&!r.originalOpen)body='<div class="notice">规则未新增产品选择。仍需检查原稿待确认内容及核实项。</div>';
   else if(round>=3)body='<div class="notice">已到第 3 轮，未决问题转人工确认，不自动选定。请将决定补进原文后重新审查。</div>';
   body+=q.map((item,i)=>`<div class="item"><div class="label">${item.rule}　产品未决定</div><h4>${i+1}. ${esc(item.q)}</h4><p>${esc(item.why)}</p><div class="source">${esc(item.source)}</div>
    ${item.opts.map(([title,s],j)=>`<label class="opt"><input type="radio" name="${item.id}" data-opt="${j}" ${round>=3?'disabled':''} ${pending[item.id]===s?'checked':''}><span>${esc(title)}<small>${esc(s)}</small></span></label>`).join('')}
    ${round<3?`<input class="custom" data-custom="${item.id}" maxlength="600" placeholder="或填写自己的明确决定" value="${esc(item.opts.some(o=>o[1]===pending[item.id])?'':pending[item.id]||'')}">`:''}</div>`).join('');
   if(q.length&&round<3)body+='<button class="primary next" id="apply">确认已选项并复审 '+icon('arrow')+'</button>';
   body+=r.selected.map(([question,a])=>`<div class="item"><div class="label">本次已选</div><b>${esc(question)}</b><p>${esc(a)}</p></div>`).join('');
 }else if(tab==='patch'){
   body=editsPanel(r)
 }else if(tab==='revision'){body=revisionPanel(r)
 }else if(tab==='retro'){body=retroView(r)
 }else if(tab==='code'){body=codeView(r)
 }else if(tab==='notes'){
  body=n.map(([type,code,s,source])=>`<div class="item"><div class="label">${esc(code)}　${esc(type)}</div><div>${esc(s)}</div>${source?`<div class="source">${esc(source)}</div>`:''}</div>`).join('');
  body+='<div class="source">仅按现有资料判断。缺本人原话时不代他人表态，技术选择不单独阻断提需。</div>';
 }else{
  body='<div class="notice">以下均为待执行用例。各端分别记录构建、实际结果和截图，未实测不标通过。</div>'+t.map(([e,a,b],i)=>`<div class="item"><div class="label">${('0'+(i+1)).slice(-2)}　${esc(e)}</div><div>${esc(a)}</div><p>${esc(b)}</p></div>`).join('');
 }
 $('report').innerHTML=receiptStrip(r)+syncPanel(r)+head+body+`<div id="bottom"><button class="ghost green" id="nextTab">${tab==='tests'?'复制验收清单':'查看'+(tab==='ask'?'文档修改':tab==='patch'?'完整修订稿':tab==='revision'?(numQ?'待决问题':'核实项'):'验收清单')} ${icon(tab==='tests'?'paste':'arrow')}</button><button class="ghost" id="fullEvidence">导出完整依据</button><button class="ghost" id="proof">${icon('shield')}补充预审证据</button></div>`;
 if($('fullEvidence'))$('fullEvidence').onclick=()=>download('需求审查依据.md',markdown()+'\n\n---\n\n'+revisionPlan(r).markdown);
 if($('apply'))$('apply').onclick=apply;
 editButtons(r);revisionButtons(r);
 $('nextTab').onclick=()=>{if(tab==='tests')copy(testText());else{tab=tab==='ask'?'patch':tab==='patch'?'revision':tab==='revision'?(numQ?'ask':'notes'):'tests';render();focusReport()}};
 $('proof').onclick=evidenceDialog;stageLabel();if($('retryCode'))$('retryCode').onclick=()=>{if(Object.values(pending).some(Boolean))return toast('先确认本轮选择，再重新预审。');const current=report;tab='code';$('report').hidden=true;$('report').innerHTML='';$('save').disabled=$('export').disabled=true;
 $('resultTitle').textContent='正在重新预审代码…';$('run').disabled=true;
 auto03(current,true).then(()=>showReport(current))};
 all('[data-opt]').forEach(b=>b.onchange=()=>{pending[b.name]=q.find(x=>x.id===b.name).opts[+b.dataset.opt][1];document.querySelector('[data-custom="'+b.name+'"]').value=''});
 all('[data-custom]').forEach(b=>b.oninput=()=>{pending[b.dataset.custom]=b.value;all('[name="'+b.dataset.custom+'"]').forEach(x=>x.checked=false)})
}
function testText(r=report){return r.tests.map(([e,a,b],i)=>`- [ ] ${i+1}. **${e}**　${a} ${b}`).join('\n')}
function markdown(){return formatReport(report,round,trail)}
function formatReport(r,round,trail){
 const scope=r.scope;
 if(!r.edits)docGaps(text()||r.title,r);
 return [`# ${r.title} · ${r.status}`,'审查范围　'+scope.join(' / ')+'　·　第 '+round+' 轮　·　'+(r.aiDone?'GPT-6.3 Astra':r.history?'样例回放':r.checked?'本机预审回执':'本地规则初审'),'结论变化　'+trail.join(' → '),r.summary,'依据　'+r.source+(r.url?' '+r.url:''),
 editsMarkdown(r),
 '## 产品选择',r.questions.map(q=>'- '+q.q+' '+q.why+'\n  '+q.opts.map(o=>'  - '+o[1]).join('\n')+'\n  '+q.source).join('\n')||(r.extraAsk||[]).join('\n')||'本轮未识别新增选择。',r.selected.map(o=>'- 已选　'+o.join('　')).join('\n'),
 '## 核实项和依据',r.notes.map(([k,c,s,l])=>'- '+[c,k,s,l].filter(Boolean).join('　')).join('\n'),
 '## 逐入口验收 · 待执行',testText(r),codeExport(r),'本报告仅用于提需评审，不代表已上线、实测通过或已获得外部操作授权。'].filter(Boolean).join('\n\n')
}
async function copy(s){
 try{await navigator.clipboard.writeText(s);if($('modal').open)$('modal').close();toast('已复制到剪贴板')}
 catch{modal('请手动复制','<textarea id="manual" readonly></textarea>');$('manual').value=s;$('manual').select()}
}
function download(name,s){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type:'text/markdown;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
$('export').onclick=exportRevision;
function data(){return {t:text(),scope,answers}}
async function fingerprint(){let bytes=new TextEncoder().encode(JSON.stringify(data()));return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('')}
function evidenceDialog(){
 if(report?.code?.busy)return toast('正在自动运行代码预审，请稍候。');
 if(!server)return setup();
 if(Object.values(pending).some(Boolean))return toast('先确认已选项，确保读取同一份决定。');
 if(report.history||demo)return modal('样例不可放行','<p>这是练习或历史材料。导入本次需求后，再核对原文及当前发布证据。</p>');
 readReview(null);
}
function manualImport(reason){
 modal('核验代码证据','<p>本次文档审查已完成。代码证据只影响最终放行，不影响查看补充稿与验收步骤。</p><p>当前核验说明　'+esc(reason)+'。若已有同批证据，可选择 review.json 和同批 inspect、sync、releases、evidence 四份 JSON 文件。</p><button id="echoose" class="soft">手动选择证据</button>');
 $('echoose').onclick=()=>$('evidence').click()
}
$('evidence').onchange=async()=>{
 const files=[...$('evidence').files];$('evidence').value='';if(files.length)await readReview(files)
};
async function readReview(files){
 if(!server)return setup();
 const id=version;
 try{
   if(files&&(files.length>5||files.reduce((s,f)=>s+f.size,0)>12000000))throw Error('请仅选回执和四份同批 JSON，总计不超过 12 MB。');
   let pack={};for(let f of files||[]){if(!/^(review|evidence|inspect|releases|sync)\.json$/.test(f.name)||pack[f.name])throw Error('文件名重复或不在核验范围。');pack[f.name]=await f.text()}
   const response=await fetch(files?'/check':'/receipt',{method:'POST',headers:{'Content-Type':'application/json','X-Desk-Review':'1'},body:JSON.stringify({pack,scope,hash:await fingerprint()})});
   const result=await response.json();if(id!==version)return;
   if(!response.ok)throw Error(result.error||'证据不可用');
   const r=report;const left=mergeReceipt(result,r);
   tab='patch';$('modal').close();render();focusReport()
 }catch(e){if(id===version)manualImport(e.message==='Failed to fetch'?'本机服务未运行，请双击start.command。':e.message)}
};
function mergeReceipt(result,r){
   const record=result.record;
   const local=r.questions.map(q=>q.q);
   const left=[...new Set([...(record['产品阻断']||[]),...local])];
   r.extraAsk=record['产品阻断'];r.checked=true;
   r.status=left.length?'需补决策':result.status;
   if(r.status==='可提需'&&(r.originalOpen||r.aiError||r.aiIncomplete||!r.aiDone||r.edits.length>0)){r.status='待核实';result.notes.push('原稿仍有待确认内容、未处理的建议，或本次模型复核未完成。')}
   if(r.status==='可提需'&&(r.code?.busy&&!r.code.finished||!r.code?.rows?.length||r.code?.error||r.code.rows.some(b=>b.selected!==false&&(!b.remote||!b.tagMatched||!b.safe||b.scanError)))){
    r.status='待核实';result.notes.push('本轮仓库来源或远端引用未完成核对，不能只凭历史回执放行。')
   }
   if(r.code)r.code.passed=r.status==='可提需';
   r.summary=r.status==='可提需'?'同批证据和逐入口记录通过结构核验，适用范围以审查回执为准。':left.length?'仍有未决问题，请补充明确决定后复审。':'回执仍缺必要证据，请查看核实项。';
   r.source=(fromFeishu?r.source+'　':'')+'本机复核回执 · '+record['审查依据'];
   if(record['补充稿']?.length){r.notes.push(...record['补充稿'].map(s=>['回执原建议','原文待比对',s]))}
   if(record['验收步骤']?.length)r.tests=record['验收步骤'];
   r.notes=[...r.notes.filter(n=>n[1]!=='复核'&&n[1]!=='R09'),...left.map(s=>['产品未决定','复核',s]),...result.notes.map(s=>['待核实','复核',s]),...record['已决'].map(s=>['已决','复核',s]),['代码预审','复核',r.summary]];
   docGaps(text(),r,answers,r.suggestions||[]);
   if(trail.at(-1)!==r.status)trail.push(r.status);return left;
}
function saved(){try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}}
function persist(list){try{localStorage.setItem(key,JSON.stringify(list));return true}catch{toast('浏览器存储不可用或已满，请导出报告。');return false}}
$('save').onclick=()=>{
 if(!report||$('report').hidden)return;
 const list=saved();if(list.length>=30)return toast('已保存 30 份，请先移除不再需要的记录。');
 list.unshift({...data(),name,round,trail,demo:demo?.key,url:$('url').value,stamp:new Date().toLocaleString('zh-CN',{hour12:false}),title:report.title,status:report.status,markdown:markdown(),revision:revisionPlan(report)?.markdown});
 if(persist(list))toast('已将正文和报告保存在当前浏览器')
};
function records(){
 let list=saved();
 $('history').innerHTML='<div class="intro"><div><h1>审查记录</h1><p>仅显示你在当前浏览器主动保存的记录，包含原文和报告。最多 30 份。</p></div><button data-nav="work" class="outline">返回工作台</button></div><div class="panel">'+(list.map((x,i)=>`<div class="item"><div><b>${esc(x.title)}</b><p>${esc(x.stamp)}　·　${esc(x.scope.join(' / '))}　·　${esc(x.status)}</p></div><div class="actions"><button data-open="${i}" class="soft">载入复审</button><button data-read="${i}" class="ghost">原报告</button>'+(x.revision?'<button class="ghost green" data-revision="'+i+'">导出修订稿</button>':'')+'<button class="ghost" data-del="${i}">移除</button></div></div>`).join('')||'<div class="empty"><h3>暂无保存的审查</h3><p>审完后点「保存记录」，即可在这里复审和查看当时的报告。</p></div>')+'</div>';
 all('[data-open]').forEach(b=>b.onclick=()=>protect(()=>{let x=list[+b.dataset.open];navigate('work');$('url').value=x.url||'';insert(x.t,x.name,demos.find(d=>d.key===x.demo));scope=x.scope;round=x.round;answers=x.answers;trail=x.trail;meta();toast(server?'已载入，点击重新审查可调用 GPT-6.3。':'已载入保存的原文和选项。')}));
 all('[data-revision]').forEach(b=>b.onclick=()=>download('保存的修订稿.md',list[+b.dataset.revision].revision));
 all('[data-read]').forEach(b=>b.onclick=()=>{const x=list[+b.dataset.read];modal('保存时的报告','<div class="copytext">'+esc(x.markdown)+'</div><button class="soft" id="dl">导出原报告</button>');$('dl').onclick=()=>download('历史审查.md',x.markdown)});
 all('[data-del]').forEach(b=>b.onclick=()=>{modal('移除本机记录？','<p>仅移除这份浏览器记录，不影响原文件。</p><button class="outline" id="del">确认移除</button>');$('del').onclick=()=>{list.splice(+b.dataset.del,1);persist(list);$('modal').close();records()}})
}
$('rules').innerHTML='<div class="intro"><div><h1>审查规则库</h1><p>从产品、设计、研发和测试四个视角检查。按场景检查，历史案例不替代当前决定。</p></div><button data-nav="work" class="outline">返回工作台</button></div><div class="panel"><h2>如何核对原稿</h2><p>先核对正文目录及文末。遇到未读章节就停止，不把摘录当全文。按当前生效条款对照概述、细则、验收与待确认项。原文已有结论的内容不重复补写，历史实现不作为新增入口的依据。已列待确认、技术核实、图片和缺证据内容单列。模型建议须能定位原句并写清差异。</p></div><div class="panel"><h2>如何判断能否提需</h2><p style="margin-top:8px">产品行为未定，先补决策。行为明确但仍缺资料或同批代码证据，标待核实。逐端发布和入口证据完整且无阻断，才可提需。已决定的旧稿差异直接给改稿，只有同版本复现并排除配置等因素才能判实现漏做。纯技术选型交给研发。</p></div><div class="notice">本地初审根据文字与场景提示风险。人物原话、版本生效、真实实现和外部证据需深审核实。最多三轮，剩余问题由人决定。</div><div class="cards">'+rules.map(([k,w,s],i)=>`<article class="panel"><span class="tag">R${String(i+1).padStart(2,'0')}　·　${w}</span><h2>${k}</h2><p>${s}</p></article>`).join('')+'</div>';
$('examples').innerHTML=demos.map(d=>`<button data-demo="${d.key}"><span class="tile ${d.color}">${icon(d.icon)}</span><span><b>${d.name}</b><small>${d.label}</small></span>${icon('right')}</button>`).join('');
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.log)openCalls();
 if(d.nav)navigate(d.nav);
 if(d.mode){if(d.mode==='file'&&text())$('file').click();else if(d.mode==='link'&&text()){protect(()=>{$('draft').value=name='';$('url').value='';invalidate();mode('link')})}else mode(d.mode)}
 if(d.p){scopeChosen=true;if(scope.includes(d.p)&&scope.length===1)return toast('至少选择一个受影响的端。');scope=order.filter(x=>x===d.p?!scope.includes(x):scope.includes(x));let old=!!report,origin=fromFeishu;invalidate();if(origin){fromFeishu=origin;$('refreshDoc').hidden=false}if(!$('linkform').hidden)mode('link');if(old)$('hint').textContent='涉及端已变更，重新审查后生成本次结果。'}
 if(d.tab){tab=d.tab;render()}
 if(d.demo){const ex=demos.find(x=>x.key===d.demo);const open=()=>{$('url').value='';insert(ex.text,ex.patch?'历史节选 · '+ex.name:'可编辑练习 · '+ex.name,ex);review();if(innerWidth>=831)window.scrollTo(0,0)};if(demo&&text()===demo.text&&!Object.keys(answers).length&&!Object.keys(pending).length)open();else protect(open)}
});

;
let transfer=null,fromFeishu=null,scopeChosen=false;
function linkOnly(s){
 const links=String(s||'').match(/https:\/\/(?:[a-zA-Z0-9-]+\.)*feishu\.cn\/(?:docx|doc|wiki)\/[A-Za-z0-9_-]{6,100}(?=[\s?#/，。；）】]|$)/ig);
 if(!links||links.length!==1)return '';
 return links[0];
}
function setReading(active){
 $('run').disabled=active;$('cancelRead').hidden=!active;$('url').disabled=active;
 all('[data-mode],[data-p], [data-demo]').forEach(el=>el.disabled=active);
 $('run').querySelector('span').textContent=active?'正在后台读取飞书…':'读取并审查';
}
function stopReading(){
 if(transfer){clearProgress();$('idle').hidden=false;transfer.abort();transfer=null;loading=false;setReading(false);version++}
}
$('cancelRead').onclick=()=>{stopReading();$('hint').textContent='已停止读取，没有生成报告。'};
$('url').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();startRead()}};
$('url').addEventListener('paste',e=>{const url=linkOnly(e.clipboardData?.getData('text')||'');if(url){e.preventDefault();$('url').value=url;$('url').oninput()}});
$('go').onclick=()=>{const url=getLink();if(url)window.open(url,'_blank','noopener,noreferrer')};
function setReadState(s){$('readState').textContent=s;
 if(transfer&&progress?.step===1)showStage(1,s.includes('登录')?'等待飞书登录':'正在后台读取飞书',s)
}
async function startRead(interactiveLogin=false){
 if(loading||transfer||report?.aiBusy)return;
 const link=getLink();if(!link)return;
 if(!server){window.open('http://127.0.0.1:18762/#read='+encodeURIComponent(link),'_blank','noopener,noreferrer');$('hint').textContent='已尝试打开本机版。请在本机页点「读取并审查」。若未启动，点上方「如何启动」。';return}
 $('url').value=link;invalidate();let v=version;loading=true;transfer=new AbortController();setReading(true);
 const readStart=Date.now();beginProgress('link',readStart);
 setReadState(interactiveLogin?'正在检查飞书登录状态…':'正在后台加载正文，可切换到其他应用。');
 try{
  const resp=await fetch('/feishu',{method:'POST',signal:transfer.signal,headers:{'Content-Type':'application/json','X-Desk-Review':'1'},body:JSON.stringify({protocol:3,url:link,interactiveLogin:interactiveLogin===true})});
  if(!resp.ok)throw Error((await resp.json()).error||'请重新启动本机工作台。');
  const stream=resp.body.getReader(),decode=new TextDecoder();let buffer='',got=null;
  while(!got){
   const {done,value}=await stream.read();if(done)break;
   if(version!==v)return;
   buffer+=decode.decode(value,{stream:true});
   const rows=buffer.split('\n');buffer=rows.pop();
   for(const row of rows){
    if(!row)continue;const event=JSON.parse(row);
    if(event.kind==='error'&&event.needsLogin===true){
     setReadState('需要登录飞书');
     failProgress('点击下方按钮打开登录窗口。登录后窗口会自动收起，后台继续读取并审查。');
     $('resultTitle').textContent='等待登录';$('progressTitle').textContent='需要登录飞书';
     $('progressNote').textContent='尚未提交文档。你可以稍后再登录。';
     $('loginAction').hidden=false;
     $('loginFeishu').onclick=()=>{if(version===v&&getLink()===link)return startRead(true)};
     return
    }
    if(event.kind==='error')throw Error(event.message);
    if(event.kind==='login'&&$('readState').textContent!=='请在飞书窗口完成登录，随后会自动收起。')setReadState('请在飞书窗口完成登录，随后会自动收起。');
    if(event.kind==='progress')setReadState(event.resumed?'正在后台继续读取…':event.retry?'目录或正文未核齐，正在后台重新加载…':event.waiting?'等待飞书继续加载正文，可切换到其他应用…':'后台读取中　'+event.percent+'% · 已整理 '+event.lines+' 段'+(event.expected?' · 已见 '+event.headings+' 个标题，目录 '+event.expected+' 项':''));
    if(event.kind==='ready')got=event
   }
  }
  if(v!==version)return;
  if(!got||!validText(got.body)||!got.lines||!got.title)throw Error('没有读到可审查的正文。请检查文档权限。');
  const c=got.coverage;
  if(!c||c.version!==2||c.end!==true||!Number.isInteger(c.expected)||c.expected<0||!Number.isInteger(c.headings)||c.matched!==c.expected||c.headings<c.expected)throw Error('正文未读到末尾或目录未核齐，已停止审查。请重新读取完整原文。');
  const coverage=c.expected?'目录标题已核对 '+c.matched+'/'+c.expected:'已滚动至文末，未取得目录，无法逐章核对';
  const raw=got.body.trim().startsWith(got.title+'\n')?got.body.trim():got.title+'\n'+got.body;
  if(raw.length>maxChars)throw Error('文档超过 16 万字，请按章节拆分。');
  const picked=scope.slice(),manual=scopeChosen;
  transfer=null;loading=false;setReading(false);
  insert(raw,'飞书 · '+got.title);if(manual){scope=picked;meta()}
  fromFeishu={link,coverage,coverageInfo:c,lines:got.lines,pictures:got.pictures,ts:new Date().toLocaleString('zh-CN',{hour12:false})};
  $('hint').textContent=coverage+' · '+got.lines+' 段'+(got.pictures?' · '+got.pictures+' 个图片或嵌入内容请对照原文':'');
  $('refreshDoc').hidden=false;
  review(false,true,readStart,'link')
 }catch(e){
  if(v!==version)return;
  setReadState('本次未生成报告');
  $('hint').textContent=e.message==='Failed to fetch'?'本机阅读服务未启动。请双击「start.command」。':e.message;
  failProgress($('hint').textContent);
 }finally{
  if(v===version){loading=false;transfer=null;setReading(false)}
 }
}
$('refreshDoc').onclick=()=>protect(()=>{const link=$('url').value;$('draft').value='';name='';invalidate();$('url').value=link;mode('link');startRead()});
function addDocSource(r){
 if(!fromFeishu)return;
 r.source='飞书浏览器于 '+fromFeishu.ts+' 读取正文 '+fromFeishu.lines+' 段。'+fromFeishu.coverage+'。段号按提取后的非空正文计算。当前结论仅依据已读材料。';
 if(fromFeishu.pictures)r.notes.unshift(['设计核实','R01',fromFeishu.pictures+' 个图片或嵌入内容未做图像识别。请对照原型和可见文字，核实按钮、弹层及返回状态。']);
 r.url=fromFeishu.link;
}

;

function enterWorkbench(){
 mode('link');
 meta();
 if(!server){
  $('connection').hidden=false;
  $('setup').onclick=setup;
  $('localEntry').onclick=e=>{e.preventDefault();window.open('http://127.0.0.1:18762/','_blank','noopener,noreferrer')};
  document.querySelector('#linkform p').textContent='飞书链接仅在本机完整版读取。也可点「查看原文」，再将正文粘贴到这里做浏览器初审。';
  document.querySelector('#idle p').innerHTML='核对通用场景，按段给出修改原因和可粘贴的写法。<br>本机完整版可调用 GPT-6.3 和预审代码。';
  setReadState('请先启动本机工作台，再读取链接');
  document.addEventListener('click',e=>{if(e.target.closest('#setupCode'))setup()});
 }else{
  document.querySelector('.secure').innerHTML=icon('lock')+'本机运行';
  document.querySelector('.privacy').textContent='GPT-6.3 Astra · 点击审查即通过 Codex 将正文、已选项和审查摘要发送给 OpenAI，使用当前账号额度。';
  if(location.hash.startsWith('#read=')){
   try{$('url').value=linkOnly(decodeURIComponent(location.hash.slice(6)))}catch{}
   history.replaceState(null,'',location.pathname)
  }
 }
}
$('help').onclick=()=>{modal('使用需求门禁',`<p>粘贴正文、拖入文档，或用本机版读取飞书原文。确认涉及端后，点左侧审查。</p><p>先打开「文档修改」核对原句、缺失原因和建议写法。「待决」只保留需要你确定的行为。选好后可复审，最多三轮。缺少依据的部分留在「核实项」和「代码预审」。</p><p>「保存记录」将正文与报告保存在当前浏览器。在「完整修订稿」中逐条调整或采纳建议，导出 Markdown 文件，工作台不会回写原文。</p>${server?'<p>本人登录的 Codex 负责 GPT-6.3 审查。调用失败时不显示本轮报告。样例、切换选项卡和查看历史不调用模型。</p>':'<button class="soft" id="how">如何启用 GPT-6.3 和飞书</button>'}`);if($('how'))$('how').onclick=setup};
enterWorkbench();

