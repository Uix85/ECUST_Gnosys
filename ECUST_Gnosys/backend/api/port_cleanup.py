"""启动前检查固定端口；占用时安全报错，不结束其他进程。"""

import os
import socket
import subprocess
import sys


HOST = os.environ.get("GNOSYS_SERVER_HOST", "127.0.0.1")
PORT = int(os.environ.get("GNOSYS_SERVER_PORT", "8123"))


def _windows_listening_pids(output: str, port: int) -> list[int]:
    """从 netstat -ano 输出里提取监听指定端口的 PID（仅 TCP LISTEN）。"""
    pids = []
    for line in output.splitlines():
        parts = line.split()
        if len(parts) < 5 or parts[0].upper() != "TCP":
            continue
        if "LISTEN" not in parts[3].upper():
            continue
        if parts[1].rsplit(":", 1)[-1] != str(port):
            continue
        try:
            pid = int(parts[4])
        except ValueError:
            continue
        if pid > 0 and pid not in pids:
            pids.append(pid)
    return pids


def _listening_pids(port: int) -> list[int]:
    """返回监听指定 TCP 端口的进程 PID；定位失败时返回空列表。"""
    if os.name == "nt":
        try:
            result = subprocess.run(
                ["netstat", "-ano", "-p", "tcp"],
                capture_output=True, text=True, errors="replace", timeout=10, check=False,
            )
        except (OSError, subprocess.TimeoutExpired):
            return []
        return _windows_listening_pids(result.stdout, port)

    # POSIX：优先 lsof，其次 fuser（两者都可能没装）。
    for command in (
        ["lsof", "-nP", f"-tiTCP:{port}", "-sTCP:LISTEN"],
        ["fuser", "-n", "tcp", str(port)],
    ):
        try:
            result = subprocess.run(
                command, capture_output=True, text=True, errors="replace", timeout=10, check=False,
            )
        except (OSError, subprocess.TimeoutExpired):
            continue
        pids = []
        for token in result.stdout.split():
            try:
                pid = int(token)
            except ValueError:
                continue
            if pid > 0 and pid not in pids:
                pids.append(pid)
        if pids:
            return pids
    return []


def _bind_blocked(host: str, port: int) -> bool:
    """netstat/lsof 都定位不到时，用绑定探测兜底。"""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        try:
            sock.bind((host, port))
        except OSError:
            return True
    return False


def ensure_port_free(host: str = HOST, port: int = PORT, timeout: float = 10.0) -> None:
    """Fail safely when a port is occupied; never terminate an unrelated process."""
    del timeout  # Kept in the signature for compatibility with existing callers.
    pids = _listening_pids(port)
    if pids:
        owners = ", ".join(map(str, pids))
        print(f"端口 {port} 已被 PID {owners} 占用；为避免结束其他程序，请关闭占用程序后重试。", file=sys.stderr)
        raise SystemExit(1)
    if _bind_blocked(host, port):
        print(f"端口 {port} 已被占用但无法确认占用进程；请关闭占用程序后重试。", file=sys.stderr)
        raise SystemExit(1)
