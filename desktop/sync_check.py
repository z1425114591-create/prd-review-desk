"""Read-only comparison of the advertised heads/tags and a fixed release reference."""
import re

def compare_refs(remote_text, local_text, tag, pinned, prefix=''):
    remote=dict((ref,oid) for oid,ref in (s.split('\t',1) for s in remote_text.splitlines() if '\t' in s)
                if ref.startswith(('refs/tags/','refs/heads/')) and re.fullmatch(r'[a-f0-9]{40,64}',oid))
    if not remote:raise ValueError('未取得远端分支或标签')
    local={}
    for line in local_text.splitlines():
        if ' ' not in line:continue
        oid,ref=line.split(' ',1)
        if prefix and ref.startswith(prefix):ref='refs/'+ref[len(prefix):]
        elif ref.startswith('refs/remotes/origin/'):ref='refs/heads/'+ref[len('refs/remotes/origin/'):]
        elif not ref.startswith('refs/tags/'):continue
        local[ref]=oid
    def count(kind):
        refs=[ref for ref in remote if ref.startswith(kind) and not ref.endswith('^{}')]
        return len(refs),sum(remote[ref]!=local.get(ref) for ref in refs)
    heads,hd=count('refs/heads/')
    tags,td=count('refs/tags/')
    target=bool(isinstance(tag,str) and tag.startswith('refs/tags/') and len(tag)>10)
    same=target and bool(pinned) and remote.get(tag+'^{}',remote.get(tag))==pinned
    status='指定标签与提交一致' if same else '指定标签缺失或与提交不符' if target else '缺发布标签映射'
    return dict(remote=True,tagMatched=same,tagSpecified=target,branchCount=heads,tagCount=tags,
                branchDiff=hd,tagDiff=td,releaseCheck=status,
                sync=f'已读远端 {heads} 个分支、{tags} 个标签，和本机记录相比 {hd} 个分支、{td} 个标签不同或缺失。{status}。')

