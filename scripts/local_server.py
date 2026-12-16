#!/usr/bin/env python3
"""Static file server restricted to loopback and verified Tailscale interfaces."""

from __future__ import annotations

import argparse
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
from typing import Any, Optional, Tuple, Union

TAILSCALE_V4_NET = ipaddress.ip_network("100.64.0.0/10")
TAILSCALE_V6_NET = ipaddress.ip_network("fd7a:115c:a1e0::/48")
IPAddr = Union[ipaddress.IPv4Address, ipaddress.IPv6Address]

_CACHE_LOCK = threading.Lock()
_CACHED_TS_IPS: frozenset[IPAddr] = frozenset()
_CACHED_TS_AT = 0.0
_CACHE_TTL_SEC = 10.0

_MODELS_CACHE_LOCK = threading.Lock()
_CACHED_AGY_MODELS: list[dict[str, str]] = []
_CACHED_AGY_MODELS_AT = 0.0
_MODELS_CACHE_TTL_SEC = 60.0

DEFAULT_AGY_MODEL = "gemini-4-neon-medium"
DEFAULT_CLAUDE_SUB_MODEL = "sonnet"
DEFAULT_CODEX_SUB_MODEL = "gpt-5.4"
FALLBACK_AGY_MODELS: list[dict[str, str]] = [
    {"id": "gemini-4-neon-medium", "label": "Gemini 4 Neon (Medium)"},
    {"id": "gemini-4-neon-high", "label": "Gemini 4 Neon (High)"},
    {"id": "gemini-4-hydrogen-high", "label": "Gemini 4 Hydrogen (High)"},
    {"id": "claude-sonnet-5-5-high", "label": "Claude Sonnet 5.5 (High)"},
    {"id": "claude-opus-5-5-high", "label": "Claude Opus 5.5 (High)"},
]
FALLBACK_CLAUDE_SUB_MODELS: list[dict[str, str]] = [
    {"id": "sonnet", "label": "Claude Sonnet (기본)"},
    {"id": "opus", "label": "Claude Opus"},
    {"id": "haiku", "label": "Claude Haiku"},
]
FALLBACK_CODEX_SUB_MODELS: list[dict[str, str]] = [
    {"id": "gpt-5.4", "label": "GPT-5.4 (기본)"},
    {"id": "gpt-5.4-mini", "label": "GPT-5.4 Mini"},
    {"id": "o3", "label": "o3"},
]
SUPPORTED_SUBSCRIPTION_CLIS = ("agy", "claude", "codex")
MAX_API_BODY_BYTES = 25 * 1024 * 1024
MAX_USER_PROMPT_CHARS = 200_000
MAX_SYSTEM_INSTRUCTION_CHARS = 20_000
_AGY_CONCURRENCY_SEM = threading.BoundedSemaphore(2)
ALLOWED_IMAGE_MIME_TO_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
}
MODEL_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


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


def _build_subprocess_env() -> dict[str, str]:
    env = os.environ.copy()
    home = os.path.expanduser("~")
    extra_paths = [
        os.path.join(home, ".local", "bin"),
        "/opt/homebrew/bin",
        "/usr/local/bin",
        "/usr/bin",
        "/bin",
    ]
    existing = [p for p in env.get("PATH", "").split(os.pathsep) if p]
    merged: list[str] = []
    for path_item in extra_paths + existing:
        if path_item not in merged:
            merged.append(path_item)
    env["PATH"] = os.pathsep.join(merged)
    return env


def find_cli_bin(name: str) -> Optional[str]:
    """Locate a subscription CLI binary even under minimal LaunchAgent PATH."""
    if name not in SUPPORTED_SUBSCRIPTION_CLIS:
        return None
    found = shutil.which(name)
    if found:
        return found
    home = os.path.expanduser("~")
    candidates = [
        os.path.join(home, ".local", "bin", name),
        os.path.join(home, ".npm-global", "bin", name),
        f"/opt/homebrew/bin/{name}",
        f"/usr/local/bin/{name}",
    ]
    for candidate in candidates:
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return None


def find_agy_bin() -> Optional[str]:
    return find_cli_bin("agy")


def validate_subscription_cli(raw_cli: str) -> str:
    cli = raw_cli.strip().lower() or "agy"
    if cli not in SUPPORTED_SUBSCRIPTION_CLIS:
        raise ValueError(f"지원하지 않는 구독 CLI입니다: {cli}")
    return cli


def validate_model_id(model: str) -> str:
    cleaned = model.strip()
    if not cleaned or not MODEL_ID_PATTERN.match(cleaned):
        raise ValueError("유효하지 않은 모델 이름입니다.")
    return cleaned


