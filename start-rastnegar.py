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

    app_name = "راست‌نگار"
    updated = []
    for extension in (".md", ".markdown"):
        choice = (
            r"Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts"
            f"\\{extension}\\UserChoice"
        )
        try:
            prog_id = read_value(choice, "ProgId")
            if not re.fullmatch(r"[\w.-]+", prog_id):
                continue
            handler = rf"Software\Classes\{prog_id}"
            name = read_value(handler + r"\Application", "ApplicationName")
            command = read_value(handler + r"\shell\open\command", "")
        except FileNotFoundError:
            continue
        is_rastnegar = name == app_name or name.startswith(app_name + " (")
        if not is_rastnegar or "--app-id=" not in command:
            continue
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, handler + r"\DefaultIcon") as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, f'"{icon}",0')
        updated.append(extension)

    if not updated:
        raise SystemExit("Set the installed Rastnegar app as the default for Markdown first.")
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
        with server:
            open_app()
            server.serve_forever()
