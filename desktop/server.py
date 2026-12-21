import json,sys,hashlib,re
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
sys.dont_write_bytecode=True
base=Path(__file__).resolve().parent
import gate, reader, astra, precheck
HOST='127.0.0.1:18762'
def check(request,live=False):
    files=request['pack']
    if not isinstance(files,dict) or set(files) not in [{'review.json'},{'review.json','inspect.json','sync.json','releases.json','evidence.json'}]:
        raise ValueError('必须有 review.json。核代码时请同时选齐四份同批 JSON。')
    def load(k):return json.loads(files[k+'.json'].lstrip('\ufeff'),object_pairs_hook=gate.distinct)
    r=load('review')
    if not re.fullmatch('[0-9a-f]{64}',request['hash']) or r.get('正文指纹')!=request['hash']:
        raise ValueError('审查回执与当前正文、端或选项不匹配。请为此稿重新深审。')
    if not gate.shape(r) or set(r['必要入口'])!=set(request['scope']):raise ValueError('端或入口与审查范围不一致。')
    batch={}
    if len(files)>1:
        for k in ['inspect','sync','releases','evidence']:
            batch[k]=load(k)
            batch[k+'_hash']=hashlib.sha256(files[k+'.json'].encode('utf-8')).hexdigest()
    status,notes=gate.review(r,batch)
    if r.get('审查范围已逐项核对') is not True:notes.append('尚未逐项核对本次需求和所有差异。')
    if not r.get('验收步骤'):notes.append('缺可执行验收步骤。')
    if status==gate.READY and live:
        notes.append("本机已检查回执结构，远端同步与实际发布需由项目方另行核实。")
    if status==gate.READY and notes:status=gate.WAIT
    if r.get('结论') and r['结论']!=status and status==gate.READY:raise ValueError('回执结论与复核结果不符。')
    gate.array(r.get('补充稿',[]),'补充稿',True)
    if not isinstance(r.get('验收步骤',[]),list) or not all(isinstance(x,list) and len(x)==3 and all(gate.good(s) for s in x) for x in r.get('验收步骤',[])):raise ValueError('验收步骤应为入口、操作、预期三列。')
    return dict(status=status,notes=notes,record={k:r.get(k,[]) for k in ('已决','产品阻断','审查依据','补充稿','验收步骤')})
def receipt(req,folder=base/'回执'):
    # 只读当前指纹下的固定文件，拒绝任意路径、符号链接与不完整的证据组。
    key=req.get('hash')
    if not isinstance(key,str) or not re.fullmatch('[0-9a-f]{64}',key):
        raise ValueError('当前文档标识无效。')
    if folder.is_symlink() or (folder/key).is_symlink():raise ValueError('无法读取符号链接。')
    file=folder/key/'review.json'
    if not file.is_file():
        if req.get('auto') is True:return {'missing':True}
        raise ValueError('没有匹配本稿、涉及端和选项的完整记录')
    files={}
    for name in ('review','inspect','sync','releases','evidence'):
        f=file.with_name(name+'.json')
        if f.is_symlink():raise ValueError('无法读取符号链接。')
        if not f.exists():continue
        if not f.is_file() or f.stat().st_size>12000000:raise ValueError('回执格式或文件大小异常。')
        files[f.name]=f.read_bytes().decode('utf-8')
    return check(dict(pack=files,scope=req['scope'],hash=key),live=True)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def setup(self):
        super().setup()
        self.connection.settimeout(12)
    def send(self,data,code=200,kind='application/json'):
        if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode('utf8')
        self.send_response(code)
        for k,v in [('Cache-Control','no-store'),('Content-Type',kind+'; charset=utf-8'),('Content-Length',str(len(data))),('X-Frame-Options','DENY'),('Referrer-Policy','no-referrer'),('X-Content-Type-Options','nosniff')]:self.send_header(k,v)
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.headers.get('Host')!=HOST:return self.send({},403)
        if self.path=='/health':return self.send({'app':'prd-desk-local','protocol':3})
        path=self.path.split('?',1)[0]
        kinds={'/':'text/html','/app.js':'application/javascript','/entry.js':'application/javascript','/reader.js':'application/javascript','/style.css':'text/css'}
        if re.fullmatch(r'/assets/pdf-[0-7][.]txt',path):kinds[path]='text/plain'
        if path not in kinds:return self.send({},404)
        file=base.parent/('index.html' if path=='/' else path[1:])
        if file.is_symlink() or not file.is_file():return self.send({},404)
        self.send(file.read_bytes(),200,kinds[path])
    def do_POST(self):
        if self.path not in ('/check','/receipt','/feishu','/preflight','/astra') or self.headers.get('Host')!=HOST or self.headers.get('Origin')!='http://'+HOST or self.headers.get('Content-Type')!='application/json' or self.headers.get('X-Desk-Review')!='1':return self.send({},403)
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<(8192 if self.path in ('/feishu','/preflight') else 1500000 if self.path=='/astra' else 20000000):return self.send({'error':'文件过大'},413)
            data=json.loads(self.rfile.read(n).decode('utf-8'),object_pairs_hook=gate.distinct)
            if self.path=='/preflight':return self.send(precheck.run(data))
            if self.path in ('/astra','/feishu') and (not isinstance(data,dict) or data.get('protocol')!=3):
                return self.send({'error':'当前页面使用旧审查规则，请保留需要的草稿后刷新页面，重新读取原稿。'},409)
            if self.path=='/astra':return self.send(astra.run(data))
            if self.path=='/feishu':return reader.stream(self,data)
            self.send(receipt(data) if self.path=='/receipt' else check(data,live=True))
        except (ValueError,KeyError,TypeError,AttributeError,IndexError,RecursionError,OSError) as e:
            self.send({'error':str(e)[:200] if type(e)==ValueError else '回执格式不完整或不符合门禁要求。'},400)
if __name__=='__main__':
    import urllib.request
    port=int(HOST.split(':')[1])
    try:http=ThreadingHTTPServer(('127.0.0.1',port),Handler)
    except OSError:
        if '--open' not in sys.argv:raise
        client=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPRedirectHandler())
        with client.open('http://'+HOST+'/health',timeout=2) as res:
            if res.geturl()!='http://'+HOST+'/health' or json.loads(res.read(200)).get('app')!='prd-desk-local':sys.exit('端口已被其他程序使用，请检查已运行的本机工作台。')
        http=None
    if '--open' in sys.argv:
        import subprocess
        subprocess.Popen(['/usr/bin/open','http://'+HOST+'/'])
    if http:
        print('需求门禁已启动 http://'+HOST+'  关闭此窗口将结束本地服务。',flush=True)
        try:http.serve_forever()
        except KeyboardInterrupt:pass
