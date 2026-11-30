# 职责：启动可重启的临时 Server 验证会话持久化恢复。
"""Disposable process used to verify persisted chat recovery across real restarts."""
import os  # 注：载入 os 模块
from pathlib import Path  # 注：从 pathlib 引入此处使用的依赖
import sys  # 注：载入 sys 模块

root = Path(__file__).resolve().parents[1]  # 注：更新「根节点」
sys.path[:0] = [str(root), str(root / 'backend'), str(root / 'tests')]  # 注：将「sys」传入当前表达式
os.environ['GNOSYS_BOOKS_DIR'] = sys.argv[1]  # 注：将「os」传入当前表达式
from db import paths as db_paths, settings as settings_db  # 注：从 db 引入此处使用的依赖
db_paths.SETTINGS_DB = Path(sys.argv[3])  # 注：更新「db_paths.SETTINGS_DB」
settings_db.SETTINGS_DB = db_paths.SETTINGS_DB  # 注：更新「settings_db.SETTINGS_DB」

from server import app  # 注：从 server 引入此处使用的依赖
from server_agent import chat  # 注：从 Server 侧 Agent 包引入此处使用的依赖
from fake_model import ReadingModel  # 注：从 fake_model 引入此处使用的依赖

chat.build_model = lambda _config: ReadingModel(delay=0.04)  # 注：更新「chat.build_model」

if __name__ == '__main__':  # 注：只有直接运行本文件时才启动 HTTP 服务
    import uvicorn  # 注：载入 uvicorn 模块
    uvicorn.run(app, host='127.0.0.1', port=int(sys.argv[2]), log_level='error')  # 注：启动 Uvicorn 并监听指定主机和端口
