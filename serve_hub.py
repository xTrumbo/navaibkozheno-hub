#!/usr/bin/env python3
"""Zero-dependency local HTTP dev server for the unified Navaibkozheno Telegram Game Hub.

Serves the root navaibkozheno/ directory on 0.0.0.0:8080 with:
- Strict ES module & static asset MIME types (overriding broken Windows registry defaults)
- Aggressive no-cache headers for instant reload during development
- Threaded request handling for fast parallel ES module & asset loading
- Automatic Wi-Fi LAN IP detection printing both Hub (/) and direct deep-link (/?startapp=bridge_rush) URLs
"""

from __future__ import annotations

import argparse
import functools
import ipaddress
import mimetypes
import socket
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent

# Explicit MIME overrides so Windows registry entries (e.g. .js -> text/plain) never break ES modules
MIME_OVERRIDES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".wasm": "application/wasm",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".mp4": "video/mp4",
}

for _ext, _ctype in MIME_OVERRIDES.items():
    mimetypes.add_type(_ctype.split(";")[0], _ext)


class HubRequestHandler(SimpleHTTPRequestHandler):
    """Static handler for the Unified Hub & embedded games with strict MIME + no-cache headers."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        **MIME_OVERRIDES,
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def guess_type(self, path: str) -> str:
        clean_path = path.split("?", 1)[0].split("#", 1)[0]
        ext = Path(clean_path).suffix.lower()
        if ext in MIME_OVERRIDES:
            return MIME_OVERRIDES[ext]
        return super().guess_type(path)

    def copyfile(self, source, outputfile) -> None:
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            # Mobile browsers frequently cancel in-flight requests on navigation/backgrounding
            pass

    def log_message(self, format: str, *args) -> None:
        client_ip = self.client_address[0]
        print(f"[{client_ip}] {format % args}", flush=True)


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def _is_usable_lan_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.IPv4Address(ip_str)
    except ValueError:
        return False
    return not (ip.is_loopback or ip.is_link_local or ip.is_unspecified or ip.is_multicast)


def get_lan_ips() -> list[str]:
    """Detect local LAN/Wi-Fi IPv4 addresses without transmitting external packets."""
    found: list[str] = []

    for target in (("10.255.255.255", 1), ("192.168.1.1", 80), ("8.8.8.8", 80)):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.settimeout(0.2)
            sock.connect(target)
            ip = sock.getsockname()[0]
            if _is_usable_lan_ip(ip) and ip not in found:
                found.append(ip)
                break
        except OSError:
            pass
        finally:
            sock.close()

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if _is_usable_lan_ip(ip) and ip not in found:
                found.append(ip)
    except OSError:
        pass

    def _rank(ip_str: str) -> tuple[int, int]:
        idx = found.index(ip_str)
        if ip_str.startswith("192.168."):
            return (0, idx)
        if ip_str.startswith("10."):
            return (1, idx)
        if ip_str.startswith("172."):
            return (2, idx)
        return (3, idx)

    return sorted(found, key=_rank)


def configure_console() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def print_banner(host: str, port: int, directory: Path) -> None:
    lan_ips = get_lan_ips()
    local_base = f"http://localhost:{port}"
    primary_lan = f"http://{lan_ips[0]}:{port}" if lan_ips else None

    line = "=" * 68
    print(f"\n{line}")
    print("  НАВАЙБКОЖЕНО · ИГРОВОЙ ХАБ — Единый локальный сервер (dev)")
    print(line)
    print(f"  Корень:               {directory}")
    print(f"  Хаб (ПК):             {local_base}/")
    print(f"  Диплинк #1 (ПК):      {local_base}/?startapp=bridge_rush")
    if primary_lan:
        print("-" * 68)
        print(f"  Хаб (Телефон Wi-Fi):  {primary_lan}/")
        print(f"  Диплинк #1 (Телефон): {primary_lan}/?startapp=bridge_rush")
        for extra_ip in lan_ips[1:]:
            print(f"  Доп. LAN:             http://{extra_ip}:{port}/")
    else:
        print("  На телефоне:          LAN IP не найден (подключите ПК к Wi-Fi)")
    print("-" * 68)
    print(f"  Авто-демо (TikTok):   {local_base}/?startapp=bridge_rush&demo=1")
    print(f"  Бот из рекламы:       {local_base}/?startapp=bridge_rush&adbot=1")
    print("-" * 68)
    print(f"  Слушаю {host}:{port} | No-Cache ON | Ctrl+C для выхода")
    print(f"{line}\n", flush=True)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Локальный HTTP-сервер для единого Игрового Хаба «НАВАЙБКОЖЕНО»."
    )
    parser.add_argument(
        "--host",
        default="0.0.0.0",
        help="Адрес для прослушивания (по умолчанию: 0.0.0.0 — доступ с ПК и телефона)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8080,
        help="Порт сервера (по умолчанию: 8080)",
    )
    parser.add_argument(
        "--dir",
        type=Path,
        default=ROOT_DIR,
        help="Корневая папка Хаба (по умолчанию: папка со скриптом)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    configure_console()
    args = parse_args(argv)
    serve_dir = args.dir.resolve()

    if not serve_dir.is_dir():
        print(f"[ERROR] Папка не найдена: {serve_dir}", file=sys.stderr)
        return 1

    handler = functools.partial(HubRequestHandler, directory=str(serve_dir))

    try:
        server = ReusableThreadingHTTPServer((args.host, args.port), handler)
    except OSError as exc:
        print(
            f"[ERROR] Не удалось запустить сервер на {args.host}:{args.port}: {exc}\n"
            f"Подсказка: порт может быть занят. Попробуйте: python serve_hub.py --port {args.port + 1}",
            file=sys.stderr,
        )
        return 1

    print_banner(args.host, args.port, serve_dir)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nСервер Хаба остановлен.", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
