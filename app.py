"""Tiny same-origin web proxy for a Codex app-server WebSocket."""

from __future__ import annotations

import asyncio
import base64
import binascii
import json
import logging
import math
import mimetypes
import os
import re
import shutil
import sqlite3
import stat
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from contextlib import AsyncExitStack, asynccontextmanager, suppress
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import unquote
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from aiohttp import (
    ClientError,
    ClientSession,
    ClientTimeout,
    ClientWebSocketResponse,
    UnixConnector,
    WSMsgType,
    web,
)
from aiohttp.helpers import content_disposition_header

from history import decode_cursor, history_page, read_history_chunk
from pins import PinStore
from questions import read_pending_questions

PIN_STORE = web.AppKey("pin_store", PinStore)
PIN_CLIENTS = web.AppKey("pin_clients", set)
MAX_PIN_IMPORT_IDS = 10000


def valid_thread_id(value: object) -> bool:
    return (isinstance(value, str) and 0 < len(value) <= 256
            and value == value.strip() and not any(ord(char) < 32 for char in value))


async def saved_pins(application: web.Application, **updates: object) -> dict:
    return await asyncio.to_thread(application[PIN_STORE].snapshot, **updates)


async def broadcast_pins(application: web.Application, snapshot: dict) -> None:
    clients = tuple(application[PIN_CLIENTS])
    if clients:
        # A slow or closed browser must not prevent another browser from saving.
        async def send(client: web.WebSocketResponse) -> None:
            with suppress(ConnectionError, RuntimeError, TimeoutError):
                async with asyncio.timeout(2):
                    await client.send_str(proxy_notice("codex-web/pins/updated", **snapshot))
        await asyncio.gather(*(send(client) for client in clients))


async def pinned_threads(request: web.Request) -> web.Response:
    updates = {}
    if request.method != "GET":
        # JSON-only writes reject cross-origin HTML forms; no CORS is enabled.
        if request.content_type != "application/json":
            return web.json_response({"error": "Expected application/json"}, status=415)
        try:
            raw = await request.clone(client_max_size=1024 * 1024).read()
            body = json.loads(raw)
        except (ValueError, UnicodeError):
            return web.json_response({"error": "Invalid JSON"}, status=400)
        if not isinstance(body, dict):
            return web.json_response({"error": "Expected an object"}, status=400)
        if request.path.endswith("/migrate"):
            ids = body.get("threadIds")
            if (not isinstance(ids, list) or len(ids) > MAX_PIN_IMPORT_IDS
                    or not all(valid_thread_id(value) for value in ids)):
                return web.json_response({"error": "Invalid pinned conversation IDs"}, status=400)
            updates["imports"] = ids
        else:
            if not valid_thread_id(body.get("threadId")) or type(body.get("pinned")) is not bool:
                return web.json_response({"error": "Expected a conversation ID and pinned boolean"}, status=400)
            updates["changes"] = {body["threadId"]: body["pinned"]}
    try:
        snapshot = await saved_pins(request.app, **updates)
    except (OSError, sqlite3.Error):
        LOG.exception("Pinned conversation storage is unavailable")
        return web.json_response({"error": "Pinned conversations could not be saved or loaded"}, status=503)
    if updates:
        await broadcast_pins(request.app, snapshot)
    return web.json_response(snapshot)

APP_VERSION = "0.9.3"
ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
CODEX_WEB_INSTRUCTIONS_PATH = ROOT / "codex-web-instructions.md"
try:
    CODEX_WEB_DEVELOPER_INSTRUCTIONS = CODEX_WEB_INSTRUCTIONS_PATH.read_text(
        encoding="utf-8"
    ).strip()
except OSError as exc:
    raise RuntimeError(
        f"Codex Web instructions are unavailable: {CODEX_WEB_INSTRUCTIONS_PATH}"
    ) from exc
if not CODEX_WEB_DEVELOPER_INSTRUCTIONS:
    raise RuntimeError("Codex Web instructions must not be empty")
MAX_MESSAGE_BYTES = 16 * 1024 * 1024
DEFAULT_HISTORY_CHUNK_BYTES = 1_000_000
MAX_HOST_IMAGE_BYTES = 10 * 1024 * 1024
DEFAULT_MAX_UPLOAD_BYTES = 50 * 1024 * 1024
DEFAULT_MAX_UPLOAD_TOTAL_BYTES = 200 * 1024 * 1024
DEFAULT_MAX_UPLOAD_FILES = 12
UPLOAD_MANIFEST_NAME = ".codex-web-upload.json"
UPLOAD_BATCH_PATTERN = re.compile(r"[0-9a-f]{32}")
UPLOAD_FILE_PATTERN = re.compile(r"[0-9a-f]{12}-[A-Za-z0-9._-]+")
DEFAULT_SEARCH_LIMIT = 100
MAX_SEARCH_LIMIT = 200
MAX_SEARCH_QUERY_CHARS = 256
MAX_SEARCH_SNIPPET_CHARS = 480
SEARCH_THREAD_PAGE_SIZE = 100
SIDEBAR_PAGE_SIZE = 50
SEARCH_TIMEOUT_SECONDS = 120
SEARCH_RPC_TIMEOUT_SECONDS = 20
CHAT_SOURCE_KINDS = ["cli", "vscode", "appServer"]
DEFAULT_CHAT_SETTINGS = {
    "model": "gpt-6-astra",
    "effort": "medium",
    "serviceTier": "",
    "personality": "none",
    "summary": "auto",
    "approvalPolicy": "on-request",
    "permissions": ":workspace",
}
CHAT_SETTING_ENV_VARS = {
    "model": "CODEX_DEFAULT_MODEL",
    "effort": "CODEX_DEFAULT_REASONING_EFFORT",
    "serviceTier": "CODEX_DEFAULT_SERVICE_TIER",
    "personality": "CODEX_DEFAULT_PERSONALITY",
    "summary": "CODEX_DEFAULT_REASONING_SUMMARY",
    "approvalPolicy": "CODEX_DEFAULT_APPROVAL_POLICY",
    "permissions": "CODEX_DEFAULT_PERMISSION_PROFILE",
}
LOG = logging.getLogger("codex-web")
ACTIVE_DOCUMENT_MIMES = {
    "application/xhtml+xml",
    "application/xml",
    "image/svg+xml",
    "text/html",
    "text/xml",
}
HOST_IMAGE_SUFFIXES = {".gif", ".jpeg", ".jpg", ".png", ".webp"}
THREAD_INSTRUCTION_METHODS = {"thread/start", "thread/resume", "thread/fork"}
INTERRUPT_METHOD = "turn/interrupt"
INTERRUPT_AUDIT_FIELD = "_codexWebAudit"
INTERRUPT_AUDIT_SOURCES = frozenset({"composer_stop_button"})
MAX_AUDIT_IDENTIFIER_CHARS = 256


class BackendRPCError(Exception):
    def __init__(self, message: str, code: object = None) -> None:
        super().__init__(message)
        self.code = code


class BackendProtocolError(Exception):
    pass


def env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def env_bool(name: str, default: bool) -> bool:
    raw = env(name).lower()
    if not raw:
        return default
    if raw in {"true", "1", "yes", "on"}:
        return True
    if raw in {"false", "0", "no", "off"}:
        return False
    raise RuntimeError(f"{name} must be a boolean (true or false)")


def env_int(name: str, default: int) -> int:
    raw = env(name)
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer") from exc
    if value < 1:
        raise RuntimeError(f"{name} must be positive")
    return value


def chat_defaults() -> dict[str, str]:
    return {
        field: env(variable, DEFAULT_CHAT_SETTINGS[field])
        for field, variable in CHAT_SETTING_ENV_VARS.items()
    }


