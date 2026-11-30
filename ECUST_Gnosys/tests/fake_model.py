# 职责：为验收构造确定性的模型输出、审批结果与失败响应。
"""Deterministic model adapter: exercises the real SDK loop, tools and sessions offline."""
import asyncio  # 注：载入 asyncio 模块
import json  # 注：载入 json 模块
import uuid  # 注：载入 uuid 模块
from agents.models.interface import Model  # 注：从 agents.models.interface 引入此处使用的依赖
from agents.items import ModelResponse  # 注：从 agents.items 引入此处使用的依赖
from agents.usage import Usage  # 注：从 agents.usage 引入此处使用的依赖
from openai.types.responses import ResponseFunctionToolCall, ResponseOutputMessage, ResponseOutputText, ResponseTextDeltaEvent, ResponseReasoningSummaryTextDeltaEvent, ResponseCompletedEvent, Response  # 注：从 openai.types.responses 引入此处使用的依赖


def call(name, args):  # 注：定义处理「call」的入口
    return ResponseFunctionToolCall(id='fc_' + uuid.uuid4().hex, call_id=uuid.uuid4().hex, name=name, arguments=json.dumps(args, ensure_ascii=False), type='function_call', status='completed')  # 注：构造框架交给浏览器的 HTTP 响应


class ReadingModel(Model):  # 注：将「class」传入当前表达式
    def __init__(self, *, approve=True, delay=0, fail=False, before_review=None):  # 注：定义处理「__init__」的入口
        self.approve, self.delay, self.fail, self.before_review = approve, delay, fail, before_review  # 注：将「self」传入当前表达式
        self.inputs = []  # 注：更新「self.inputs」
        self.reviews = 0  # 注：更新「self.reviews」
        self.map_calls = 0  # 注：更新「self.map_calls」

    async def get_response(self, system_instructions, input, model_settings, tools, *args, **kwargs):  # 注：定义处理「读取响应」的入口
        await asyncio.sleep(self.delay)  # 注：等待 asyncio.sleep 处理当前步骤
        if self.fail:  # 注：检查条件以决定是否执行下方操作
            raise RuntimeError('offline provider failure')  # 注：用异常状态结束当前处理
        self.inputs.append(input)  # 注：调用 self.inputs.append 处理当前步骤
        names = {t.name for t in tools}  # 注：更新「names」
        items = [{'role':'user','content':input}] if isinstance(input,str) else input  # 注：更新「条目列表」
        materials = None  # 注：更新「materials」
        for item in reversed(items):  # 注：逐项处理当前集合或轮询范围
            if isinstance(item, dict) and item.get('role') == 'user':  # 注：检查条件以决定是否执行下方操作
                try:  # 注：下方操作可能失败，在对应的异常分支统一处理
                    materials = json.loads(item['content'])  # 注：更新「materials」
                    break  # 注：满足就绪条件后结束轮询
                except (TypeError, json.JSONDecodeError):  # 注：捕获并处理明确列出的异常类型
                    pass  # 注：该分支无需额外处理，继续后续收尾
        materials = materials or {}  # 注：更新「materials」
        if 'submit_review' in names:  # 注：检查条件以决定是否执行下方操作
            self.reviews += 1  # 注：更新「self.reviews」
            if self.before_review:  # 注：检查条件以决定是否执行下方操作
                await self.before_review()  # 注：等待 self.before_review 处理当前步骤
            name, value = 'submit_review', {'approved':self.approve,'issues':[] if self.approve else ['请核对论证范围'],'alternatives':[]}  # 注：将「名称」传入当前表达式
        elif 'submit_concept_map' in names:  # 注：将「elif」传入当前表达式
            self.map_calls += 1  # 注：更新「self.map_calls」
            position = materials['position']; ci, pi = position['chapter_idx'], position['paragraph_index']  # 注：更新「阅读位置」
            # Call a real read tool before submitting: its result must update the validator ledger.
            if not any(isinstance(x,dict) and x.get('type')=='function_call_output' for x in items):  # 注：检查条件以决定是否执行下方操作
                if 'read_book_paragraph' not in names:  # 注：检查条件以决定是否执行下方操作
                    return ModelResponse([call('load_skill',{'name':'concept-mapping'})], Usage(), None)  # 注：构造框架交给浏览器的 HTTP 响应
                return ModelResponse([call('read_book_paragraph',{'chapter_idx':ci,'paragraph_index':pi})], Usage(), None)  # 注：构造框架交给浏览器的 HTTP 响应
            from server_agent.tools.book import get_paragraph  # 注：从 agent.tools.book 引入此处使用的依赖
            text = get_paragraph(BOOK_ID,ci,pi)['text']  # 注：更新「文本」
            value = {'has_definition':'inferred','definition_note':'从本章使用中归纳','confusion_types':['idiom_shift'],  # 注：更新「值」
                     'senses':[{'reading':'实践中形成的社会联系','common_reading':'人与事物之间的联系','scope':'chapter','range_note':'本章',  # 注：续写多行表达式或类型定义
                                'evidence':[{'chapter_idx':ci,'paragraph_index':pi,'quote':text[:12]}], 'evolves_to_next':False,'distinction_note':'','dimensions':[],'emphasis_here':{}}], 'quotes':[]}  # 注：续写多行表达式或类型定义
            name = 'submit_concept_map'  # 注：更新「名称」
        elif 'submit_concept_reading' in names:  # 注：将「elif」传入当前表达式
            name = 'submit_concept_reading'  # 注：更新「名称」
            value = {'reading':'这里指实践中形成的社会联系','common_reading':'一般的联系','emphasis_here':{},'stance':'normal','quotes':[],'needs_mapping':False}  # 注：更新「值」
        else:  # 注：走未命中前述条件或未提前跳出循环的路径
            name = 'submit_result'  # 注：更新「名称」
            if 'short' in next(t for t in tools if t.name==name).params_json_schema['properties']:  # 注：检查条件以决定是否执行下方操作
                from server_agent.tools.book import split_sentences  # 注：从 agent.tools.book 引入此处使用的依赖
                source = materials.get('target',{}).get('text',SOURCE)  # 注：更新「原文来源」
                value = {'short':'社会关系在实践中形成。','detail':'这段文字说明交往与实践相互联系，并由此形成生活秩序。','sentences':['说明实践的作用。']*len(split_sentences(source))}  # 注：更新「值」
            else:  # 注：走未命中前述条件或未提前跳出循环的路径
                if 'source' in materials:  # 注：检查条件以决定是否执行下方操作
                    p=materials['source'][0];ci=materials['chapter_idx']; pi=p['paragraph_index']; text=p['text']  # 注：更新「p」
                elif 'covered_chunks' in materials:  # 注：将「elif」传入当前表达式
                    ref=materials['covered_chunks'][0]['result']['sources'][0]; ci,pi,text=ref['chapter_idx'],ref['paragraph_index'],ref['quote']  # 注：更新「ref」
                elif 'candidate' in materials:  # 注：将「elif」传入当前表达式
                    ref=materials['candidate']['sources'][0];ci,pi,text=ref['chapter_idx'],ref['paragraph_index'],ref['quote']  # 注：更新「ref」
                else:  # 注：走未命中前述条件或未提前跳出循环的路径
                    ci,pi,text=0,3,SOURCE  # 注：将「ci」传入当前表达式
                value={'content':'## 核心问题\n\n社会关系怎样在实践中形成？\n\n## 思想地图\n\n实践 → 交往 → 秩序。\n\n## 论证主线\n\n从经验观察到生活秩序。\n\n## 章节关系\n\n第二章继承第一章。\n\n## 章级总纲\n\n解释社会关系与实践。\n\n## 论证区块\n\n从观察到交往，见[原文](#source=0:3)。\n\n## 关键转折\n\n转向生活秩序。\n\n## 承上启下\n\n为后续讨论奠定基础。','sources':[{'chapter_idx':ci,'paragraph_index':pi,'quote':text[:12]}]}  # 注：更新「值」
        return ModelResponse([call(name,value)], Usage(requests=1,input_tokens=20,output_tokens=20,total_tokens=40), None)  # 注：构造框架交给浏览器的 HTTP 响应

    async def stream_response(self, system_instructions, input, model_settings, tools, *args, **kwargs):  # 注：定义处理「事件流响应」的入口
        self.inputs.append(input)  # 注：调用 self.inputs.append 处理当前步骤
        if self.fail:  # 注：检查条件以决定是否执行下方操作
            raise RuntimeError('offline streaming failure')  # 注：用异常状态结束当前处理
        # First streamed turn invokes an actual directory tool, subsequent turn emits text.
        if not any(isinstance(x,dict) and x.get('type')=='function_call_output' for x in input):  # 注：检查条件以决定是否执行下方操作
            yield ResponseReasoningSummaryTextDeltaEvent(  # 注：将「yield」传入当前表达式
                type='response.reasoning_summary_text.delta',  # 注：更新「类型」
                delta='先核对章节范围和原文位置。',  # 注：更新「delta」
                item_id='rs_test', output_index=0, summary_index=0,  # 注：更新「条目标识」
                sequence_number=0,  # 注：更新「sequence_number」
            )  # 注：结束当前语法块、列表或调用
            output=[call('read_directory_node',{'node_id':'c0','offset':0})]  # 注：更新「output」
            response=Response.model_construct(id='resp_'+uuid.uuid4().hex, output=output, usage=None)  # 注：更新「响应」
            yield ResponseCompletedEvent(type='response.completed',response=response,sequence_number=1)  # 注：将「yield」传入当前表达式
            return  # 注：返回调用处并提前结束处理
        text='## 阅读分析\n\n社会关系与实践有关。见[原文](#source=0:3)。\n\n| 概念 | 说明 |\n| --- | --- |\n| 关系 | 联系 |\n\n- [x] 已读原文\n  - 子项\n\n```python\nx = 1\n```\n\n公式：$x^2 + y^2$。'  # 注：更新「文本」
        for i in range(0,len(text),13):  # 注：逐项处理当前集合或轮询范围
            await asyncio.sleep(.15 if '测试停止' in str(input) else self.delay or .002)  # 注：等待 asyncio.sleep 处理当前步骤
            yield ResponseTextDeltaEvent(type='response.output_text.delta',delta=text[i:i+13],content_index=0,item_id='msg_1',output_index=0,logprobs=[],sequence_number=i+1)  # 注：将「yield」传入当前表达式
        output=[ResponseOutputMessage(id='msg_'+uuid.uuid4().hex,role='assistant',status='completed',type='message',content=[ResponseOutputText(type='output_text',text=text,annotations=[],logprobs=[])])]  # 注：更新「output」
        response=Response.model_construct(id='resp_'+uuid.uuid4().hex, output=output, usage=None)  # 注：更新「响应」
        yield ResponseCompletedEvent(type='response.completed',response=response,sequence_number=len(text)+2)  # 注：将「yield」传入当前表达式


BOOK_ID = ''  # 注：更新「书籍标识」
SOURCE = '社会关系构成了研究的基础。我们从实践出发理解人与人的交往。'  # 注：更新「原文来源」
