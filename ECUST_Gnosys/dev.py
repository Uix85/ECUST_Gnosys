# 职责：先启动 Agent 并等待就绪，再启动 Server，退出时回收子进程。
"""Start the application Server and Agent service as separate local processes."""

import os  # 注：载入 os 模块
import secrets  # 注：载入 secrets 模块
import subprocess  # 注：载入 subprocess 模块
import sys  # 注：载入 sys 模块
import time  # 注：载入 time 模块
import urllib.error  # 注：载入 urllib.error 模块
import urllib.request  # 注：载入 urllib.request 模块
from pathlib import Path  # 注：从 pathlib 引入此处使用的依赖
from urllib.parse import urlsplit  # 注：从 urllib.parse 引入此处使用的依赖


ROOT = Path(__file__).resolve().parent  # 注：更新「根节点」
agent_port = os.environ.get("GNOSYS_AGENT_PORT")  # 注：优先从环境变量读取 Agent 服务端口
agent_url = os.environ.get("GNOSYS_AGENT_URL")  # 注：读取可覆盖的 Agent 服务地址
if not agent_port:  # 注：未指定端口时尝试从 Agent 地址提取
    agent_port = str(urlsplit(agent_url).port) if agent_url and urlsplit(agent_url).port else "8124"  # 注：更新「agent_port」
agent_url = (agent_url or f"http://127.0.0.1:{agent_port}").rstrip("/")  # 注：更新「agent_url」
server_port = os.environ.get("GNOSYS_SERVER_PORT", "8123")  # 注：更新「server_port」
token = os.environ.get("GNOSYS_AGENT_TOKEN") or secrets.token_urlsafe(32)  # 注：更新「令牌」
env = os.environ.copy()  # 注：更新「env」
env.update({  # 注：调用 env.update 处理当前步骤
    "GNOSYS_AGENT_MODE": "http",  # 注：续写多行表达式或类型定义
    "GNOSYS_AGENT_TOKEN": token,  # 注：续写多行表达式或类型定义
    "GNOSYS_AGENT_URL": agent_url,  # 注：续写多行表达式或类型定义
    "GNOSYS_AGENT_PORT": agent_port,  # 注：续写多行表达式或类型定义
    "GNOSYS_SERVER_URL": os.environ.get("GNOSYS_SERVER_URL", f"http://127.0.0.1:{server_port}"),  # 注：续写多行表达式或类型定义
})  # 注：结束当前语法块、列表或调用

processes = []  # 注：跟踪当前启动器拥有的子进程，退出时统一收回
try:  # 注：下方操作可能失败，在对应的异常分支统一处理
    agent = subprocess.Popen([sys.executable, "agent_service.py"], cwd=ROOT, env=env)  # 注：按当前 Python 环境、工作目录和环境变量启动子进程
    processes.append(agent)  # 注：登记 Agent 子进程，便于退出时清理
    for _ in range(100):  # 注：逐项处理当前集合或轮询范围
        if agent.poll() is not None:  # 注：检查条件以决定是否执行下方操作
            raise RuntimeError("Agent service exited before becoming ready")  # 注：用异常状态结束当前处理
        try:  # 注：下方操作可能失败，在对应的异常分支统一处理
            with urllib.request.urlopen(agent_url + "/health", timeout=0.5) as response:  # 注：在当前作用域内管理该资源的打开和关闭
                if response.status == 200:  # 注：检查条件以决定是否执行下方操作
                    break  # 注：满足就绪条件后结束轮询
        except (OSError, urllib.error.URLError):  # 注：捕获并处理明确列出的异常类型
            time.sleep(0.1)  # 注：调用 time.sleep 处理当前步骤
    else:  # 注：走未命中前述条件或未提前跳出循环的路径
        raise RuntimeError(f"Agent service did not become ready at {agent_url}")  # 注：用异常状态结束当前处理

    server = subprocess.Popen([sys.executable, "server.py"], cwd=ROOT, env=env)  # 注：按当前 Python 环境、工作目录和环境变量启动子进程
    processes.append(server)  # 注：登记 Server 子进程，便于退出时清理
    raise SystemExit(server.wait())  # 注：以 Server 的最终退出状态结束启动器
except KeyboardInterrupt:  # 注：捕获并处理明确列出的异常类型
    pass  # 注：该分支无需额外处理，继续后续收尾
finally:  # 注：退出前统一执行资源清理
    for process in reversed(processes):  # 注：逐项处理当前集合或轮询范围
        if process.poll() is None:  # 注：检查条件以决定是否执行下方操作
            process.terminate()  # 注：调用 process.terminate 处理当前步骤
    for process in reversed(processes):  # 注：逐项处理当前集合或轮询范围
        try:  # 注：下方操作可能失败，在对应的异常分支统一处理
            process.wait(timeout=5)  # 注：调用 process.wait 处理当前步骤
        except subprocess.TimeoutExpired:  # 注：捕获并处理明确列出的异常类型
            process.kill()  # 注：调用 process.kill 处理当前步骤
            process.wait()  # 注：调用 process.wait 处理当前步骤