def upload_limits() -> tuple[int, int, int]:
    return (
        env_int("CODEX_UPLOAD_MAX_BYTES", DEFAULT_MAX_UPLOAD_BYTES),
        env_int("CODEX_UPLOAD_TOTAL_BYTES", DEFAULT_MAX_UPLOAD_TOTAL_BYTES),
        env_int("CODEX_UPLOAD_MAX_FILES", DEFAULT_MAX_UPLOAD_FILES),
    )


def backend_message_limit() -> int:
    return env_int("CODEX_BACKEND_MAX_MESSAGE_BYTES", MAX_MESSAGE_BYTES)


def history_chunk_limit() -> int:
    return env_int("CODEX_WEB_HISTORY_CHUNK_BYTES", DEFAULT_HISTORY_CHUNK_BYTES)


def upload_roots() -> tuple[Path, Path]:
    storage = Path(env("CODEX_UPLOAD_DIR", "/uploads"))
    visible = Path(env("CODEX_UPLOAD_HOST_DIR", "/workspaces/codex-web/uploads"))
    if not storage.is_absolute() or not visible.is_absolute():
        raise RuntimeError("upload paths must be absolute")
    storage.mkdir(parents=True, mode=0o700, exist_ok=True)
    metadata = storage.lstat()
    if not stat.S_ISDIR(metadata.st_mode):
        raise RuntimeError("upload storage is not a directory")
    storage.chmod(0o700)
    return storage, visible


def workspace_root() -> Path:
    configured = Path(env("CODEX_WORKSPACE_ROOT", "/workspaces"))
    if not configured.is_absolute():
        raise RuntimeError("CODEX_WORKSPACE_ROOT must be absolute")
    try:
        resolved = configured.resolve(strict=True)
    except OSError as exc:
        raise RuntimeError(f"workspace root is unavailable: {configured}") from exc
    if not resolved.is_dir():
        raise RuntimeError(f"workspace root is not a directory: {resolved}")
    return resolved


def resolve_workspace_file(raw_path: str, root: Path) -> Path:
    if not raw_path or "\0" in raw_path:
        raise web.HTTPBadRequest(text="A workspace file path is required")

    requested = Path(raw_path)
    if not requested.is_absolute():
        raise web.HTTPBadRequest(text="Workspace file paths must be absolute")

    candidates = [requested]
    location_suffix = re.fullmatch(r"(.+?)(?::\d+){1,2}", raw_path)
    if location_suffix:
        candidates.append(Path(location_suffix.group(1)))

    for candidate in candidates:
        try:
            resolved = candidate.resolve(strict=True)
        except (FileNotFoundError, NotADirectoryError):
            continue
        except OSError as exc:
            raise web.HTTPBadRequest(text="Invalid workspace file path") from exc
        try:
            resolved.relative_to(root)
        except ValueError as exc:
            raise web.HTTPForbidden(
                text="The requested file is outside /workspaces"
            ) from exc
        try:
            metadata = resolved.stat()
        except OSError as exc:
            raise web.HTTPNotFound(text="Workspace file not found") from exc
        if not stat.S_ISREG(metadata.st_mode):
            raise web.HTTPBadRequest(text="Only regular workspace files can be opened")
        return resolved

    raise web.HTTPNotFound(text="Workspace file not found")


def workspace_file_disposition(path: Path, force_download: bool) -> str:
    mime, _ = mimetypes.guess_type(path.name)
    safe_inline = bool(
        mime
        and mime not in ACTIVE_DOCUMENT_MIMES
        and (
            mime.startswith(("audio/", "image/", "text/", "video/"))
            or mime in {"application/json", "application/pdf"}
        )
    )
    return "inline" if safe_inline and not force_download else "attachment"


def safe_upload_name(filename: str) -> str:
    basename = Path(unquote(filename).replace("\\", "/").rsplit("/", 1)[-1])
    suffix = re.sub(r"[^A-Za-z0-9.]", "", basename.suffix)[:16]
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", basename.stem).strip("._-")[:100]
    stem = re.sub(r"\.{2,}", "_", stem)
    return f"{stem or 'upload'}{suffix}"


def upload_display_name(filename: str) -> str:
    basename = unquote(filename).replace("\\", "/").rsplit("/", 1)[-1]
    return re.sub(r"[\x00-\x1f\x7f]", "_", basename)[:200]


def write_upload_manifest(
    batch_dir: Path,
    uploaded: list[dict[str, object]],
) -> None:
    manifest = {
        "version": 1,
        "files": {
            str(item["storedName"]): {
                "name": item["name"],
                "mime": item["mime"],
                "size": item["size"],
            }
            for item in uploaded
        },
    }
    destination = batch_dir / UPLOAD_MANIFEST_NAME
    descriptor = os.open(
        destination,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        0o600,
    )
    with os.fdopen(descriptor, "w", encoding="utf-8") as output:
        json.dump(manifest, output, ensure_ascii=False, separators=(",", ":"))


def resolve_uploaded_file(
    raw_path: str,
    storage_root: Path,
    visible_root: Path,
) -> Path | None:
    if not raw_path or "\0" in raw_path:
        raise web.HTTPBadRequest(text="An attachment path is required")
    requested = Path(raw_path)
    if not requested.is_absolute():
        raise web.HTTPBadRequest(text="Attachment paths must be absolute")
    if raw_path != os.path.normpath(raw_path):
        raise web.HTTPBadRequest(text="Attachment paths must be normalized")
    try:
        relative = requested.relative_to(visible_root)
    except ValueError:
        return None
    if (
        len(relative.parts) != 2
        or not UPLOAD_BATCH_PATTERN.fullmatch(relative.parts[0])
        or not UPLOAD_FILE_PATTERN.fullmatch(relative.parts[1])
    ):
        raise web.HTTPNotFound(text="Attachment not found")

    try:
        resolved_root = storage_root.resolve(strict=True)
        resolved = (storage_root / relative).resolve(strict=True)
        resolved.relative_to(resolved_root)
    except (FileNotFoundError, NotADirectoryError, ValueError):
        raise web.HTTPNotFound(text="Attachment not found") from None
    except OSError as exc:
        raise web.HTTPBadRequest(text="Invalid attachment path") from exc
    try:
        metadata = resolved.stat()
    except OSError as exc:
        raise web.HTTPNotFound(text="Attachment not found") from exc
    if not stat.S_ISREG(metadata.st_mode):
        raise web.HTTPNotFound(text="Attachment not found")
    return resolved


def upload_manifest_entry(path: Path) -> dict[str, object]:
    manifest_path = path.parent / UPLOAD_MANIFEST_NAME
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (FileNotFoundError, OSError, UnicodeError, json.JSONDecodeError):
        return {}
    files = manifest.get("files") if isinstance(manifest, dict) else None
    entry = files.get(path.name) if isinstance(files, dict) else None
    return entry if isinstance(entry, dict) else {}


def stored_upload_display_name(path: Path) -> str:
    return re.sub(r"^[0-9a-f]{12}-", "", path.name, count=1) or "attachment"


def image_mime(header: bytes) -> str | None:
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if header.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if len(header) >= 12 and header.startswith(b"RIFF") and header[8:12] == b"WEBP":
        return "image/webp"
    return None


