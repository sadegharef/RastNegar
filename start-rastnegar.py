"""Serve the installable web app on a stable loopback origin."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import sys
from urllib.parse import urlsplit
from urllib.request import urlopen
import webbrowser

ROOT = Path(__file__).resolve().parent
URL = "http://127.0.0.1:8765/index.html"


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False
    allow_reuse_port = False


class AppFiles(SimpleHTTPRequestHandler):
    def send_head(self):
        resource = Path(self.translate_path(urlsplit(self.path).path)).resolve()
        relative = resource.relative_to(ROOT) if resource.is_relative_to(ROOT) else None
        if resource == ROOT:
            self.path = "/index.html"
        elif not relative or any(part.startswith(".") for part in relative.parts) or (
            resource.suffix not in {".html", ".css", ".js", ".png", ".webmanifest", ".woff2", ".ttf"}
            or not resource.is_file()
        ):
            self.send_error(404)
            return None
        return super().send_head()


def open_app():
    print(URL, flush=True)
    if "--no-browser" not in sys.argv:
        if os.name == "nt":
            try:
                os.startfile("chrome.exe", arguments=URL)
            except FileNotFoundError:
                os.startfile("microsoft-edge:" + URL)
        else:
            webbrowser.open(URL)


if __name__ == "__main__":
    try:
        server = LocalServer(("127.0.0.1", 8765), partial(AppFiles, directory=str(ROOT)))
    except OSError as error:
        # Reuse the running copy when the launcher is opened a second time.
        try:
            with urlopen(URL.replace("index.html", "manifest.webmanifest"), timeout=2) as response:
                same_app = response.read(8192) == (ROOT / "manifest.webmanifest").read_bytes()
        except OSError:
            same_app = False
        if not same_app:
            raise SystemExit(f"Could not start RastNegar on port 8765: {error}")
        open_app()
    else:
        with server:
            open_app()
            server.serve_forever()
