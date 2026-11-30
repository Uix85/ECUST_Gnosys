# 职责：准备 Python 导入路径并启动提供 Vue 页面和 API 的 Server。
"""项目根目录启动入口；应用由 backend/api/server.py 提供。"""

from pathlib import Path  # 注：从 pathlib 引入此处使用的依赖
import sys  # 注：载入 sys 模块

BACKEND_DIR = Path(__file__).resolve().parent / "backend"  # 注：更新「BACKEND_DIR」
sys.path.insert(0, str(BACKEND_DIR))  # 注：调用 sys.path.insert 处理当前步骤

from api.port_cleanup import HOST, PORT, ensure_port_free  # noqa: E402
from api.server import app  # noqa: E402


if __name__ == "__main__":  # 注：只有直接运行本文件时才启动 HTTP 服务
    import uvicorn  # 注：载入 uvicorn 模块

    ensure_port_free()  # 注：调用 ensure_port_free 处理当前步骤
    print(f"Starting server at http://{HOST}:{PORT}")  # 注：调用 print 处理当前步骤
    uvicorn.run(app, host=HOST, port=PORT)  # 注：启动 Uvicorn 并监听指定主机和端口
