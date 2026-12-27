#!/usr/bin/env python3
"""Router web UI forward (Tailscale only) + metadata activity log.

Forwards raw TCP untouched: 100.84.36.126:18080 -> 192.168.1.1:80.
A passive HTTP tap records ONLY metadata per request/response pair:
time, method, path (query string stripped), status, response bytes,
and a coarse event label (login page / login attempt / page / api).
Request/response bodies, headers, cookies, tokens and passwords are
NEVER logged: bodies are counted and discarded by the parser, header
values are never written. The log is JSONL, mode 600, so NovaSwarm
can report what happened on the router UI without seeing secrets.
"""
import json
import os
import select
import socket
import threading
import time
from collections import deque
from datetime import datetime, timezone

def _port(name, default):
    try:
        value = int(os.environ.get(name, default))
    except ValueError:
        raise SystemExit(f"HIBA: {name} nem szám: {os.environ.get(name)!r}")
    if not 1 <= value <= 65535:
        raise SystemExit(f"HIBA: {name} tartományon kívül: {value}")
    return value


LISTEN_HOST = os.environ.get("ROUTER_FORWARD_HOST", "100.84.36.126")
LISTEN_PORT = _port("ROUTER_FORWARD_PORT", "18080")
TARGET_HOST = os.environ.get("ROUTER_HOST", "192.168.1.1")
TARGET_PORT = _port("ROUTER_PORT", "80")
LOG_PATH = os.environ.get(
    "ROUTER_ACTIVITY_LOG",
    os.path.expanduser("~/NovaSwarmNextGenHydrogen/data/router-activity.jsonl"))

_log_lock = threading.Lock()


