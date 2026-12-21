import Foundation
import AppKit
import WebKit

func send(_ row:[String:Any]) {
    guard var data=try? JSONSerialization.data(withJSONObject:row) else{return}
    data.append(10)
    FileHandle.standardOutput.write(data)
}
func fail(_ message:String)->Never {
    send(["kind":"error","message":message])
    exit(0)
}
func allowed(_ url:URL)->Bool {
    guard let host=url.host?.lowercased(), url.scheme=="https",
          host.hasSuffix(".feishu.cn") || host=="feishu.cn",
          url.user==nil, url.password==nil, url.port==nil else {return false}
    return true
}
func token(_ url:URL)->String? {
    let c=url.pathComponents
    guard allowed(url), c.count==3, ["docx","doc","wiki"].contains(c[1]),
          c[2].range(of:"^[a-zA-Z0-9_-]{6,100}$",options:.regularExpression) != nil else {return nil}
    return c[2]
}
@MainActor final class Reader:NSObject, NSApplicationDelegate,NSWindowDelegate,WKNavigationDelegate {
    let requestURL:URL
    let readerJS:String
    var browser:WKWebView!
    var window:NSWindow!
    var status=NSTextField(labelWithString:"正在打开所选文档…")
    var launched=Date(), lastSeen=Date()
    var restarts=0
    var login=false, counted=0, started=false, isDone=false
    init(_ url:URL,_ js:String){requestURL=url;readerJS=js;super.init()}
    func applicationDidFinishLaunching(_ notification:Notification) {
        let config=WKWebViewConfiguration()
        config.preferences.javaScriptCanOpenWindowsAutomatically=false
        if #available(macOS 14.0, *) {config.preferences.inactiveSchedulingPolicy = .none}
        config.websiteDataStore = .default()
        browser=WKWebView(frame:.zero,configuration:config)
        browser.navigationDelegate=self
        browser.allowsBackForwardNavigationGestures=false
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:1060,height:760),
            styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        window.delegate=self
        window.isReleasedWhenClosed=false
        window.title="需求门禁  ·  飞书阅读器"
        window.center()
        let content=window.contentView!
        status.font=NSFont.systemFont(ofSize:13,weight:.medium)
        for v in [status,browser!] as [NSView] {v.translatesAutoresizingMaskIntoConstraints=false;content.addSubview(v)}
        NSLayoutConstraint.activate([
            status.leadingAnchor.constraint(equalTo:content.leadingAnchor,constant:18),
            status.topAnchor.constraint(equalTo:content.topAnchor,constant:11),
            browser.topAnchor.constraint(equalTo:content.topAnchor,constant:40),
            browser.leadingAnchor.constraint(equalTo:content.leadingAnchor),
            browser.trailingAnchor.constraint(equalTo:content.trailingAnchor),
            browser.bottomAnchor.constraint(equalTo:content.bottomAnchor)])
        window.orderFront(nil)
        browser.load(URLRequest(url:requestURL,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:36))
        DispatchQueue.main.asyncAfter(deadline:.now()+0.55){self.read()}
    }
    func windowWillClose(_ notification:Notification){
        if !isDone{fail("已关闭飞书阅读器，本次未审查。")}
    }
    func webView(_ webView:WKWebView,decidePolicyFor nav:WKNavigationAction,decisionHandler:@escaping @MainActor (WKNavigationActionPolicy)->Void){
        guard let url=nav.request.url else {decisionHandler(.cancel);return}
        if nav.targetFrame?.isMainFrame==false {decisionHandler(.allow);return}
        if allowed(url) {
            if nav.navigationType == .linkActivated && !login && token(url) != token(requestURL){decisionHandler(.cancel);return}
            decisionHandler(.allow)
        } else {decisionHandler(.cancel)}
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error) {
        if (error as NSError).code != NSURLErrorCancelled && (error as NSError).code != 102 {
            fail("飞书页面未能打开，请检查网络及链接后重试。")
        }
    }
    func next(_ delay:Double=0.30){
        DispatchQueue.main.asyncAfter(deadline:.now()+delay){self.read()}
    }
    func showLogin(){
        if !login{
            login=true
            status.stringValue="请在飞书官方页面完成登录。登录后将继续读取这篇文档，关闭窗口可取消。"
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps:true)
            send(["kind":"login"])
        }
        next(1)
    }
    func read(){
        if Date().timeIntervalSince(launched)>240 {fail("读取已超时，未生成结果。请确认已登录并重试。")}
        if !login && Date().timeIntervalSince(lastSeen)>38 {fail("飞书未显示可核对的正文，可能尚未加载、需要登录或该链接不是文档。")}
        guard let url=browser.url,allowed(url) else {next();return}
        window.title="需求门禁  ·  "+(url.host ?? "飞书阅读器")
        if token(url) != token(requestURL) {
            if token(url) != nil {fail("飞书跳转到了另一份文档。请复制打开后正文页的链接再审。")}
            if url.host?.contains("account")==true || url.host?.contains("passport")==true || url.path.contains("login"){showLogin()}else{next()}
            return
        }
        browser.evaluateJavaScript(readerJS,in:nil,in:.defaultClient){[weak self] result in
            guard let self=self else{return}
            guard let current=self.browser.url,token(current)==token(self.requestURL) else {self.next();return}
            guard case let .success(raw)=result,let msg=raw as? [String:Any],let kind=msg["kind"] as? String else {
                self.counted+=1
                if self.counted>9 {fail("阅读器未能识别文档结构，未生成结果。")}
                self.next();return
            }
            self.counted=0
            switch kind {
            case "login": self.showLogin();return
            case "denied": fail("当前飞书账号无权查看、链接失效或文档已删除。本次不审查。")
            case "unsupported": fail("暂只支持飞书文档和知识库中的文档页，无法审查表格或多维表格。")
            case "incomplete":
                if self.restarts==0 && Date().timeIntervalSince(self.launched)<147 {
                    self.restarts+=1
                    self.lastSeen=Date()
                    self.status.stringValue="章节尚未核齐，正在重新加载。请保持阅读器可见。"
                    send(["kind":"progress","lines":0,"percent":0,"retry":true])
                    self.browser.reloadFromOrigin()
                    self.next(1.3)
                    return
                }
                fail("本次未能核齐目录、正文或文末，已停止审查。请保持阅读器可见后重试，或上传完整文档。")
            case "oversize": fail("正文或段落过多，请按章节拆分后再审。")
            case "progress":
                self.login=false;self.lastSeen=Date()
                let num=msg["lines"] as? Int ?? 0
                let expected=msg["expected"] as? Int ?? 0
                let headings=msg["headings"] as? Int ?? 0
                let part=expected>0 ? " · 标题 \(headings)/\(expected)" : ""
                self.status.stringValue="已整理 \(num) 段\(part) · 正在核对全文，请保持阅读器可见。关闭可取消。"
                send(msg)
            case "ready":
                self.isDone=true;self.window.orderOut(nil);send(msg);exit(0)
            default: break
            }
            self.next()
        }
    }
}
guard let initial=readLine(),let url=URL(string:initial),token(url) != nil,
      let script=Bundle.main.url(forResource:"read-doc",withExtension:"js"),let js=try? String(contentsOf:script,encoding:.utf8) else{
    fail("阅读器未就绪，请检查应用文件和文档链接。")
}
let app=NSApplication.shared
let delegate=Reader(url,js)
app.setActivationPolicy(.accessory)
app.delegate=delegate
app.run()
