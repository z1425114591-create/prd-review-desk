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
    var login=false, counted=0, isDone=false
    // Only an explicit click on the workbench sign-in button permits a window.
    var canPresentLogin = CommandLine.arguments.contains("--interactive-login")
    var loginSince:Date?
    var viewportHeight:NSLayoutConstraint!
    var viewportWidth:NSLayoutConstraint!
    // Present only the sign-in form at the normal size. Give the hidden browser
    // a tall logical viewport so the virtualized editor can render whole sections.
    func sizeForReading(_ background:Bool){
        let scale:CGFloat = background ? (restarts==0 ? 0.4 : 0.25) : 1
        viewportWidth.constant=1060*scale
        viewportHeight.constant=background ? (restarts==0 ? 12000 : 15000) : 720
        browser.pageZoom=scale
        window.contentView?.layoutSubtreeIfNeeded()
    }
    #if READER_TEST
    var becameActive=false, becameKey=false
    func applicationDidBecomeActive(_ notification:Notification){becameActive=true}
    func windowDidBecomeKey(_ notification:Notification){becameKey=true}
    #endif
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
        window.isRestorable=false
        window.title="需求门禁  ·  飞书阅读器"
        window.center()
        let content=window.contentView!
        status.font=NSFont.systemFont(ofSize:13,weight:.medium)
        for v in [status,browser!] as [NSView] {v.translatesAutoresizingMaskIntoConstraints=false;content.addSubview(v)}
        viewportWidth=browser.widthAnchor.constraint(equalToConstant:1060)
        viewportHeight=browser.heightAnchor.constraint(equalToConstant:720)
        NSLayoutConstraint.activate([
            status.leadingAnchor.constraint(equalTo:content.leadingAnchor,constant:18),
            status.topAnchor.constraint(equalTo:content.topAnchor,constant:11),
            browser.topAnchor.constraint(equalTo:content.topAnchor,constant:40),
            browser.leadingAnchor.constraint(equalTo:content.leadingAnchor),
            viewportWidth,viewportHeight])
        // Maintain a real layout viewport for the virtualized document, even when not ordered in.
        sizeForReading(true)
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
            // An existing session may redirect through passport briefly.
            if loginSince==nil {loginSince=Date()}
            guard let since=loginSince,Date().timeIntervalSince(since)>2.5 else{next(0.5);return}
            guard canPresentLogin else {
                send(["kind":"error","needsLogin":true,"message":"飞书需要登录。请在工作台点「登录飞书并继续」后完成登录。"])
                exit(0)
            }
            canPresentLogin=false
            login=true
            status.stringValue="请在飞书官方页面登录，完成后将自动收起窗口并继续后台读取。关闭窗口可取消。"
            sizeForReading(false)
            NSApp.setActivationPolicy(.accessory)
            window.makeKeyAndOrderFront(nil)
            if #available(macOS 14.0, *) {NSApp.activate()} else {NSApp.activate(ignoringOtherApps:true)}
        }
        // A heartbeat lets the server detect a cancelled request even during login.
        send(["kind":"login"])
        next(1)
    }
    func resumeBackground(){
        loginSince=nil
        guard login else{return}
        window.orderOut(nil)
        sizeForReading(true)
        NSApp.setActivationPolicy(.prohibited)
        login=false
        lastSeen=Date()
        send(["kind":"progress","lines":0,"percent":0,"resumed":true])
    }
    func webView(_ webView:WKWebView,didCommit navigation:WKNavigation!){
        if let url=webView.url,token(url)==token(requestURL){resumeBackground()}
    }
    func read(){
        #if READER_TEST
        if !login {
            let state="visible=\(window.isVisible) key=\(window.isKeyWindow || becameKey) active=\(NSApp.isActive || becameActive)\n"
            FileHandle.standardError.write(Data(state.utf8))
        }
        #endif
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
                    self.resumeBackground()
                    self.sizeForReading(true)
                    send(["kind":"progress","lines":0,"percent":0,"retry":true])
                    self.browser.reloadFromOrigin()
                    self.next(1.3)
                    return
                }
                fail("本次后台读取未能核齐目录、正文或文末，已停止审查。请重试或上传完整文档。")
            case "oversize": fail("正文或段落过多，请按章节拆分后再审。")
            case "progress":
                self.resumeBackground()
                self.lastSeen=Date()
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
app.setActivationPolicy(.prohibited)
app.delegate=delegate
app.run()