def parse_agy_models_output(output: str) -> list[dict[str, str]]:
    """Parse `agy models` tab-separated output into [{id, label}]."""
    models: list[dict[str, str]] = []
    seen: set[str] = set()
    for raw_line in output.splitlines():
        line = raw_line.strip()
        if not line or "\t" not in line:
            continue
        model_id, label = line.split("\t", 1)
        model_id = model_id.strip()
        label = label.strip() or model_id
        if not MODEL_ID_PATTERN.match(model_id) or model_id in seen:
            continue
        seen.add(model_id)
        models.append({"id": model_id, "label": label})
    return models


def decode_image_data_url(data_url: str) -> Tuple[bytes, str]:
    """Decode an allowed base64 image data URL into (bytes, file_extension)."""
    match = re.match(r"^data:([^;]+);base64,(.+)$", data_url.strip(), re.DOTALL)
    if not match:
        raise ValueError("이미지 데이터 URL 형식이 올바르지 않습니다.")
    mime = match.group(1).strip().lower()
    ext = ALLOWED_IMAGE_MIME_TO_EXT.get(mime)
    if not ext:
        raise ValueError(f"지원하지 않는 이미지 형식입니다: {mime}")
    try:
        raw_bytes = base64.b64decode(match.group(2), validate=True)
    except Exception as exc:
        raise ValueError("이미지 base64 디코딩에 실패했습니다.") from exc
    if not raw_bytes:
        raise ValueError("이미지 데이터가 비어 있습니다.")
    return raw_bytes, ext


