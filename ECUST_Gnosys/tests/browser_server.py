# 职责：启动带临时数据和假模型的浏览器与桌面验收 Server。
"""Local browser QA server with deterministic SDK model; only temporary books."""
import os  # 注：载入 os 模块
import sys  # 注：载入 sys 模块
import tempfile  # 注：载入 tempfile 模块
from pathlib import Path  # 注：从 pathlib 引入此处使用的依赖
ROOT=Path(__file__).resolve().parents[1]  # 注：更新「根节点」
sys.path[:0]=[str(ROOT),str(ROOT/'backend'),str(ROOT/'tests')]  # 注：将「sys」传入当前表达式
DATA=tempfile.TemporaryDirectory(prefix='gnosys-browser-')  # 注：更新「数据」
os.environ['GNOSYS_BOOKS_DIR']=str(Path(DATA.name)/'books')  # 注：将「os」传入当前表达式
from db import paths as db_paths, settings as settings_db  # 注：从 db 引入此处使用的依赖
db_paths.SETTINGS_DB=Path(DATA.name)/'settings.db'  # 注：更新「db_paths.SETTINGS_DB」
settings_db.SETTINGS_DB=db_paths.SETTINGS_DB  # 注：更新「settings_db.SETTINGS_DB」
settings_db.save({'AGENT_API_KEY':'offline-test-key'})  # 注：调用 settings_db.save 处理当前步骤
from reader.import_document import import_document  # 注：从 reader.import_document 引入此处使用的依赖
from fake_model import ReadingModel,SOURCE  # 注：从 fake_model 引入此处使用的依赖
import fake_model  # 注：载入 fake_model 模块
source=Path(DATA.name)/'社会关系与实践.txt'  # 注：更新「原文来源」
source.write_text('第一章 社会关系\n第一节 实践\n一、观察\n'+SOURCE+'\n二、交往\n社会关系意味着实践中形成的联系。人们在交往中形成生活秩序。\n第二章 社会秩序\n第一节 实践\n社会关系在重复行动中逐渐稳定。我们由此观察秩序的形成。',encoding='utf-8')  # 注：调用 source.write_text 处理当前步骤
folder=import_document(source,os.environ['GNOSYS_BOOKS_DIR']);fake_model.BOOK_ID=Path(folder).name  # 注：更新「folder」
from server import app  # 注：从 server 引入此处使用的依赖
from server_agent.runs import layer  # 注：从 agent.runs 引入此处使用的依赖
from server_agent.layers import l3_paragraph  # 注：从 agent.layers 引入此处使用的依赖
from server_agent import chat  # 注：从 Server 侧 Agent 包引入此处使用的依赖
model=ReadingModel(delay=float(os.environ.get('GNOSYS_QA_DELAY','.015')))  # 注：更新「模型」
layer.build_model=lambda _:model  # 注：更新「layer.build_model」
l3_paragraph.build_model=lambda _:model  # 注：更新「l3_paragraph.build_model」
chat.build_model=lambda _:model  # 注：更新「chat.build_model」
from fastapi import Body  # 注：从 fastapi 引入此处使用的依赖
@app.post('/__qa/model')  # 注：将下方处理函数注册到指定 HTTP 方法和路径
async def configure_fake_model(body: dict = Body(...)):  # 注：定义处理「configure_fake_model」的入口
 model.approve=body.get('approve',True)  # 注：更新「model.approve」
 model.fail=body.get('fail',False)  # 注：更新「model.fail」
 model.delay=body.get('delay',.015)  # 注：更新「model.delay」
 return {'ok':True,'approve':model.approve}  # 注：将处理结果返回给调用者
print('QA_BOOK='+fake_model.BOOK_ID,flush=True)  # 注：调用 print 处理当前步骤
if __name__=='__main__':  # 注：只有直接运行本文件时才启动 HTTP 服务
 import uvicorn  # 注：载入 uvicorn 模块
 uvicorn.run(app,host='127.0.0.1',port=int(os.environ.get('GNOSYS_QA_PORT', '8137')))  # 注：启动 Uvicorn 并监听指定主机和端口
