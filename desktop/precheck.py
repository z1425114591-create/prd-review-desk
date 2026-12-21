"""Optional desktop-only check against a manually verified, fixed local release.
The browser can submit a list of terms, never a repository path or a revision.
"""
from pathlib import Path
import subprocess,json,re,os,datetime
from sync_check import compare_refs
CONFIG=Path(__file__).resolve().parent/'repositories.local.json'
LABELS=('iOS','Android','PC')
def git(root,*args):
    env={**os.environ,'GIT_OPTIONAL_LOCKS':'0','GIT_NO_LAZY_FETCH':'1','GIT_TERMINAL_PROMPT':'0','GIT_NO_REPLACE_OBJECTS':'1'}
    out=subprocess.run(['/usr/bin/git','--no-pager','-C',str(root),'-c','core.fsmonitor=false','-c','submodule.recurse=false',*args],
           capture_output=True,env=env,stdin=subprocess.DEVNULL,timeout=18)
    if out.returncode!=0:raise ValueError('Git 只读检查未完成')
    return out.stdout.decode('utf8','replace').strip()
def scan(label,c,terms):
    row=dict(label=label,selected=True,remote=False,safe=False,locations=[],note='缺本机仓库配置、已核发布或规则依据')
    if not isinstance(c,dict) or c.get('confirmed') is not True or c.get('rulesReviewed') is not True:return row
    try:
        sha=c.get('sha','')
        if not re.fullmatch('[a-f0-9]{40}',sha) or not c.get('version') or not c.get('releaseRecord') or not c.get('syncedAt'):return row
        p=Path(c.get('path',''))
        if not p.is_absolute() or not (p/'.git').exists():return row
        branch=git(p,'rev-parse','--abbrev-ref','HEAD')
        dirty=bool(git(p,'status','--porcelain=v1','--untracked-files=normal'))
        row.update(branch=branch,dirty=dirty,when=datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
                   sync='远端未核实',tagMatched=False)
        try:
            remote=git(p,'ls-remote','--heads','--tags','origin')
            local=git(p,'for-each-ref','--format=%(objectname) %(refname)','refs/remotes/origin/','refs/tags/')
            row.update(compare_refs(remote,local,c.get('releaseRef'),sha))
        except (OSError,subprocess.TimeoutExpired,ValueError):
            row['sync']='远端核对失败，仅可对照本机固定提交'
        if row.get('tagSpecified') and not row['tagMatched']:
            row['note']='发布标签与提交不吻合或缺失，已停止该端检查。'
            return row
        if git(p,'rev-parse','--verify',sha+'^{commit}')!=sha:return row
        row.update(sha=sha,version=str(c['version'])+' · 已填报，发布待复核',safe=True)
        locs=[]
        if terms:
            args=[v for t in terms for v in ('-e',t)]
            try:
                found=git(p,'grep','-I','-n','-F','--no-textconv','-m','1',*args,sha,'--','*.swift','*.m','*.mm','*.kt','*.java','*.js','*.ts','*.tsx','*.vue','*.dart','*.cpp')
                for item in found.splitlines():
                    m=re.match(r'^[0-9a-f]{40}:(.*?):([0-9]+):',item)
                    if m:locs.append(dict(file=m[1][:240],line=int(m[2])))
                    if len(locs)>=6:break
            except ValueError:
                row['note']='没有可核对的命中，或本地检索未完成。'
                return row
        row['locations']=locs
        row['note']='已检索指定提交，命中仅供定位，仍需逐入口确认。' if locs else '未取得有效定位，不能据此判断是否实现。'
        row['note']+=' 本机分支 '+branch+('，有未提交变更。' if dirty else '，工作区无变更。')
    except (ValueError,OSError,TypeError,subprocess.TimeoutExpired):
        row.update(safe=False,note='本机仓库或固定提交无法只读核实。')
    return row
def run(data):
    scope=data.get('scope')
    terms=data.get('terms',[])
    if not isinstance(scope,list) or not scope or len(scope)>3 or not all(x in LABELS for x in scope):raise ValueError('请选择涉及端')
    if not isinstance(terms,list) or len(terms)>10 or not all(isinstance(t,str) and re.fullmatch(r'[\w]{2,41}',t) for t in terms):raise ValueError('关键词不符合要求')
    config={}
    if CONFIG.is_file() and not CONFIG.is_symlink() and CONFIG.stat().st_size<65536:
        config=json.loads(CONFIG.read_text(encoding='utf8'))
        if not isinstance(config,dict):raise ValueError('请检查本机预审配置')
    return dict(rows=[scan(k,config.get(k),terms) for k in scope],
        note='只读核对远端引用与填写的固定提交，未更改本机分支。实际发布及完整调用链待核。' if config else '尚未配置本机仓库。可按 README 设置各端已核实的发布记录，或补充已生成的预审证据。')

