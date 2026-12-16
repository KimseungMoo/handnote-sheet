#!/usr/bin/env python3
"""Static file server restricted to loopback and verified Tailscale interfaces."""

from __future__ import annotations

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
from typing import Union

TAILSCALE_V4_NET = ipaddress.ip_network("100.64.0.0/10")
TAILSCALE_V6_NET = ipaddress.ip_network("fd7a:115c:a1e0::/48")
IPAddr = Union[ipaddress.IPv4Address, ipaddress.IPv6Address]

_CACHE_LOCK = threading.Lock()
_CACHED_TS_IPS: frozenset[IPAddr] = frozenset()
_CACHED_TS_AT = 0.0
_CACHE_TTL_SEC = 10.0


def normalize_ip(raw_host: str) -> IPAddr | None:
    """Parse an IP string, stripping any zone ID and unwrapping IPv4-mapped IPv6."""
    host = raw_host.split("%", 1)[0].strip()
    if not host:
        return None
    try:
        addr = ipaddress.ip_address(host)
    except ValueError:
        return None
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        return addr.ipv4_mapped
    return addr


def is_tailscale_range(addr: IPAddr) -> bool:
    """Return True if addr falls inside Tailscale IPv4 or IPv6 CGNAT/ULA ranges."""
    if isinstance(addr, ipaddress.IPv4Address):
        return addr in TAILSCALE_V4_NET
    return addr in TAILSCALE_V6_NET


def is_allowed_ip(raw_host: str) -> bool:
    """Allow only loopback and Tailscale address ranges."""
    addr = normalize_ip(raw_host)
    if addr is None:
        return False
    return addr.is_loopback or is_tailscale_range(addr)


def parse_tailscale_ips_from_ifconfig(output: str) -> frozenset[IPAddr]:
    """Extract Tailscale-range addresses assigned to utun interfaces from ifconfig output."""
    found: set[IPAddr] = set()
    current_iface = ""
    for line in output.splitlines():
        iface_match = re.match(r"^([A-Za-z0-9_.-]+):\s", line)
        if iface_match:
            current_iface = iface_match.group(1)
            continue
        if not current_iface.startswith("utun"):
            continue
        ip_match = re.match(r"^\s+inet6?\s+([^\s%]+)(?:%\S+)?", line)
        if not ip_match:
            continue
        addr = normalize_ip(ip_match.group(1))
        if addr is not None and is_tailscale_range(addr):
            found.add(addr)
    return frozenset(found)


def _find_tailscale_bin() -> str | None:
    found = shutil.which("tailscale")
    if found:
        return found
    app_bin = "/Applications/Tailscale.app/Contents/MacOS/Tailscale"
    if os.path.isfile(app_bin) and os.access(app_bin, os.X_OK):
        return app_bin
    return None


def _query_verified_tailscale_ips() -> frozenset[IPAddr]:
    ts_bin = _find_tailscale_bin()
    if ts_bin:
        try:
            proc = subprocess.run(
                [ts_bin, "ip"],
                capture_output=True,
                text=True,
                timeout=1.5,
                check=False,
            )
            if proc.returncode == 0 and proc.stdout:
                ips: set[IPAddr] = set()
                for line in proc.stdout.splitlines():
                    addr = normalize_ip(line)
                    if addr is not None and is_tailscale_range(addr):
                        ips.add(addr)
                if ips:
                    return frozenset(ips)
        except (OSError, subprocess.SubprocessError):
            pass

    try:
        proc = subprocess.run(
            ["/sbin/ifconfig"],
            capture_output=True,
            text=True,
            timeout=1.5,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout:
            return parse_tailscale_ips_from_ifconfig(proc.stdout)
    except (OSError, subprocess.SubprocessError):
        pass

    return frozenset()


def get_verified_tailscale_ips() -> frozenset[IPAddr]:
    """Return cached local Tailscale interface IPs, refreshing periodically."""
    global _CACHED_TS_IPS, _CACHED_TS_AT
    now = time.monotonic()
    with _CACHE_LOCK:
        if now - _CACHED_TS_AT < _CACHE_TTL_SEC:
            return _CACHED_TS_IPS
    fresh = _query_verified_tailscale_ips()
    with _CACHE_LOCK:
        _CACHED_TS_IPS = fresh
        _CACHED_TS_AT = now
    return fresh


class QuietStaticHandler(SimpleHTTPRequestHandler):
    """Serve static files without logging query strings."""

    def log_request(self, code: int | str = "-", size: int | str = "-") -> None:
        path_only = self.path.split("?", 1)[0]
        self.log_message(
            '"%s %s %s" %s %s',
            getattr(self, "command", "-"),
            path_only,
            getattr(self, "request_version", "-"),
            str(code),
            str(size),
        )


class TailscaleAccessMixin:
    """Reject connections unless both endpoints match loopback or a verified Tailscale interface."""

    allow_reuse_address = True
    daemon_threads = True

    def verify_request(
        self,
        request: socket.socket,
        client_address: tuple,
        verified_tailscale_ips: frozenset[IPAddr] | None = None,
    ) -> bool:
        try:
            local_raw = request.getsockname()[0]
        except OSError:
            return False

        local_addr = normalize_ip(str(local_raw))
        client_addr = normalize_ip(str(client_address[0] if client_address else ""))
        if local_addr is None or client_addr is None:
            return False

        if local_addr.is_loopback and client_addr.is_loopback:
            return True

        if not is_tailscale_range(client_addr):
            return False

        ts_ips = (
            verified_tailscale_ips
            if verified_tailscale_ips is not None
            else get_verified_tailscale_ips()
        )
        return local_addr in ts_ips


class DualStackTailscaleServer(TailscaleAccessMixin, ThreadingHTTPServer):
    """Dual-stack IPv6+IPv4 HTTP server accepting loopback and Tailscale traffic."""

    address_family = socket.AF_INET6

    def server_bind(self) -> None:
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


class IPv4TailscaleServer(TailscaleAccessMixin, ThreadingHTTPServer):
    """IPv4 fallback HTTP server accepting loopback and Tailscale traffic."""

    address_family = socket.AF_INET


def create_server(port: int, directory: str) -> ThreadingHTTPServer:
    """Create a dual-stack server or fall back to IPv4 if dual-stack is unavailable."""
    handler = partial(QuietStaticHandler, directory=directory)
    try:
        return DualStackTailscaleServer(("::", port), handler)
    except OSError:
        return IPv4TailscaleServer(("0.0.0.0", port), handler)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Serve static site on loopback and Tailscale.")
    parser.add_argument("--port", type=int, default=18765, help="Port to listen on")
    parser.add_argument("--directory", required=True, help="Directory to serve")
    args = parser.parse_args(argv)

    server = create_server(args.port, args.directory)

    def handle_signal(_signum: int, _frame: object) -> None:
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, handle_signal)
    signal.signal(signal.SIGINT, handle_signal)

    try:
        server.serve_forever()
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
