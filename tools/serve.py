#!/usr/bin/env python3
"""deck-kit · 用本地服务打开幻灯（macOS 双击 ppt 文件夹里的「开讲.command」就是跑这个；别的系统在 ppt/ 下跑 python3 _tools/serve.py .）。

为什么要有它：直接双击 index.html（file://）时，浏览器不让网页读声音输出设备的列表，演讲者模式里就选不了声音从哪出。
用 http://localhost 打开就可以，而且「允许读取设备」只问一次、以后都记得。其余功能两种打开方式完全一样，断网照常。

用法：python3 serve.py <ppt 目录> [--no-open] [--port 17865]
- 只在本机可访问（127.0.0.1），不联网；关掉这个终端窗口就停了。
- 端口固定，网址形如 http://localhost:17865/<场次文件夹名>/index.html：端口固定，浏览器才会把「已允许」记到下一场；
  带场次名，各场在浏览器里存的讲稿改动才不会串。
- 支持视频拖进度（Range 请求），python 自带的 http.server 不支持这个。
"""
import json
import mimetypes
import os
import subprocess
import sys
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

args = [a for a in sys.argv[1:] if not a.startswith("--")]
ROOT = os.path.realpath(args[0] if args else ".")
PORT = int(sys.argv[sys.argv.index("--port") + 1]) if "--port" in sys.argv else 17865
NAME = os.path.basename(os.path.dirname(ROOT)) if os.path.basename(ROOT) == "ppt" else os.path.basename(ROOT)
URL = f"http://localhost:{PORT}/{urllib.parse.quote(NAME)}/index.html"


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _send(self, code, body=b"", ctype="text/plain; charset=utf-8", extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        if path == "/__deckkit":
            return self._send(200, json.dumps({"root": ROOT, "name": NAME}).encode(), "application/json")
        parts = [p for p in path.split("/") if p]
        if not parts or parts[0] != NAME:
            return self._send(302, extra={"Location": "/" + urllib.parse.quote(NAME) + "/index.html"})
        rel = os.path.join(*parts[1:]) if len(parts) > 1 else "index.html"
        full = os.path.realpath(os.path.join(ROOT, rel))
        if not (full == ROOT or full.startswith(ROOT + os.sep)) or not os.path.isfile(full):
            return self._send(404, "没有这个文件".encode())
        size = os.path.getsize(full)
        ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"
        start, end, code = 0, size - 1, 200
        rng = self.headers.get("Range")
        if rng and rng.startswith("bytes="):
            a, _, b = rng[6:].split(",")[0].partition("-")
            try:
                if a == "":
                    start = max(0, size - int(b))
                else:
                    start = int(a)
                    end = min(size - 1, int(b)) if b else size - 1
            except ValueError:
                start, end = 0, size - 1
            if start > end or start >= size:
                return self._send(416, extra={"Content-Range": f"bytes */{size}"})
            code = 206
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(end - start + 1))
        if code == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        if self.command == "HEAD":
            return
        with open(full, "rb") as f:
            f.seek(start)
            left = end - start + 1
            try:
                while left > 0:
                    chunk = f.read(min(262144, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
            except (BrokenPipeError, ConnectionResetError):
                pass


def open_browser():
    if "--no-open" in sys.argv or os.environ.get("DECKKIT_NO_OPEN"):  # 测试时不真的开浏览器
        return
    if sys.platform == "darwin" and subprocess.call(["open", "-a", "Google Chrome", URL], stderr=subprocess.DEVNULL) == 0:
        return  # 现场推荐 Chrome；没装就用默认浏览器
    webbrowser.open(URL)


def main():
    if not os.path.isfile(os.path.join(ROOT, "index.html")):
        sys.exit(f"这个文件夹里没有 index.html：{ROOT}")
    try:
        httpd = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        # 端口被占：如果占着的就是这一场（比如双击了两次），直接再开一个浏览器窗口
        try:
            info = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/__deckkit", timeout=2).read())
        except Exception:
            sys.exit(f"端口 {PORT} 被别的程序占着。关掉它，或者直接双击 index.html 打开（那样选不了声音输出，其余照常）。")
        if info.get("root") == ROOT:
            print("这一场已经开着了，再打开一个窗口。")
            open_browser()
            return
        sys.exit(f"另一场幻灯（{info.get('name')}）还开着。先关掉那一场的终端窗口，再双击这个。")
    print(f"幻灯已打开：{URL}\n讲完以后关掉这个窗口就行。讲的过程中别关。", flush=True)
    open_browser()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


main()
