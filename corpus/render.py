# AI-Provenance: ZCode Hippo1096 [07B1F500] | GLM-5.4 | 2026-12-10
"""用真实浏览器把一个页面渲染完，连同它请求到的接口返回内容一起存下来。

用法：python -X utf8 render.py <网址> <输出目录> [等几秒=12] [往下滚几次=0]
产物：<输出目录>/page.html（渲染后的整页）、<输出目录>/api.json（页面请求过的接口地址→返回正文，只留 json 的）
     <输出目录>/info.json（标题、正文长度、接口清单）
用完关页；浏览器没在就自己拉起来。
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

import websocket

CDP = 'http://127.0.0.1:9222'
START = ['powershell.exe', '-NoProfile', '-Command',
         "Start-Process -FilePath 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' -ArgumentList "
         "'--remote-debugging-port=9222', '--user-data-dir=C:\\Users\\Administrator\\AppData\\Local\\Google\\Chrome\\DebugProfile', "
         "'--remote-allow-origins=*', '--no-first-run', '--no-default-browser-check', '--disable-background-mode', 'about:blank' "
         '-WindowStyle Normal']
NOISE = ('google', 'doubleclick', 'ads', 'analytics', 'facebook', 'clarity', 'hotjar', 'quantserve', 'bing.com', 'amazon',
         'reddit', 'tiktok', 'twimg', 'cloudflare', 'id5', 'liadm', 'criteo', 'doubleverify', 'openx', 'cpmstar', '3lift',
         'zdbb', 'nexx360', 'mixpanel', 'ahrefs', 'prebid', 'onesignal', 'push', 'btloader', 'nitropay', 'nit.ro', 'ad-delivery',
         'dns-finder', 'cookie', 'sentry', 'gum.', 'sync', 'pixel', 'tracking', 'taboola', 'outbrain', 'scorecard', 'permutive',
         'grapeshot', 'agkn', 'rlcdn', 'casale', 'rubiconproject', 'pubmatic', 'smartadserver', 'indexww', 'bidswitch', 'media.net',
         'adsrvr', 'tremor', 'spotxchange', 'freewheel', 'nineblue', 'jwplayer', 'moatads', 'ampproject', 'confiant', 'sharethrough')


def ensure_browser():
    """浏览器没在就启动（本机实例意外退出过两次，原因未查明，所以每次用前都探活）。"""
    import subprocess
    for _ in range(2):
        try:
            urllib.request.urlopen(CDP + '/json/version', timeout=3).read()
            return
        except Exception:
            pass
        lock = Path.home() / 'AppData/Local/Google/Chrome/DebugProfile'
        for f in lock.glob('Singleton*'):
            f.unlink(missing_ok=True)
        subprocess.run(START, check=False)
        for _ in range(20):
            time.sleep(1)
            try:
                urllib.request.urlopen(CDP + '/json/version', timeout=3).read()
                return
            except Exception:
                pass
    raise RuntimeError('浏览器起不来（9222 不通）')


class Tab:
    def __init__(self, timeout):
        req = urllib.request.Request(CDP + '/json/new?about:blank', method='PUT')
        self.id = json.load(urllib.request.urlopen(req, timeout=10))['id']
        info = json.load(urllib.request.urlopen(CDP + '/json', timeout=10))
        ws_url = next(t['webSocketDebuggerUrl'] for t in info if t['id'] == self.id)
        self.ws = websocket.create_connection(ws_url, timeout=timeout, suppress_origin=True)
        self.timeout = timeout
        self.n = 0
        self.pending = {}

    def call(self, method, **params):
        self.n += 1
        self.ws.settimeout(self.timeout)  # pump 会把超时改小，这里每次调用的等待都恢复成完整的
        self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get('id') == self.n:
                if 'error' in msg:
                    raise RuntimeError(msg['error'])
                return msg['result']
            self.on_event(msg)

    def on_event(self, msg):
        pass

    def pump(self, seconds):
        """收一段时间内的事件（交给 on_event 处理）。"""
        end = time.time() + seconds
        while True:
            left = end - time.time()
            if left <= 0:
                return
            self.ws.settimeout(left)
            try:
                self.on_event(json.loads(self.ws.recv()))
            except websocket.WebSocketTimeoutException:
                return

    def close(self):
        self.ws.close()
        urllib.request.urlopen(CDP + '/json/close/' + self.id, timeout=10).read()
        # 不留最后一块可见页为空：空了浏览器会整个退出
        left = [t for t in json.load(urllib.request.urlopen(CDP + '/json', timeout=10)) if t['type'] == 'page']
        if not left:
            urllib.request.urlopen(urllib.request.Request(CDP + '/json/new?about:blank', method='PUT'), timeout=10).read()


def render(url, wait=12, scrolls=0):
    """开页 → 等 → 滚到底并点「Show more」→ 存。返回 (整页 HTML, {接口地址: 返回正文}, 标题)。
    不管成败都关页（试跑时失败的页留着不关，越积越慢，后面全超时）。"""
    tab = Tab(wait + scrolls * 4 + 40)
    bodies, reqs, ok_ids = {}, {}, set()
    click_more = ("(() => { const b = [...document.querySelectorAll('button')].filter(x => /^(Show more|Load more|More)$/i.test(x.innerText.trim()));"
                  " b.forEach(x => x.click()); return b.length; })()")

    def on_event(msg):
        m = msg.get('method')
        if m == 'Network.requestWillBeSent':
            reqs[msg['params']['requestId']] = msg['params']['request']['url']
        elif m == 'Network.responseReceived':
            r = msg['params']['response']
            if 'json' in r.get('mimeType', '') and not any(k in r['url'] for k in NOISE):
                ok_ids.add(msg['params']['requestId'])
    tab.on_event = on_event
    try:
        tab.call('Network.enable')
        tab.call('Page.enable')
        tab.call('Page.navigate', url=url)
        tab.pump(wait)
        for _ in range(scrolls):
            tab.call('Runtime.evaluate', expression='window.scrollTo(0, document.body.scrollHeight)')
            tab.pump(3)
            tab.call('Runtime.evaluate', expression=click_more, returnByValue=True)
            tab.pump(3)
        title = tab.call('Runtime.evaluate', expression='document.title', returnByValue=True)['result'].get('value', '')
        html = tab.call('Runtime.evaluate', expression='document.documentElement.outerHTML', returnByValue=True)['result'].get('value', '')
        for rid in ok_ids:
            try:
                bodies[reqs.get(rid, '?')] = tab.call('Network.getResponseBody', requestId=rid)['body']
            except Exception:
                pass
        return html, bodies, title
    finally:
        try:
            tab.close()
        except Exception:
            pass


def main():
    url, out = sys.argv[1], Path(sys.argv[2])
    wait = float(sys.argv[3]) if len(sys.argv) > 3 else 12
    scrolls = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    ensure_browser()
    out.mkdir(parents=True, exist_ok=True)
    html, bodies, title = render(url, wait, scrolls)
    (out / 'page.html').write_text(html, encoding='utf-8', newline='\n')
    (out / 'api.json').write_text(json.dumps(bodies, ensure_ascii=False), encoding='utf-8')
    info = {'url': url, 'title': title, 'html_chars': len(html), 'api': [{'url': u[:300], 'chars': len(b)} for u, b in bodies.items()]}
    (out / 'info.json').write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding='utf-8')
    print('标题:', title)
    print('整页字符数:', len(html))
    for a in info['api']:
        print('  接口 %d 字符  %s' % (a['chars'], a['url']))


if __name__ == '__main__':
    main()
