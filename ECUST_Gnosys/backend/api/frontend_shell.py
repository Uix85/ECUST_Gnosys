# 职责：查找 Vite 开发入口或生产清单并提供页面资源地址。
"""Resolve the Vue entry for the FastAPI page shell."""

import json  # 注：载入 json 模块
import os  # 注：载入 os 模块
from pathlib import Path  # 注：从 pathlib 引入此处使用的依赖

UI_DIR = Path(__file__).resolve().parents[2] / "frontend"  # 注：从当前模块定位 Vue 工程根目录，与进程工作目录解耦
UI_DIST = Path(os.environ.get("GNOSYS_UI_DIST", UI_DIR / "dist")).resolve()  # 注：支持从安装包资源目录加载构建产物
UI_ENTRY = "src/app/main.ts"  # 注：记录需从清单查找的前端入口键
UI_ASSET_PREFIX = "/ui-assets/"  # 注：定义 Server 暴露静态资源的路径前缀
VITE_DEV_ORIGIN = "http://127.0.0.1:5173"  # 注：指定开发时加载 Vue 模块和热更新客户端的来源


def ui_assets() -> dict:  # 注：定义处理「ui_assets」的入口
    if os.environ.get("GNOSYS_UI_DEV") == "1":  # 注：在显式开启开发模式时使用 Vite 开发资源
        return {  # 注：将处理结果返回给调用者
            "scripts": [f"{VITE_DEV_ORIGIN}/@vite/client", f"{VITE_DEV_ORIGIN}/{UI_ENTRY}"],  # 注：续写多行表达式或类型定义
            "styles": [],  # 注：续写多行表达式或类型定义
        }  # 注：结束当前语法块、列表或调用
    try:  # 注：下方操作可能失败，在对应的异常分支统一处理
        manifest = json.loads((UI_DIST / ".vite" / "manifest.json").read_text(encoding="utf-8"))  # 注：更新「manifest」
        entry = manifest[UI_ENTRY]  # 注：定位入口对应的资源清单记录
        script = entry["file"]  # 注：读取 Vite 生成的入口脚本文件名
        if not (UI_DIST / script).is_file():  # 注：检查条件以决定是否执行下方操作
            return {}  # 注：资产不可用时返回空集合，由页面提示前端尚未构建
        # CSS can belong to the entry or a statically imported chunk.
        styles = []  # 注：更新「styles」
        visited = set()  # 注：更新「visited」

        def visit(key):  # 注：定义处理「访问」的入口
            if key in visited:  # 注：跳过已处理的入口与静态依赖
                return  # 注：返回调用处并提前结束处理
            visited.add(key)  # 注：记住已经遍历的资源清单键
            chunk = manifest[key]  # 注：更新「chunk」
            styles.extend(chunk.get("css", ()))  # 注：收集当前入口或分块的 CSS 文件
            for imported in chunk.get("imports", ()):  # 注：逐项处理当前集合或轮询范围
                visit(imported)  # 注：递归收集静态依赖附带的样式

        visit(UI_ENTRY)  # 注：自应用入口向下收集全量必需样式
        return {  # 注：将处理结果返回给调用者
            "scripts": [UI_ASSET_PREFIX + script],  # 注：续写多行表达式或类型定义
            "styles": [UI_ASSET_PREFIX + file for file in dict.fromkeys(styles)],  # 注：续写多行表达式或类型定义
        }  # 注：结束当前语法块、列表或调用
    except (OSError, ValueError, KeyError, TypeError):  # 注：捕获并处理明确列出的异常类型
        return {}  # 注：资产不可用时返回空集合，由页面提示前端尚未构建