def get_agy_models(agy_bin: str) -> Tuple[list[dict[str, str]], Optional[str]]:
    """Fetch available models from `agy models` with short TTL caching."""
    global _CACHED_AGY_MODELS, _CACHED_AGY_MODELS_AT
    now = time.monotonic()
    with _MODELS_CACHE_LOCK:
        if _CACHED_AGY_MODELS and (now - _CACHED_AGY_MODELS_AT < _MODELS_CACHE_TTL_SEC):
            return list(_CACHED_AGY_MODELS), None

    try:
        proc = subprocess.run(
            [agy_bin, "models"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
            env=_build_subprocess_env(),
        )
        if proc.returncode == 0:
            parsed = parse_agy_models_output(proc.stdout)
            if parsed:
                with _MODELS_CACHE_LOCK:
                    _CACHED_AGY_MODELS = parsed
                    _CACHED_AGY_MODELS_AT = now
                return list(parsed), None
        err = (proc.stderr or proc.stdout or "").strip()
        return list(FALLBACK_AGY_MODELS), err or "agy 모델 목록을 불러오지 못해 기본 목록을 표시합니다."
    except (OSError, subprocess.SubprocessError) as exc:
        return list(FALLBACK_AGY_MODELS), str(exc)


def is_allowed_host_header(host_header: str) -> bool:
    """Allow only loopback, Tailscale IP, or MagicDNS (.ts.net) Host headers to block DNS rebinding."""
    raw = host_header.strip().lower()
    if not raw:
        return False
    if raw.startswith("["):
        end_bracket = raw.find("]")
        if end_bracket == -1:
            return False
        hostname = raw[1:end_bracket]
    else:
        hostname = raw.split(":", 1)[0]

    if hostname == "localhost" or hostname.endswith(".ts.net"):
        return True
    return is_allowed_ip(hostname)


def is_same_origin_request(origin_header: Optional[str], host_header: str) -> bool:
    """If Origin header is present, require its host:port to match the Host header."""
    if not origin_header:
        return True
    match = re.match(r"^https?://([^/]+)$", origin_header.strip(), re.IGNORECASE)
    if not match:
        return False
    return match.group(1).lower() == host_header.strip().lower()


def run_subscription_prompt(
    cli: str,
    cli_bin: str,
    model: str,
    system_instruction: str,
    user_prompt: str,
    image_data_url: Optional[str] = None,
    mode: str = "generate",
) -> str:
    """Invoke a local subscription CLI (agy, claude, codex) in an isolated temp dir."""
    safe_cli = validate_subscription_cli(cli)
    safe_model = validate_model_id(model)
    if len(system_instruction) > MAX_SYSTEM_INSTRUCTION_CHARS:
        raise ValueError("systemInstruction 길이가 허용 범위를 초과했습니다.")
    if len(user_prompt) > MAX_USER_PROMPT_CHARS:
        raise ValueError("userPrompt 길이가 허용 범위를 초과했습니다.")

    timeout_sec = 45 if mode == "test" else 180
    env = _build_subprocess_env()

    with tempfile.TemporaryDirectory(prefix=f"handnote-{safe_cli}-") as tmpdir:
        img_path: Optional[str] = None
        if image_data_url:
            img_bytes, ext = decode_image_data_url(image_data_url)
            img_path = os.path.join(tmpdir, f"handnote-input{ext}")
            with open(img_path, "wb") as handle:
                handle.write(img_bytes)

        prompt_parts: list[str] = []
        if system_instruction.strip():
            prompt_parts.append(system_instruction.strip())

        if img_path:
            if safe_cli == "codex":
                prompt_parts.append(
                    "첨부된 손필기 이미지를 확인한 뒤 지시에 따라 응답하세요. "
                    "로컬 파일이나 디렉토리는 읽거나 탐색하지 마세요."
                )
            else:
                tool_name = "Read" if safe_cli == "claude" else "read_file"
                prompt_parts.append(
                    f"첨부된 손필기 이미지 파일 경로: {img_path}\n"
                    f"반드시 {tool_name} 도구로 위 단일 이미지 파일만 열어 확인한 뒤 지시에 따라 응답하세요. "
                    "위 경로 이외의 다른 로컬 파일이나 디렉토리는 절대 읽거나 탐색하지 마세요."
                )
        else:
            prompt_parts.append("어떤 로컬 파일이나 디렉토리도 읽거나 탐색하지 말고 아래 텍스트만으로 응답하세요.")

        prompt_parts.append(user_prompt.strip())
        full_prompt = "\n\n".join(part for part in prompt_parts if part)

        output_file: Optional[str] = None
        stdin_text: Optional[str] = None
        if safe_cli == "agy":
            cmd = [
                cli_bin,
                "--disable-slash-commands",
                "--sandbox",
                "--model",
                safe_model,
                "--print-timeout",
                f"{timeout_sec}s",
                "--print",
                full_prompt,
            ]
        elif safe_cli == "claude":
            cmd = [
                cli_bin,
                "--print",
                "--no-session-persistence",
                "--output-format",
                "text",
                "--permission-mode",
                "plan",
                "--tools",
                "Read" if img_path else "",
                "--model",
                safe_model,
            ]
            if img_path:
                cmd.extend(["--allowed-tools", f"Read({img_path})"])
            cmd.append(full_prompt)
        else:
            output_file = os.path.join(tmpdir, "codex-output.txt")
            cmd = [
                cli_bin,
                "exec",
                "--skip-git-repo-check",
                "--ephemeral",
                "--sandbox",
                "read-only",
                "--model",
                safe_model,
                "-o",
                output_file,
            ]
            if img_path:
                cmd.extend(["-i", img_path])
            cmd.append("-")
            stdin_text = full_prompt

        try:
            proc = subprocess.run(
                cmd,
                cwd=tmpdir,
                input=stdin_text,
                capture_output=True,
                text=True,
                timeout=timeout_sec + 15,
                check=False,
                env=env,
            )
        except subprocess.TimeoutExpired as exc:
            raise TimeoutError(f"구독 AI 응답 시간이 {timeout_sec}초를 초과했습니다.") from exc

        if proc.returncode != 0:
            detail = (proc.stderr or proc.stdout or f"exit {proc.returncode}").strip()
            raise RuntimeError(f"{safe_cli} CLI 호출 실패: {detail[:400]}")

        text = ""
        if output_file and os.path.isfile(output_file):
            with open(output_file, "r", encoding="utf-8") as handle:
                text = handle.read().strip()
        if not text:
            text = (proc.stdout or "").strip()
        if not text:
            raise RuntimeError("구독 AI 응답이 비어 있습니다.")
        return text


def build_subscription_status_payload() -> dict[str, Any]:
    agy_bin = find_cli_bin("agy")
    claude_bin = find_cli_bin("claude")
    codex_bin = find_cli_bin("codex")

    if agy_bin:
        agy_models, agy_warning = get_agy_models(agy_bin)
        agy_info: dict[str, Any] = {
            "available": True,
            "defaultModel": DEFAULT_AGY_MODEL,
            "models": agy_models,
        }
        if agy_warning:
            agy_info["warning"] = agy_warning
    else:
        agy_info = {
            "available": False,
            "defaultModel": DEFAULT_AGY_MODEL,
            "models": list(FALLBACK_AGY_MODELS),
            "error": "이 로컬 서버에서 Antigravity CLI(agy)를 찾지 못했습니다.",
        }

    claude_info: dict[str, Any] = {
        "available": bool(claude_bin),
        "defaultModel": DEFAULT_CLAUDE_SUB_MODEL,
        "models": list(FALLBACK_CLAUDE_SUB_MODELS),
    }
    if not claude_bin:
        claude_info["error"] = "이 로컬 서버에서 Claude Code CLI(claude)를 찾지 못했습니다."

    codex_info: dict[str, Any] = {
        "available": bool(codex_bin),
        "defaultModel": DEFAULT_CODEX_SUB_MODEL,
        "models": list(FALLBACK_CODEX_SUB_MODELS),
    }
    if not codex_bin:
        codex_info["error"] = "이 로컬 서버에서 Codex CLI(codex)를 찾지 못했습니다."

    any_available = bool(agy_bin or claude_bin or codex_bin)
    return {
        "available": any_available,
        "providers": {
            "agy": agy_info,
            "claude": claude_info,
            "codex": codex_info,
        },
        # Backward-compatible top-level fields
        "provider": "agy",
        "defaultModel": DEFAULT_AGY_MODEL,
        "models": agy_info["models"],
    }


class QuietStaticHandler(SimpleHTTPRequestHandler):
    """Serve static files and local subscription AI bridge endpoints."""

    timeout = 30

    def _validate_api_request_origin(self) -> Optional[str]:
        host = self.headers.get("Host", "")
        if not is_allowed_host_header(host):
            return "허용되지 않은 Host 헤더입니다."
        origin = self.headers.get("Origin")
        if not is_same_origin_request(origin, host):
            return "동일 출처(Same-Origin) 요청만 허용됩니다."
        return None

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

    def _send_json(self, status_code: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any]:
        content_type = (self.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        if content_type != "application/json":
            raise ValueError("Content-Type은 application/json이어야 합니다.")
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            raise ValueError("Content-Length 헤더가 필요합니다.")
        try:
            content_len = int(raw_len)
        except ValueError as exc:
            raise ValueError("Content-Length 값이 올바르지 않습니다.") from exc
        if content_len <= 0 or content_len > MAX_API_BODY_BYTES:
            raise ValueError("요청 본문 크기가 허용 범위를 벗어났습니다.")

        raw_body = self.rfile.read(content_len)
        try:
            parsed = json.loads(raw_body.decode("utf-8"))
        except Exception as exc:
            raise ValueError("JSON 요청 본문을 해석할 수 없습니다.") from exc
        if not isinstance(parsed, dict):
            raise ValueError("JSON 객체 형식의 요청이 필요합니다.")
        return parsed

    def do_GET(self) -> None:
        path_only = self.path.split("?", 1)[0]
        if path_only == "/api/subscription/status":
            origin_err = self._validate_api_request_origin()
            if origin_err:
                self._send_json(403, {"available": False, "error": origin_err})
                return
            self._send_json(200, build_subscription_status_payload())
            return

        super().do_GET()

    def do_POST(self) -> None:
        path_only = self.path.split("?", 1)[0]
        if path_only != "/api/subscription/generate":
            self._send_json(404, {"ok": False, "error": "지원하지 않는 API 경로입니다."})
            return

        origin_err = self._validate_api_request_origin()
        if origin_err:
            self._send_json(403, {"ok": False, "error": origin_err})
            return

        if not _AGY_CONCURRENCY_SEM.acquire(blocking=False):
            self._send_json(
                429,
                {"ok": False, "error": "구독 AI 요청이 이미 진행 중입니다. 잠시 후 다시 시도해 주세요."},
            )
            return

        try:
            body = self._read_json_body()
            safe_cli = validate_subscription_cli(str(body.get("cli") or "agy"))
            cli_bin = find_cli_bin(safe_cli)
            if not cli_bin:
                self._send_json(
                    503,
                    {"ok": False, "error": f"로컬 서버에 {safe_cli} CLI가 설치되어 있지 않습니다."},
                )
                return

            default_model = (
                DEFAULT_AGY_MODEL
                if safe_cli == "agy"
                else DEFAULT_CLAUDE_SUB_MODEL
                if safe_cli == "claude"
                else DEFAULT_CODEX_SUB_MODEL
            )
            safe_model = validate_model_id(str(body.get("model") or default_model))
            system_instruction = str(body.get("systemInstruction") or "")
            user_prompt = str(body.get("userPrompt") or "")
            mode = "test" if body.get("mode") == "test" else "generate"
            image_data_url = body.get("imageDataUrl")
            if image_data_url is not None and not isinstance(image_data_url, str):
                raise ValueError("imageDataUrl은 문자열이어야 합니다.")
            if not user_prompt.strip():
                raise ValueError("userPrompt가 비어 있습니다.")

            text = run_subscription_prompt(
                cli=safe_cli,
                cli_bin=cli_bin,
                model=safe_model,
                system_instruction=system_instruction,
                user_prompt=user_prompt,
                image_data_url=image_data_url,
                mode=mode,
            )
            self._send_json(200, {"ok": True, "text": text, "cli": safe_cli, "model": safe_model})
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
        except TimeoutError as exc:
            self._send_json(504, {"ok": False, "error": str(exc)})
        except RuntimeError as exc:
            self._send_json(502, {"ok": False, "error": str(exc)})
        except Exception:
            self._send_json(500, {"ok": False, "error": "구독 AI 처리 중 내부 오류가 발생했습니다."})
        finally:
            _AGY_CONCURRENCY_SEM.release()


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
