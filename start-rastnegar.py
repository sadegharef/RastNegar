"""Serve the installable web app on a stable loopback origin."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import re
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
    def log_request(self, code="-", size="-"):
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)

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
    print(f"Rastnegar is ready at {URL}", flush=True)
    print("Keep this terminal open while using the local server. Press Ctrl+C to stop it.", flush=True)
    if os.name == "nt":
        print("First-time setup: confirm Install in the browser window.", flush=True)
        print("Chrome: menu (...) > Cast, save, and share > Install page as app.", flush=True)
        print("After installation: Windows Settings > Apps > Default apps > .md or .markdown.", flush=True)
    if "--no-browser" not in sys.argv:
        if os.name == "nt":
            try:
                os.startfile("chrome.exe", arguments=URL)
            except FileNotFoundError:
                os.startfile("microsoft-edge:" + URL)
        else:
            webbrowser.open(URL)


def repair_file_icons():
    """Refresh Explorer's icon for existing Rastnegar associations."""
    if os.name != "nt":
        raise SystemExit("File icon repair is available on Windows.")

    import ctypes
    import winreg

    icon = ROOT / "rastnegar.ico"
    if not icon.is_file():
        raise SystemExit("Could not find rastnegar.ico next to the launcher.")

    def read_value(path, name):
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, path) as key:
            return winreg.QueryValueEx(key, name)[0]

    def registered_handlers(extension):
        choice = rf"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\{extension}"
        classes = rf"Software\Classes\{extension}"
        paths = (choice + r"\UserChoiceLatest\ProgId", choice + r"\UserChoice")
        for path in paths:
            try:
                yield read_value(path, "ProgId")
                break
            except FileNotFoundError:
                continue
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, classes + r"\OpenWithProgids") as key:
                for index in range(winreg.QueryInfoKey(key)[1]):
                    yield winreg.EnumValue(key, index)[0]
        except FileNotFoundError:
            pass

    def rastnegar_handler(prog_id):
        if not re.fullmatch(r"[\w.-]+", prog_id):
            return None
        handler = rf"Software\Classes\{prog_id}"
        try:
            name = read_value(handler + r"\Application", "ApplicationName")
            command = read_value(handler + r"\shell\open\command", "")
        except FileNotFoundError:
            return None
        app_name = "راست‌نگار"
        if (name == app_name or name.startswith(app_name + " (")) and "--app-id=" in command:
            return handler
        return None

    updated = []
    repaired = set()
    for extension in (".md", ".markdown"):
        found = False
        for prog_id in set(registered_handlers(extension)):
            handler = rastnegar_handler(prog_id)
            if not handler:
                continue
            if handler not in repaired:
                with winreg.CreateKey(winreg.HKEY_CURRENT_USER, handler + r"\DefaultIcon") as key:
                    winreg.SetValueEx(key, "", 0, winreg.REG_SZ, f'"{icon}",0')
                repaired.add(handler)
            found = True
        if found:
            updated.append(extension)

    if not updated:
        raise SystemExit(
            "No Rastnegar handler was registered for .md or .markdown in this Windows account.\n"
            "Install Rastnegar from Chrome, or check file handling for Rastnegar at chrome://apps."
        )
    shcne_assocchanged = 0x08000000
    ctypes.windll.shell32.SHChangeNotify(shcne_assocchanged, 0, None, None)
    print("Refreshed Explorer file icons for " + ", ".join(updated))


if __name__ == "__main__":
    if "--repair-file-icons" in sys.argv:
        repair_file_icons()
        sys.exit()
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
        try:
            with server:
                open_app()
                server.serve_forever()
        except KeyboardInterrupt:
            print("\nRastnegar local server stopped.", flush=True)
