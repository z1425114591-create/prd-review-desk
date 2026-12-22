"""Browser-only document reader for the local workbench. No HTTP client or credential access."""
from pathlib import Path
from urllib.parse import urlsplit
import json, re, subprocess, threading
PROGRAM=Path(__file__).resolve().parent/'飞书阅读器.app/Contents/MacOS/GateReader'
one=threading.Lock()
def normalize(raw):
    if not isinstance(raw,str) or len(raw)>4096 or any(ord(c)<32 for c in raw):
        raise ValueError('请输入飞书文档链接。')
    url=urlsplit(raw)
    if url.scheme!='https' or not re.fullmatch(r'(?:[A-Za-z0-9-]+\.)*feishu\.cn',url.netloc.lower()) or not re.fullmatch(r'/(?:docx|doc|wiki)/[A-Za-z0-9_-]{6,100}/?',url.path):
        raise ValueError('请使用飞书文档或知识库内的文档链接。')
    return 'https://'+url.netloc.lower()+url.path.rstrip('/')
def stream(handler,data):
    link=normalize(data.get('url'))
    if not one.acquire(blocking=False):return handler.send({'error':'正在读取另一篇文档，请稍后再试。'},409)
    p=None
    try:
        args=[str(PROGRAM)]
        if data.get('interactiveLogin') is True:args.append('--interactive-login')
        p=subprocess.Popen(args,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,close_fds=True)
        p.stdin.write((link+'\n').encode());p.stdin.close()
        handler.send_response(200)
        handler.send_header('Cache-Control','no-store')
        handler.send_header('Content-Type','application/x-ndjson; charset=utf-8')
        handler.send_header('X-Content-Type-Options','nosniff')
        handler.send_header('Connection','close')
        handler.end_headers()
        handler.close_connection=True
        def emit(item):
            handler.wfile.write((json.dumps(item,ensure_ascii=False)+'\n').encode());handler.wfile.flush()
        try:
            emit(dict(kind='loading'))
            while True:
                line=p.stdout.readline(2000000)
                if not line:break
                event=json.loads(line)
                if event.get('kind') not in ['login','progress','error','ready']:continue
                emit(event)
                if event['kind'] in ('error','ready'):return
            emit(dict(kind='error',message='阅读器未能读到正文，请重新读取。'))
        except (BrokenPipeError,ConnectionResetError):pass
    finally:
        if p is not None:
            if p.poll() is None:
                try:p.wait(timeout=.3)
                except subprocess.TimeoutExpired:p.terminate();p.wait(timeout=3)
        one.release()