def log_event(rec):
    try:
        os.makedirs(os.path.dirname(LOG_PATH), exist_ok=True)
        line = json.dumps(rec, ensure_ascii=False) + "\n"
        with _log_lock:
            fd = os.open(LOG_PATH, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
            try:
                # Meglévő, lazább jogú logfájlt is szigorítunk (a mód
                # csak létrehozáskor érvényesül).
                os.fchmod(fd, 0o600)
                os.write(fd, line.encode())
            finally:
                os.close(fd)
    except OSError:
        pass  # logging must never break forwarding


def clean_path(raw):
    """Path only: query/fragment stripped, long token-like segments cut."""
    p = raw.split("?", 1)[0].split("#", 1)[0][:200]
    parts = []
    for seg in p.split("/"):
        # Token-szerű szegmens: hosszú alfanumerikus, %-kódolt vagy
        # kulcs=érték alakú. Korábban csak hex-jellegű szegmens lett
        # kitakarva, a sima session-token a logba került.
        if len(seg) >= 20 and all(c in
                "0123456789abcdefghijklmnopqrstuvwxyz"
                "ABCDEFGHIJKLMNOPQRSTUVWXYZ-_.%=" for c in seg):
            seg = "[redacted]"
        elif "=" in seg and len(seg.split("=", 1)[1]) >= 12:
            seg = seg.split("=", 1)[0] + "=[redacted]"
        parts.append(seg)
    return "/".join(parts) or "/"


def classify(method, path, status):
    low = path.lower()
    if "login" in low or "auth" in low:
        if method in ("POST", "PUT"):
            if status in (200, 201, 204, 301, 302, 303, 307, 308):
                return "login_attempt_ok_or_redirect"
            return "login_attempt_failed"
        return "login_page"
    if "logout" in low:
        return "logout"
    if "/api" in low or "xmo" in low or low.endswith(".json"):
        return "api"
    return "page"


class HttpTap:
    """Incremental HTTP parser: headers parsed, bodies counted+skipped."""

    def __init__(self, is_request):
        self.is_request = is_request
        self.buf = b""
        self.state = "headers"      # headers | body | chunk_size | chunk | trailers
        self.remaining = 0
        self.chunk_remaining = 0
        self.current = None         # dict being built
        self.done = []              # completed messages

    def feed(self, data):
        self.buf += data
        while True:
            if self.state == "headers":
                idx = self.buf.find(b"\r\n\r\n")
                if idx < 0:
                    if len(self.buf) > 65536:
                        self.buf = b""  # give up parsing this stream chunk
                    return
                head, self.buf = self.buf[:idx], self.buf[idx + 4:]
                self._parse_head(head)
            elif self.state == "body":
                take = min(len(self.buf), self.remaining)
                self.buf = self.buf[take:]
                if self.current is not None:
                    self.current["bytes"] += take
                self.remaining -= take
                if self.remaining > 0:
                    return
                self._finish()
            elif self.state == "chunk_size":
                idx = self.buf.find(b"\r\n")
                if idx < 0:
                    return
                line, self.buf = self.buf[:idx], self.buf[idx + 2:]
                try:
                    size = int(line.split(b";")[0].strip() or b"0", 16)
                except ValueError:
                    size = 0
                if size == 0:
                    self.state = "trailers"
                else:
                    self.chunk_remaining = size
                    self.state = "chunk"
            elif self.state == "chunk":
                take = min(len(self.buf), self.chunk_remaining)
                self.buf = self.buf[take:]
                if self.current is not None:
                    self.current["bytes"] += take
                self.chunk_remaining -= take
                if self.chunk_remaining > 0:
                    return
                if len(self.buf) < 2:
                    return
                self.buf = self.buf[2:]  # trailing CRLF
                self.state = "chunk_size"
            elif self.state == "trailers":
                idx = self.buf.find(b"\r\n")
                if idx < 0:
                    return
                line, self.buf = self.buf[:idx], self.buf[idx + 2:]
                if line == b"":
                    self._finish()
            else:
                return

    def _parse_head(self, head):
        lines = head.split(b"\r\n")
        first = lines[0].decode("latin1", "replace")
        headers = {}
        for ln in lines[1:]:
            if b":" in ln:
                k, v = ln.split(b":", 1)
                headers[k.strip().lower().decode("latin1")] = \
                    v.strip().decode("latin1", "replace")
        # Only framing headers are read; no header value is ever logged.
        chunked = "chunked" in headers.get("transfer-encoding", "").lower()
        try:
            length = int(headers.get("content-length", "0") or 0)
        except ValueError:
            length = 0
        if self.is_request:
            parts = first.split(" ")
            method = parts[0][:10] if parts else "?"
            path = clean_path(parts[1]) if len(parts) > 1 else "/"
            self.current = {"method": method, "path": path, "bytes": 0,
                            "at": datetime.now(timezone.utc).isoformat()}
        else:
            parts = first.split(" ")
            try:
                status = int(parts[1]) if len(parts) > 1 else 0
            except ValueError:
                status = 0
            if 100 <= status < 200 and status != 101:
                # Köztes válasz (pl. 100 Continue): nem tartozik hozzá
                # kérés-pár, különben a valódi válasz rossz kéréshez
                # párosulna a logban.
                self.current = None
                self.state = "headers"
                return
            self.current = {"status": status, "bytes": 0}
            if status in (204, 304):
                length, chunked = 0, False
        if chunked:
            self.state = "chunk_size"
        elif length > 0:
            self.remaining = length
            self.state = "body"
        else:
            self._finish()

    def _finish(self):
        if self.current is not None:
            self.done.append(self.current)
            self.current = None
        self.state = "headers"


def handle(client, addr):
    try:
        upstream = socket.create_connection((TARGET_HOST, TARGET_PORT),
                                            timeout=10)
    except OSError:
        client.close()
        return
    client.setblocking(False)
    upstream.setblocking(False)
    req_tap, resp_tap = HttpTap(True), HttpTap(False)
    pending = deque()
    socks = [client, upstream]
    # Kimenő pufferek: nem blokkoló socketre sendall() backpressure-nél
    # BlockingIOError-t dobott és szétszakította a kapcsolatot.
    out = {client: bytearray(), upstream: bytearray()}
    peer = {client: upstream, upstream: client}
    try:
        while True:
            # Olvasást szüneteltetjük, ha a túloldal puffere tele van.
            rlist = [s for s in socks if len(out[peer[s]]) < 4 * 1024 * 1024]
            wlist = [s for s in socks if out[s]]
            r, w, _ = select.select(rlist, wlist, [], 120)
            if not r and not w:
                break
            for s in w:
                sent = s.send(out[s])
                del out[s][:sent]
            for s in r:
                data = s.recv(65536)
                if not data:
                    raise ConnectionError
                out[peer[s]] += data          # raw, untouched
                if s is client:
                    req_tap.feed(data)
                    pending.extend(req_tap.done)
                    req_tap.done = []
                    while len(pending) > 100:  # korlátlan növekedés ellen
                        pending.popleft()
                else:
                    resp_tap.feed(data)
                    for resp in resp_tap.done:
                        req = pending.popleft() if pending else {
                            "method": "?",
                            "path": "/",
                            "at": datetime.now(timezone.utc).isoformat(),
                        }
                        log_event({
                            "at": req["at"],
                            "method": req["method"],
                            "path": req["path"],
                            "status": resp["status"],
                            "responseBytes": resp["bytes"],
                            "event": classify(req["method"], req["path"],
                                              resp["status"]),
                            "source": "router-forward",
                        })
                    resp_tap.done = []
    except (OSError, ConnectionError):
        pass
    finally:
        for s in socks:
            try:
                s.close()
            except OSError:
                pass

def main():
    while True:
        srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            srv.bind((LISTEN_HOST, LISTEN_PORT))
            break
        except OSError as e:
            print(f"bind retry: {e}", flush=True)
            srv.close()
            time.sleep(5)
    srv.listen(64)
    print(f"forwarding {LISTEN_HOST}:{LISTEN_PORT} -> "
          f"{TARGET_HOST}:{TARGET_PORT}, activity log: {LOG_PATH}",
          flush=True)
    while True:
        client, addr = srv.accept()
        threading.Thread(target=handle, args=(client, addr),
                         daemon=True).start()


if __name__ == "__main__":
    main()