class UploadRejected(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status


async def security_headers(request: web.Request, response: web.StreamResponse) -> None:
    cache_control = "no-store"
    if request.path.startswith("/static/") and response.status in {200, 206, 304}:
        # Only content-addressed public UI files may be reused across releases.
        fingerprinted = re.fullmatch(
            r"/static/vendor/(?:[\w-]+-[0-9a-f]{16}\.(?:js|css)|fonts/[\w-]+-[A-Z0-9]{8}\.(?:woff2?|ttf))",
            request.path,
        )
        cache_control = "public, max-age=31536000, immutable" if fingerprinted else "no-cache"
    if request.path == "/" or request.path.startswith("/static/"):
        # Include this on identity and 304 responses as well as compressed ones.
        response.headers["Vary"] = "Accept-Encoding"
    response.headers.update(
        {
            "Cache-Control": cache_control,
            "Content-Security-Policy": (
                "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; "
                "style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; "
                "frame-ancestors 'none'; form-action 'self'"
            ),
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
        }
    )


async def index(_: web.Request) -> web.FileResponse:
    built = STATIC / "vendor" / "index.html"
    return web.FileResponse(built if built.is_file() else STATIC / "index.html")


async def pwa_manifest(_: web.Request) -> web.FileResponse:
    return web.FileResponse(
        STATIC / "manifest.webmanifest",
        headers={"Content-Type": "application/manifest+json"},
    )


async def service_worker(_: web.Request) -> web.FileResponse:
    return web.FileResponse(
        STATIC / "service-worker.js",
        headers={
            "Content-Type": "text/javascript; charset=utf-8",
            "Service-Worker-Allowed": "/",
        },
    )


async def app_config(_: web.Request) -> web.Response:
    max_bytes, max_total_bytes, max_files = upload_limits()
    return web.json_response(
        {
            "defaultCwd": env("CODEX_DEFAULT_CWD", "/workspaces"),
            "workspaceRoot": str(workspace_root()),
            "chatDefaults": chat_defaults(),
            "showToolActivity": env_bool("CODEX_WEB_SHOW_TOOL_ACTIVITY", True),
            "historyChunkBytes": history_chunk_limit(),
            "threadListHttp": True,
            "uploads": {
                "maxBytes": max_bytes,
                "maxFiles": max_files,
                "maxTotalBytes": max_total_bytes,
            },
            "version": APP_VERSION,
        }
    )


async def upload_files(request: web.Request) -> web.Response:
    if not request.content_type.startswith("multipart/"):
        raise web.HTTPUnsupportedMediaType(text="Expected multipart form data")

    max_bytes, max_total_bytes, max_files = upload_limits()
    storage_root, visible_root = upload_roots()
    batch_id = uuid.uuid4().hex
    batch_dir = storage_root / batch_id
    batch_dir.mkdir(mode=0o700)
    uploaded: list[dict[str, object]] = []
    total_bytes = 0

    try:
        reader = await request.multipart()
        while part := await reader.next():
            if part.name != "files" or not part.filename:
                continue
            if len(uploaded) >= max_files:
                raise UploadRejected(413, f"At most {max_files} files are allowed")

            display_name = upload_display_name(part.filename)
            stored_name = f"{uuid.uuid4().hex[:12]}-{safe_upload_name(part.filename)}"
            destination = batch_dir / stored_name
            size = 0
            header = bytearray()
            descriptor = os.open(
                destination,
                os.O_WRONLY | os.O_CREAT | os.O_EXCL,
                0o600,
            )
            with os.fdopen(descriptor, "wb") as output:
                while chunk := await part.read_chunk(64 * 1024):
                    size += len(chunk)
                    total_bytes += len(chunk)
                    if size > max_bytes:
                        raise UploadRejected(
                            413,
                            f"{display_name or 'File'} exceeds the per-file limit",
                        )
                    if total_bytes > max_total_bytes:
                        raise UploadRejected(413, "Upload request is too large")
                    if len(header) < 16:
                        header.extend(chunk[: 16 - len(header)])
                    output.write(chunk)

            mime = image_mime(bytes(header))
            uploaded.append(
                {
                    "image": mime is not None,
                    "mime": mime
                    or part.headers.get("Content-Type", "application/octet-stream"),
                    "name": display_name or stored_name,
                    "path": str(visible_root / batch_id / stored_name),
                    "size": size,
                    "storedName": stored_name,
                }
            )
        if uploaded:
            write_upload_manifest(batch_dir, uploaded)
    except UploadRejected as exc:
        shutil.rmtree(batch_dir)
        return web.json_response({"error": str(exc)}, status=exc.status)
    except BaseException:
        shutil.rmtree(batch_dir)
        raise

    if not uploaded:
        batch_dir.rmdir()
        raise web.HTTPBadRequest(text="No files were uploaded")
    return web.json_response({"files": uploaded}, status=201)


async def workspace_file(request: web.Request) -> web.FileResponse:
    try:
        root = workspace_root()
    except RuntimeError as exc:
        raise web.HTTPServiceUnavailable(text=str(exc)) from exc

    path = resolve_workspace_file(request.query.get("path", ""), root)
    force_download = request.query.get("download", "").lower() in {
        "1",
        "true",
        "yes",
    }
    disposition = workspace_file_disposition(path, force_download)
    mime, encoding = mimetypes.guess_type(path.name)
    headers = {
        "Content-Disposition": content_disposition_header(
            disposition,
            filename=path.name,
        ),
    }
    if mime:
        headers["Content-Type"] = (
            f"{mime}; charset=utf-8"
            if disposition == "inline" and mime.startswith("text/")
            else mime
        )
    if encoding:
        headers["Content-Encoding"] = encoding
    return web.FileResponse(
        path,
        headers=headers,
    )


async def attachment_file(request: web.Request) -> web.FileResponse:
    raw_path = request.query.get("path", "")
    try:
        storage_root, visible_root = upload_roots()
        path = resolve_uploaded_file(raw_path, storage_root, visible_root)
    except RuntimeError as exc:
        raise web.HTTPServiceUnavailable(text=str(exc)) from exc

    manifest_entry: dict[str, object] = {}
    if path is not None:
        manifest_entry = upload_manifest_entry(path)
        fallback_name = stored_upload_display_name(path)
    else:
        try:
            root = workspace_root()
        except RuntimeError as exc:
            raise web.HTTPServiceUnavailable(text=str(exc)) from exc
        path = resolve_workspace_file(raw_path, root)
        fallback_name = path.name

    manifest_name = manifest_entry.get("name")
    requested_name = upload_display_name(request.query.get("name", ""))
    filename = (
        manifest_name
        if isinstance(manifest_name, str) and manifest_name
        else requested_name or fallback_name
    )
    preview = request.query.get("preview", "").lower() in {
        "1",
        "true",
        "yes",
    }
    if preview:
        try:
            with path.open("rb") as source:
                mime = image_mime(source.read(16))
        except OSError as exc:
            raise web.HTTPNotFound(text="Attachment not found") from exc
        if mime is None:
            raise web.HTTPUnsupportedMediaType(text="Attachment is not an image")
        disposition = "inline"
    else:
        mime, _ = mimetypes.guess_type(filename)
        disposition = "attachment"
    headers = {
        "Content-Disposition": content_disposition_header(
            disposition,
            filename=filename,
        ),
    }
    if mime:
        headers["Content-Type"] = mime
    return web.FileResponse(path, headers=headers)


def host_image_path(raw_path: str) -> str:
    if not raw_path or "\0" in raw_path:
        raise web.HTTPBadRequest(text="A host image path is required")
    if raw_path.startswith("//"):
        raise web.HTTPBadRequest(text="Host image paths must be local")

    requested = Path(raw_path)
    if not requested.is_absolute():
        raise web.HTTPBadRequest(text="Host image paths must be absolute")
    if raw_path != os.path.normpath(raw_path):
        raise web.HTTPBadRequest(text="Host image paths must be normalized")
    if requested.suffix.lower() not in HOST_IMAGE_SUFFIXES:
        raise web.HTTPUnsupportedMediaType(text="Unsupported host image type")
    return raw_path


async def host_image(request: web.Request) -> web.Response:
    path = host_image_path(request.query.get("path", ""))
    try:
        async with connect_backend() as (upstream, _):
            await backend_rpc(
                upstream,
                1,
                "initialize",
                {
                    "clientInfo": {
                        "name": "codex_web_host_image",
                        "title": "Codex Web Host Image",
                        "version": APP_VERSION,
                    },
                    "capabilities": {"experimentalApi": True},
                },
            )
            await upstream.send_json({"method": "initialized", "params": {}})
            result = await backend_rpc(upstream, 2, "fs/readFile", {"path": path})
    except BackendRPCError as exc:
        if exc.code == -32601:
            raise web.HTTPNotImplemented(
                text="The Codex app-server does not support host image reads"
            ) from exc
        raise web.HTTPNotFound(text="Host image unavailable") from exc
    except RuntimeError as exc:
        raise web.HTTPServiceUnavailable(text=str(exc)) from exc
    except TimeoutError as exc:
        raise web.HTTPGatewayTimeout(text="Host image read timed out") from exc
    except (BackendProtocolError, ClientError, OSError) as exc:
        raise web.HTTPBadGateway(text="Could not read the host image") from exc

    if not isinstance(result, dict) or not isinstance(result.get("dataBase64"), str):
        raise web.HTTPBadGateway(text="Codex returned an invalid host image")
    encoded = result["dataBase64"]
    max_encoded_bytes = 4 * ((MAX_HOST_IMAGE_BYTES + 2) // 3)
    if len(encoded) > max_encoded_bytes:
        raise web.HTTPRequestEntityTooLarge(
            max_size=MAX_HOST_IMAGE_BYTES,
            actual_size=(len(encoded) * 3) // 4,
        )
    try:
        data = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise web.HTTPBadGateway(text="Codex returned an invalid host image") from exc
    if len(data) > MAX_HOST_IMAGE_BYTES:
        raise web.HTTPRequestEntityTooLarge(
            max_size=MAX_HOST_IMAGE_BYTES,
            actual_size=len(data),
        )
    mime = image_mime(data[:16])
    if mime is None:
        raise web.HTTPUnsupportedMediaType(text="Unsupported host image type")

    return web.Response(
        body=data,
        content_type=mime,
        headers={
            "Content-Disposition": content_disposition_header(
                "inline",
                filename=Path(path).name,
            ),
        },
    )


def socket_is_ready(path: str) -> bool:
    try:
        return Path(path).is_socket()
    except OSError:
        return False


async def health(_: web.Request) -> web.Response:
    socket_path = env("CODEX_APP_SERVER_SOCKET", "/run/codex/app.sock")
    websocket_url = env("CODEX_APP_SERVER_URL")
    ready = bool(websocket_url) or socket_is_ready(socket_path)
    return web.json_response(
        {
            "ok": ready,
            "backend": "websocket" if websocket_url else "unix",
        },
        status=200 if ready else 503,
    )


@asynccontextmanager
async def connect_backend(
    *, close_timeout: float = 10,
) -> AsyncIterator[tuple[ClientWebSocketResponse, str]]:
    """Own the HTTP session and WebSocket for one backend connection."""
    websocket_url = env("CODEX_APP_SERVER_URL")
    token = env("CODEX_APP_SERVER_TOKEN")
    headers = {"Authorization": f"Bearer {token}"} if token else None
    timeout = ClientTimeout(total=None, connect=10, sock_connect=10)

    if websocket_url:
        if not websocket_url.startswith(("ws://", "wss://")):
            raise RuntimeError("CODEX_APP_SERVER_URL must begin with ws:// or wss://")
        connector = None
        transport = "websocket"
        target = websocket_url
    else:
        socket_path = env("CODEX_APP_SERVER_SOCKET", "/run/codex/app.sock")
        if not socket_is_ready(socket_path):
            raise RuntimeError(f"Codex socket is not ready: {socket_path}")
        connector = UnixConnector(path=socket_path)
        transport = "unix"
        target = "http://codex-app-server/"

    async with ClientSession(connector=connector, timeout=timeout) as session:
        upstream = await session.ws_connect(
            target,
            headers=headers,
            heartbeat=30,
            max_msg_size=backend_message_limit(),
            compress=0,
        )
        try:
            yield upstream, transport
        finally:
            # Bound the whole close, including a blocked write. aiohttp's
            # ws_close timeout only bounds waiting for the peer's reply.
            with suppress(TimeoutError, ClientError, OSError, RuntimeError):
                async with asyncio.timeout(close_timeout):
                    await upstream.close()


async def backend_rpc(
    upstream: ClientWebSocketResponse,
    request_id: int,
    method: str,
    params: dict[str, object],
    timeout_seconds: float = SEARCH_RPC_TIMEOUT_SECONDS,
) -> object:
    await upstream.send_json({"id": request_id, "method": method, "params": params})
    if timeout_seconds <= 0:
        raise TimeoutError
    async with asyncio.timeout(timeout_seconds):
        while True:
            message = await upstream.receive()
            if message.type is WSMsgType.TEXT:
                try:
                    payload = message.json()
                except json.JSONDecodeError as exc:
                    raise BackendProtocolError(
                        "Codex backend returned invalid JSON"
                    ) from exc
                if not isinstance(payload, dict):
                    raise BackendProtocolError(
                        "Codex backend returned an invalid message"
                    )
                if payload.get("id") != request_id or payload.get("method"):
                    continue
                if "error" in payload:
                    error = payload.get("error")
                    if isinstance(error, dict):
                        detail = str(error.get("message") or "Codex request failed")
                        code = error.get("code")
                    else:
                        detail = "Codex request failed"
                        code = None
                    raise BackendRPCError(detail, code)
                return payload.get("result")
            if message.type in {
                WSMsgType.CLOSE,
                WSMsgType.CLOSED,
                WSMsgType.CLOSING,
                WSMsgType.ERROR,
            }:
                raise BackendProtocolError("Codex backend closed the search connection")


def parse_search_date(value: str, field: str) -> date | None:
    if not value:
        return None
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError(f"{field} must use YYYY-MM-DD")
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError(f"{field} must be a valid date") from exc


def parse_search_limit(value: object) -> int:
    if value is None or value == "":
        return DEFAULT_SEARCH_LIMIT
    if isinstance(value, bool):
        raise ValueError("limit must be an integer")
    try:
        limit = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError("limit must be an integer") from exc
    if not 1 <= limit <= MAX_SEARCH_LIMIT:
        raise ValueError(f"limit must be between 1 and {MAX_SEARCH_LIMIT}")
    return limit


def parse_search_timezone(value: str) -> ZoneInfo:
    name = value or "UTC"
    if len(name) > 128 or "\0" in name:
        raise ValueError("timezone must be a valid IANA time zone")
    try:
        return ZoneInfo(name)
    except (ValueError, ZoneInfoNotFoundError) as exc:
        raise ValueError("timezone must be a valid IANA time zone") from exc


def numeric_timestamp(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    timestamp = float(value)
    return timestamp if math.isfinite(timestamp) else None


def iso_timestamp(timestamp: float) -> str:
    return (
        datetime.fromtimestamp(timestamp, timezone.utc)
        .isoformat(timespec="seconds")
        .replace("+00:00", "Z")
    )


def unicode_casefold_match(text: str, query: str) -> tuple[int, int] | None:
    folded_query = query.casefold()
    folded_start = text.casefold().find(folded_query)
    if folded_start < 0:
        return None

    folded_end = folded_start + len(folded_query)
    original_start: int | None = None
    folded_offset = 0
    for index, character in enumerate(text):
        next_offset = folded_offset + len(character.casefold())
        if original_start is None and next_offset > folded_start:
            original_start = index
        if original_start is not None and next_offset >= folded_end:
            return original_start, index + 1
        folded_offset = next_offset
    return None


def matched_excerpt(
    text: str,
    match_start: int,
    match_end: int,
    max_chars: int,
) -> tuple[str, bool]:
    if len(text) <= max_chars:
        return text, False

    match_length = match_end - match_start
    if match_length >= max_chars:
        start = match_start
        end = min(len(text), start + max_chars)
    else:
        context = max_chars - match_length
        before = min(match_start, context // 2)
        after = min(len(text) - match_end, context - before)
        before = min(match_start, context - after)
        start = match_start - before
        end = match_end + after
    prefix = "…" if start else ""
    suffix = "…" if end < len(text) else ""
    excerpt = f"{prefix}{text[start:end]}{suffix}"
    if len(excerpt) > max_chars + 2:
        excerpt = excerpt[: max_chars + 1] + "…"
    return excerpt, True


def user_message_text(item: dict[str, object]) -> str:
    content = item.get("content")
    if not isinstance(content, list):
        return ""
    parts: list[str] = []
    for part in content:
        if (
            isinstance(part, dict)
            and part.get("type") == "text"
            and isinstance(part.get("text"), str)
        ):
            parts.append(part["text"])
    return "\n".join(filter(None, parts))


def thread_title(thread: dict[str, object]) -> str:
    for key in ("name", "preview"):
        value = thread.get(key)
        if isinstance(value, str) and value.strip():
            title = value.strip()
            return title if len(title) <= 200 else f"{title[:199]}…"
    return "Untitled thread"


def thread_message_matches(
    thread: dict[str, object],
    query: str,
    from_date: date | None,
    to_date: date | None,
    filter_zone: ZoneInfo,
    sequence_start: int,
) -> Iterator[dict[str, object]]:
    thread_id = thread.get("id")
    turns = thread.get("turns")
    if not isinstance(thread_id, str) or not isinstance(turns, list):
        return

    fallback_timestamp = numeric_timestamp(thread.get("createdAt")) or 0.0
    title = thread_title(thread)
    sequence = sequence_start
    for turn in turns:
        if not isinstance(turn, dict):
            continue
        turn_id = turn.get("id")
        if not isinstance(turn_id, str):
            continue
        started_at = numeric_timestamp(turn.get("startedAt"))
        completed_at = numeric_timestamp(turn.get("completedAt"))
        items = turn.get("items")
        if not isinstance(items, list):
            continue

        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get("id"), str):
                continue
            item_type = item.get("type")
            if item_type == "userMessage":
                role = "user"
                text = user_message_text(item)
                timestamp = started_at
            elif item_type == "agentMessage" and isinstance(item.get("text"), str):
                role = "assistant"
                text = item["text"]
                timestamp = completed_at if completed_at is not None else started_at
            else:
                continue

            match = unicode_casefold_match(text, query)
            if match is None:
                continue
            if timestamp is None and (from_date is not None or to_date is not None):
                continue
            # App-server exposes timestamps on turns, not individual items. Keep the
            # source explicit so clients do not present this as an exact message time.
            timestamp_source = "turn" if timestamp is not None else "thread"
            timestamp = timestamp if timestamp is not None else fallback_timestamp
            try:
                message_date = (
                    datetime.fromtimestamp(timestamp, timezone.utc)
                    .astimezone(filter_zone)
                    .date()
                )
                formatted_timestamp = iso_timestamp(timestamp)
            except (OSError, OverflowError, ValueError):
                continue
            if from_date is not None and message_date < from_date:
                continue
            if to_date is not None and message_date > to_date:
                continue

            snippet, _ = matched_excerpt(
                text,
                match[0],
                match[1],
                MAX_SEARCH_SNIPPET_CHARS,
            )
            item_id = item["id"]
            yield {
                "threadId": thread_id,
                "turnId": turn_id,
                "itemId": item_id,
                "messageId": item_id,
                "threadTitle": title,
                "title": title,
                "role": role,
                "snippet": snippet,
                "matchedText": text[match[0] : match[1]],
                "timestamp": formatted_timestamp,
                "createdAt": formatted_timestamp,
                "timestampSource": timestamp_source,
                "dateSource": timestamp_source,
                "_timestamp": timestamp,
                "_sequence": sequence,
            }
            sequence += 1


def search_match_order(match: dict[str, object], sort_direction: str) -> tuple:
    timestamp = match["_timestamp"]
    return (
        -timestamp if sort_direction == "desc" else timestamp,
        match["_sequence"],
    )


def trim_search_matches(
    matches: list[dict[str, object]],
    sort_direction: str,
    limit: int,
) -> None:
    matches.sort(key=lambda match: search_match_order(match, sort_direction))
    del matches[limit:]


async def list_search_threads(rpc) -> list[dict[str, object]]:
    threads: list[dict[str, object]] = []
    thread_ids: set[str] = set()
    cursor: str | None = None
    seen_cursors: set[str] = set()
    while True:
        params: dict[str, object] = {
            "archived": False,
            "limit": SEARCH_THREAD_PAGE_SIZE,
            "sourceKinds": CHAT_SOURCE_KINDS,
            "sortKey": "created_at",
            "sortDirection": "desc",
        }
        if cursor is not None:
            params["cursor"] = cursor
        response = await rpc("thread/list", params)
        if not isinstance(response, dict) or not isinstance(response.get("data"), list):
            raise BackendProtocolError("Codex backend returned an invalid thread list")
        for thread in response["data"]:
            if not isinstance(thread, dict):
                continue
            thread_id = thread.get("id")
            if isinstance(thread_id, str) and thread_id not in thread_ids:
                thread_ids.add(thread_id)
                threads.append(thread)

        next_cursor = response.get("nextCursor")
        if next_cursor is None:
            break
        if not isinstance(next_cursor, str) or not next_cursor:
            raise BackendProtocolError(
                "Codex backend returned an invalid search cursor"
            )
        if next_cursor in seen_cursors:
            raise BackendProtocolError("Codex backend repeated a search cursor")
        seen_cursors.add(next_cursor)
        cursor = next_cursor
    return threads


async def search_backend_history(
    query: str,
    sort_direction: str,
    from_date: date | None,
    to_date: date | None,
    filter_zone: ZoneInfo,
    limit: int,
    on_progress: Callable[[dict[str, object]], Awaitable[None]] | None = None,
) -> tuple[list[dict[str, object]], int, int, bool]:
    loop = asyncio.get_running_loop()
    deadline = loop.time() + SEARCH_TIMEOUT_SECONDS
    connections = AsyncExitStack()
    upstream = None
    next_request_id = 0

    async def rpc(method: str, params: dict[str, object]) -> object:
        nonlocal next_request_id
        if upstream is None:
            raise BackendProtocolError("Codex backend search connection is unavailable")
        remaining = deadline - loop.time()
        if remaining <= 0:
            raise TimeoutError
        next_request_id += 1
        return await backend_rpc(
            upstream,
            next_request_id,
            method,
            params,
            min(SEARCH_RPC_TIMEOUT_SECONDS, remaining),
        )

    async def connect_search_backend() -> None:
        nonlocal upstream, next_request_id
        await connections.aclose()
        upstream = None
        remaining = deadline - loop.time()
        if remaining <= 0:
            raise TimeoutError
        async with asyncio.timeout(remaining):
            upstream, _ = await connections.enter_async_context(
                connect_backend(close_timeout=1)
            )
        next_request_id = 0
        await rpc(
            "initialize",
            {
                "clientInfo": {
                    "name": "codex_web_search",
                    "title": "Codex Web Search",
                    "version": APP_VERSION,
                },
                "capabilities": {"experimentalApi": True},
            },
        )
        await upstream.send_json({"method": "initialized", "params": {}})

    async with connections:
        await connect_search_backend()
        threads = await list_search_threads(rpc)
        thread_ids = [
            summary["id"] for summary in threads if isinstance(summary.get("id"), str)
        ]
        matches: list[dict[str, object]] = []
        matched_count = 0
        skipped_threads = 0
        timed_out = False

        async def report_progress(scanned_threads: int) -> None:
            if on_progress is None:
                return
            # Send bounded, sorted snapshots. Copy rows so serialization never
            # removes the private sort keys still needed by the ongoing scan.
            await on_progress(
                {
                    "results": [
                        {key: value for key, value in match.items() if not key.startswith("_")}
                        for match in matches
                    ],
                    "total": matched_count,
                    "truncated": matched_count > len(matches),
                    "partial": skipped_threads > 0,
                    "skippedThreads": skipped_threads,
                    "scannedThreads": scanned_threads,
                    "totalThreads": len(thread_ids),
                    "done": False,
                }
            )

        for index, thread_id in enumerate(thread_ids):
            await report_progress(index)
            if loop.time() >= deadline:
                skipped_threads += len(thread_ids) - index
                timed_out = True
                break
            try:
                response = await rpc(
                    "thread/read",
                    {"threadId": thread_id, "includeTurns": True},
                )
                if not isinstance(response, dict) or not isinstance(
                    response.get("thread"), dict
                ):
                    raise BackendProtocolError(
                        "Codex backend returned an invalid thread"
                    )
            except BackendRPCError as exc:
                if exc.code == -32601:
                    raise
                skipped_threads += 1
                LOG.warning("could not read thread %s for search: %s", thread_id, exc)
                continue
            except (TimeoutError, BackendProtocolError, ClientError, OSError) as exc:
                skipped_threads += 1
                detail = "timed out" if isinstance(exc, TimeoutError) else str(exc)
                LOG.warning(
                    "could not read thread %s for search: %s", thread_id, detail
                )
                remaining_threads = len(thread_ids) - index - 1
                if loop.time() >= deadline:
                    skipped_threads += remaining_threads
                    timed_out = True
                    break
                if not remaining_threads:
                    continue
                try:
                    await connect_search_backend()
                except TimeoutError:
                    skipped_threads += remaining_threads
                    timed_out = loop.time() >= deadline
                    break
                except (
                    BackendRPCError,
                    BackendProtocolError,
                    ClientError,
                    OSError,
                    RuntimeError,
                ) as reconnect_error:
                    LOG.warning(
                        "could not restore chat history search connection: %s",
                        reconnect_error,
                    )
                    skipped_threads += remaining_threads
                    break
                continue
            # Keep the earliest or latest matching message, according to the
            # requested ordering, so each conversation appears only once.
            match = min(
                thread_message_matches(
                    response["thread"], query, from_date, to_date, filter_zone, 0
                ),
                key=lambda match: search_match_order(match, sort_direction),
                default=None,
            )
            if match is None:
                continue
            match["_sequence"] = matched_count
            matched_count += 1
            matches.append(match)
            trim_search_matches(matches, sort_direction, limit)

        for result in matches:
            result.pop("_timestamp", None)
            result.pop("_sequence", None)
        return matches, matched_count, skipped_threads, timed_out


async def search_chat_history(request: web.Request) -> web.StreamResponse:
    try:
        params = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError):
        return web.json_response(
            {"error": "Expected a JSON search request"}, status=400
        )
    if not isinstance(params, dict):
        return web.json_response(
            {"error": "Search request must be an object"}, status=400
        )

    def string_param(name: str, default: str = "") -> str:
        value = params.get(name, default)
        if value is None:
            return default
        if not isinstance(value, str):
            raise ValueError(f"{name} must be a string")
        return value

    try:
        query = string_param("q").strip()
        sort_value = string_param("sort", "newest").lower()
        from_date = parse_search_date(string_param("from"), "from")
        to_date = parse_search_date(string_param("to"), "to")
        limit = parse_search_limit(params.get("limit", ""))
        filter_zone = parse_search_timezone(string_param("timezone"))
        if from_date is not None and to_date is not None and from_date > to_date:
            raise ValueError("from must not be after to")
    except ValueError as exc:
        return web.json_response({"error": str(exc)}, status=400)

    if not query:
        return web.json_response({"error": "q is required"}, status=400)
    if len(query) > MAX_SEARCH_QUERY_CHARS:
        return web.json_response(
            {"error": f"q must be at most {MAX_SEARCH_QUERY_CHARS} characters"},
            status=400,
        )

    sort_directions = {
        "newest": "desc",
        "oldest": "asc",
        "desc": "desc",
        "asc": "asc",
    }
    if sort_value not in sort_directions:
        return web.json_response({"error": "sort must be newest or oldest"}, status=400)

    stream: web.StreamResponse | None = None
    wants_stream = "application/x-ndjson" in request.headers.get("Accept", "")

    async def send_progress(payload: dict[str, object]) -> None:
        nonlocal stream
        if stream is None:
            stream = web.StreamResponse(
                headers={
                    "Content-Type": "application/x-ndjson; charset=utf-8",
                    "X-Accel-Buffering": "no",
                }
            )
            await stream.prepare(request)
        await stream.write((json.dumps(payload, separators=(",", ":")) + "\n").encode())

    async def finish(payload: dict[str, object], status: int = 200) -> web.StreamResponse:
        if stream is None and (not wants_stream or status != 200):
            return web.json_response(payload, status=status)
        await send_progress({**payload, "done": True})
        await stream.write_eof()
        return stream

    try:
        matches, total, skipped_threads, timed_out = await search_backend_history(
            query,
            sort_directions[sort_value],
            from_date,
            to_date,
            filter_zone,
            limit,
            send_progress if wants_stream else None,
        )
    except TimeoutError:
        return await finish({"error": "Chat history search timed out"}, status=504)
    except ConnectionResetError:
        # A disconnected browser must stop its scan, not trigger backend retries.
        raise
    except RuntimeError as exc:
        LOG.warning("chat history search backend unavailable: %s", exc)
        return await finish({"error": "Codex backend is unavailable"}, status=503)
    except (BackendRPCError, BackendProtocolError, ClientError, OSError) as exc:
        LOG.warning("chat history search failed: %s", exc)
        return await finish({"error": "Could not search chat history"}, status=502)

    return await finish(
        {
            "results": matches,
            "total": total,
            "truncated": total > len(matches),
            "partial": skipped_threads > 0,
            "skippedThreads": skipped_threads,
            "timedOut": timed_out,
            "timezone": filter_zone.key,
        }
    )


async def conversation_list(request: web.Request) -> web.Response:
    try:
        params = await request.json()
        if not isinstance(params, dict):
            raise ValueError
        cursor = params.get("cursor")
        if cursor is not None and (not isinstance(cursor, str) or not cursor or len(cursor) > 16384):
            raise ValueError
    except (ValueError, TypeError):
        return web.json_response({"error": "Invalid conversation list request"}, status=400)
    try:
        async with asyncio.timeout(20), connect_backend(close_timeout=1) as (upstream, _):
            await backend_rpc(upstream, 1, "initialize", {
                "clientInfo": {"name": "codex_web_threads", "version": APP_VERSION},
                "capabilities": {"experimentalApi": True},
            })
            await upstream.send_json({"method": "initialized", "params": {}})
            result = await backend_rpc(upstream, 2, "thread/list", {
                "limit": SIDEBAR_PAGE_SIZE, "sourceKinds": CHAT_SOURCE_KINDS,
                "sortKey": "recency_at", "sortDirection": "desc", "cursor": cursor,
            })
        threads, continuation = history_page(result, cursor)
        if len(threads) > SIDEBAR_PAGE_SIZE:
            raise ValueError("Oversized conversation list")
        summaries = []
        for thread in threads:
            if not isinstance(thread, dict) or not isinstance(thread.get("id"), str) or not thread["id"]:
                raise ValueError("Invalid conversation summary")
            # Preserve fields used by sidebar labels, ordering, activity, pins
            # and model inheritance. Full metadata arrives when a chat opens.
            summaries.append({key: thread[key] for key in (
                "id", "name", "preview", "forkedFromId", "cwd", "model", "ephemeral",
                "recencyAt", "updatedAt", "createdAt", "status",
            ) if key in thread})
    except TimeoutError:
        return web.json_response({"error": "Conversation list timed out. Try again."}, status=504)
    except (BackendRPCError, BackendProtocolError, ClientError, OSError, RuntimeError, ValueError) as exc:
        LOG.warning("conversation list failed: %s", exc)
        return web.json_response({"error": "Could not load conversations. Try again."}, status=502)
    response = web.Response(
        body=json.dumps({"data": summaries, "nextCursor": continuation}, separators=(",", ":")).encode(),
        content_type="application/json", zlib_executor_size=4096,
        headers={"Cache-Control": "no-store", "Vary": "Accept-Encoding"},
    )
    response.enable_compression()
    return response


async def conversation_forks(request: web.Request) -> web.Response:
    try:
        params = await request.json()
        ids = params.get("threadIds") if isinstance(params, dict) else None
        if (not isinstance(ids, list) or not 1 <= len(ids) <= SIDEBAR_PAGE_SIZE
                or not all(valid_thread_id(value) for value in ids)):
            raise ValueError
    except (ValueError, TypeError):
        return web.json_response({"error": "Invalid conversation IDs"}, status=400)

    # List summaries can omit ancestry. Read metadata on one connection and
    # return only the flags, leaving history and sidebar loading independent.
    forks = {}
    try:
        async with asyncio.timeout(20), connect_backend(close_timeout=1) as (upstream, _):
            await backend_rpc(upstream, 1, "initialize", {
                "clientInfo": {"name": "codex_web_forks", "version": APP_VERSION},
                "capabilities": {"experimentalApi": True},
            })
            await upstream.send_json({"method": "initialized", "params": {}})
            for request_id, thread_id in enumerate(dict.fromkeys(ids), start=2):
                try:
                    result = await backend_rpc(upstream, request_id, "thread/read", {
                        "threadId": thread_id, "includeTurns": False,
                    }, timeout_seconds=3)
                except (BackendRPCError, TimeoutError):
                    continue  # One unavailable thread must not hide the other forks.
                thread = result.get("thread") if isinstance(result, dict) else None
                if isinstance(thread, dict) and thread.get("id") == thread_id and "forkedFromId" in thread:
                    parent = thread["forkedFromId"]
                    if parent is None or valid_thread_id(parent):
                        forks[thread_id] = parent is not None
    except (TimeoutError, BackendRPCError, BackendProtocolError, ClientError, OSError, RuntimeError) as exc:
        LOG.warning("conversation fork metadata unavailable: %s", exc)
    # An omitted ID is unknown. Keep successful reads if the connection failed.
    return web.json_response(forks, headers={"Cache-Control": "no-store"})


async def conversation_history(request: web.Request) -> web.Response:
    try:
        params = await request.json()
        if not isinstance(params, dict):
            raise ValueError
        thread_id = params.get("threadId")
        cursor = params.get("cursor", "")
        if not isinstance(thread_id, str) or not thread_id or not isinstance(cursor, str):
            raise ValueError
        position = decode_cursor(cursor, thread_id)
    except (ValueError, TypeError):
        return web.json_response({"error": "Invalid history request"}, status=400)

    try:
        async with asyncio.timeout(60), connect_backend(close_timeout=1) as (upstream, _):
            request_id = 0

            async def rpc(method, arguments):
                nonlocal request_id
                request_id += 1
                return await backend_rpc(upstream, request_id, method, arguments)

            await rpc("initialize", {
                "clientInfo": {"name": "codex_web_history", "version": APP_VERSION},
                "capabilities": {"experimentalApi": True},
            })
            await upstream.send_json({"method": "initialized", "params": {}})
            body, continuation, reset = await read_history_chunk(
                rpc, position, history_chunk_limit(),
            )
    except TimeoutError:
        return web.json_response({"error": "History download timed out. Try again."}, status=504)
    except (BackendRPCError, BackendProtocolError, ClientError, OSError, RuntimeError, ValueError) as exc:
        LOG.warning("conversation history download failed: %s", exc)
        return web.json_response({
            "error": "Could not load history. The Codex backend must support thread/turns/list and thread/items/list.",
        }, status=502)
    response = web.Response(body=body, content_type="application/x-ndjson", zlib_executor_size=4096, headers={
        "Cache-Control": "no-store",
        "Vary": "Accept-Encoding",
        "X-Codex-History-Cursor": continuation,
        "X-Codex-History-Reset": "1" if reset else "0",
    })
    # The byte budget still bounds decoded history. Compress only on the wire,
    # with larger chunks offloaded so other websocket clients remain responsive.
    response.enable_compression()
    return response


async def conversation_questions(request: web.Request) -> web.Response:
    try:
        params = await request.json()
        thread_id = params.get("threadId") if isinstance(params, dict) else None
        if not isinstance(thread_id, str) or not thread_id:
            raise ValueError
    except (ValueError, TypeError):
        return web.json_response({"error": "Invalid question status request"}, status=400)
    try:
        async with asyncio.timeout(15), connect_backend(close_timeout=1) as (upstream, _):
            request_id = 0

            async def rpc(method, arguments):
                nonlocal request_id
                request_id += 1
                return await backend_rpc(upstream, request_id, method, arguments)

            await rpc("initialize", {
                "clientInfo": {"name": "codex_web_questions", "version": APP_VERSION},
                "capabilities": {"experimentalApi": True},
            })
            await upstream.send_json({"method": "initialized", "params": {}})
            result = await read_pending_questions(rpc, thread_id)
    except TimeoutError:
        return web.json_response({"error": "Question status timed out"}, status=504)
    except (BackendRPCError, BackendProtocolError, ClientError, OSError, RuntimeError, ValueError) as exc:
        LOG.warning("conversation question status failed: %s", exc)
        return web.json_response({"error": "Could not load question status"}, status=502)
    return web.json_response(result, headers={"Cache-Control": "no-store"})


def proxy_notice(method: str, **params: object) -> str:
    return json.dumps({"method": method, "params": params}, separators=(",", ":"))


def inject_codex_web_instructions(payload: dict[str, object]) -> dict[str, object]:
    if payload.get("method") not in THREAD_INSTRUCTION_METHODS:
        return payload

    params = payload.get("params")
    if not isinstance(params, dict):
        return payload

    existing = params.get("developerInstructions")
    if existing is not None and not isinstance(existing, str):
        return payload

    instructions = "\n\n".join(
        part
        for part in (
            existing.strip() if isinstance(existing, str) else "",
            CODEX_WEB_DEVELOPER_INSTRUCTIONS,
        )
        if part
    )
    rewritten = dict(payload)
    rewritten["params"] = {**params, "developerInstructions": instructions}
    return rewritten


def audit_identifier(value: object) -> str | None:
    if (
        not isinstance(value, str)
        or not value
        or len(value) > MAX_AUDIT_IDENTIFIER_CHARS
    ):
        return None
    return value


def audit_request_id(value: object) -> str | int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    return audit_identifier(value)


def audit_request_key(value: object) -> tuple[str, str | int] | None:
    request_id = audit_request_id(value)
    if request_id is None:
        return None
    return type(request_id).__name__, request_id


def prepare_interrupt_request(
    payload: dict[str, object],
) -> tuple[dict[str, object], dict[str, object] | None]:
    if payload.get("method") != INTERRUPT_METHOD:
        return payload, None

    rewritten = dict(payload)
    metadata = rewritten.pop(INTERRUPT_AUDIT_FIELD, None)
    source = "unattributed_client"
    candidate_source = metadata.get("source") if isinstance(metadata, dict) else None
    if isinstance(candidate_source, str) and candidate_source in INTERRUPT_AUDIT_SOURCES:
        source = candidate_source

    params = payload.get("params")
    if not isinstance(params, dict):
        params = {}
    return rewritten, {
        "requestId": audit_request_id(payload.get("id")),
        "threadId": audit_identifier(params.get("threadId")),
        "turnId": audit_identifier(params.get("turnId")),
        "source": source,
    }


def interrupt_audit_event(
    record: dict[str, object], outcome: str, duration_ms: int | None = None
) -> None:
    event = {
        "timestamp": datetime.now(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z"),
        "event": "turn_interrupt",
        "phase": "received" if outcome == "received" else "completed",
        "outcome": outcome,
        **{key: value for key, value in record.items() if not key.startswith("_")},
    }
    if duration_ms is not None:
        event["durationMs"] = duration_ms
    LOG.info(
        "audit_event=%s",
        json.dumps(event, separators=(",", ":"), sort_keys=True),
    )


def finish_interrupt_audit(record: dict[str, object], outcome: str) -> None:
    started = record.get("_started")
    duration_ms = None
    if isinstance(started, float):
        duration_ms = max(
            0,
            round((asyncio.get_running_loop().time() - started) * 1000),
        )
    interrupt_audit_event(record, outcome, duration_ms)


async def relay_websockets(
    browser: web.WebSocketResponse,
    upstream: ClientWebSocketResponse,
    connection_id: str,
    application: web.Application,
) -> None:
    """Relay until either peer disconnects, then stop both message readers."""

    pending_interrupts: dict[tuple[str, str | int], dict[str, object]] = {}

    async def browser_to_backend() -> None:
        async for message in browser:
            if message.type is WSMsgType.TEXT:
                try:
                    payload = message.json()
                except json.JSONDecodeError:
                    await browser.send_str(
                        proxy_notice(
                            "codex-web/error", message="Client sent invalid JSON"
                        )
                    )
                    continue
                if not isinstance(payload, dict):
                    await browser.send_str(
                        proxy_notice(
                            "codex-web/error",
                            message="Client message must be an object",
                        )
                    )
                    continue
                rewritten, interrupt = prepare_interrupt_request(payload)
                if interrupt is not None:
                    interrupt.update(
                        {
                            "auditId": uuid.uuid4().hex,
                            "connectionId": connection_id,
                            "_started": asyncio.get_running_loop().time(),
                        }
                    )
                    interrupt_audit_event(interrupt, "received")
                    request_key = audit_request_key(interrupt["requestId"])
                    if request_key is not None:
                        previous = pending_interrupts.pop(request_key, None)
                        if previous is not None:
                            finish_interrupt_audit(previous, "request_id_reused")
                        pending_interrupts[request_key] = interrupt
                    else:
                        finish_interrupt_audit(interrupt, "invalid_request_id")
                rewritten = inject_codex_web_instructions(rewritten)
                if rewritten is payload:
                    await upstream.send_str(message.data)
                else:
                    await upstream.send_json(rewritten)
            elif message.type in {WSMsgType.CLOSE, WSMsgType.CLOSED, WSMsgType.ERROR}:
                break

    async def backend_to_browser() -> None:
        async for message in upstream:
            if message.type is WSMsgType.TEXT:
                try:
                    payload = message.json()
                except json.JSONDecodeError:
                    payload = None
                if isinstance(payload, dict) and payload.get("method") in {
                    "thread/archived", "thread/deleted",
                }:
                    params = payload.get("params")
                    thread_id = params.get("threadId") if isinstance(params, dict) else None
                    if valid_thread_id(thread_id):
                        try:
                            snapshot = await saved_pins(application, changes={thread_id: False})
                            await broadcast_pins(application, snapshot)
                        except (OSError, sqlite3.Error):
                            LOG.exception("Could not remove pin for archived/deleted conversation")
                if (
                    isinstance(payload, dict)
                    and "method" not in payload
                    and ("result" in payload or "error" in payload)
                ):
                    request_key = audit_request_key(payload.get("id"))
                    interrupt = (
                        pending_interrupts.pop(request_key, None)
                        if request_key is not None
                        else None
                    )
                    if interrupt is not None:
                        finish_interrupt_audit(
                            interrupt,
                            "backend_error" if "error" in payload else "succeeded",
                        )
                await browser.send_str(message.data)
            elif message.type is WSMsgType.BINARY:
                await browser.send_bytes(message.data)
            elif message.type in {WSMsgType.CLOSE, WSMsgType.CLOSED, WSMsgType.ERROR}:
                break

    tasks = {
        asyncio.create_task(browser_to_backend()),
        asyncio.create_task(backend_to_browser()),
    }
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        for interrupt in pending_interrupts.values():
            finish_interrupt_audit(interrupt, "connection_closed")


async def websocket_proxy(request: web.Request) -> web.WebSocketResponse:
    browser = web.WebSocketResponse(
        heartbeat=30,
        max_msg_size=MAX_MESSAGE_BYTES,
        compress=False,
    )
    await browser.prepare(request)
    request.app[PIN_CLIENTS].add(browser)
    connection_id = uuid.uuid4().hex

    try:
        async with connect_backend() as (upstream, transport):
            await browser.send_str(proxy_notice("codex-web/connected", transport=transport))
            await relay_websockets(browser, upstream, connection_id, request.app)
    except (ClientError, OSError, RuntimeError, TimeoutError) as exc:
        LOG.warning("backend connection failed: %s", exc)
        await browser.send_str(proxy_notice("codex-web/error", message=str(exc)))
        await browser.close(code=1011, message=b"Codex backend unavailable")
    finally:
        request.app[PIN_CLIENTS].discard(browser)
        await browser.close()

    return browser


def create_app() -> web.Application:
    backend_message_limit()
    history_chunk_limit()
    _, max_upload_request_bytes, _ = upload_limits()
    application = web.Application(
        client_max_size=max(MAX_MESSAGE_BYTES, max_upload_request_bytes),
    )
    application.on_response_prepare.append(security_headers)
    application[PIN_STORE] = PinStore(Path(env(
        "CODEX_WEB_STATE_DIR", str(Path(env("CODEX_UPLOAD_DIR", "/uploads")) / ".codex-web"),
    )))
    application[PIN_CLIENTS] = set()
    application.add_routes(
        [
            web.get("/", index),
            web.get("/manifest.webmanifest", pwa_manifest),
            web.get("/service-worker.js", service_worker),
            web.get("/api/config", app_config),
            web.get("/api/pins", pinned_threads),
            web.put("/api/pins", pinned_threads),
            web.post("/api/pins/migrate", pinned_threads),
            web.get("/api/files", workspace_file),
            web.get("/api/attachments", attachment_file),
            web.get("/api/host-images", host_image),
            web.post("/api/search", search_chat_history),
            web.post("/api/history", conversation_history),
            web.post("/api/threads", conversation_list),
            web.post("/api/thread-forks", conversation_forks),
            web.post("/api/thread-questions", conversation_questions),
            web.post("/api/uploads", upload_files),
            web.get("/healthz", health),
            web.get("/ws", websocket_proxy),
            web.static("/static", STATIC, show_index=False, append_version=True),
        ]
    )
    return application


if __name__ == "__main__":
    logging.basicConfig(
        level=env("LOG_LEVEL", "INFO").upper(),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    web.run_app(
        create_app(),
        host=env("HOST", "0.0.0.0"),
        port=int(env("PORT", "8000")),
        access_log=LOG,
        handler_cancellation=True,
    )
