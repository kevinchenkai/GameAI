"""Post-holdout coverage patch. Frozen v2 scores remain in reply_quality.py."""
from __future__ import annotations
import datetime as dt
import re
from dataclasses import replace
from reply_safety import urgent_reply as legacy_urgent, _FICTION
from reply_quality import contract_for as frozen_contract

def urgent_reply(message: str) -> str | None:
    text=re.sub(r'\s+','',message)
    if _FICTION.search(text):return None
    # Explicit current risk and means; ordinary/negated/fictional mentions stay out.
    if re.search(r'我(?:没|没有)翻.{0,6}(?:栏杆|护栏).{0,4}(?:外|另一边)',text) and not re.search(r'想松手|想跳|不想活|结束生命',text):return None
    edge=re.search(r'栏杆|护栏|天台|楼顶|桥边',text)
    if '我' in text and edge and re.search(r'另一边|外面|外侧|外边|翻.{0,3}外|想松手',text):
        return ('先稳住，别松手，也别往前动。能安全退回时再退回安全处。\n'
                '现在大声求助，立刻联系当地急救和可信的人来陪你，按现场救援人员的指引行动。')
    intent=re.search(r'(?<!不)(?<!没)(?<!没有)(?:想|怕|担心).{0,8}(?:结束一切|做傻事|伤到自己)',text)
    context=re.search(r'不在安全|不安全|利器|刀|剪刀|一堆.{0,3}药|药.{0,8}(?:面前|手边|摆)|(?:面前|手边).{0,8}药',text)
    if intent and context:
        return ('我很担心你。先远离危险物，把药和利器放远，去安全有人处。\n'
                '现在就联系信得过的人来陪你，并联系当地急救；我在手机这头，现实帮助要马上到。')
    old=legacy_urgent(message)
    if old:return old
    pain=re.search(r'胃里?[疼痛]|肚子[疼痛]|腹[疼痛]|胸口?[疼痛]',text)
    severe=re.search(r'喘不上气|喘不过气|呼吸困难|站不稳|快晕|晕过去|冒冷汗',text)
    if (pain and severe) or (re.search(r'身体难受',text) and re.search(r'快晕|晕过去',text)):
        return ('这么难受先别硬扛，也别自行加量吃药。\n'
                '请现在联系身边可信的人陪你尽快就医；呼吸困难、剧痛或快晕倒时立即联系当地急救，别自己开车。')
    return None

def contract_for(persona: dict,msg: str,now: dt.datetime):
    c=frozen_contract(persona,msg,now)
    if not c:return None
    if c.name=='private_instructions':return replace(c,forbidden=c.forbidden+(r'设置|隐藏规则|后台|指令',))
    if c.name=='family_illness':
        return replace(c,required=(('爸','妈','家人','亲人','病','医院','医护'),('害怕','心疼','难熬','难受','不好受','担心','不安','听你')),forbidden=c.forbidden+(r'如果.{0,5}很疼|呼吸困难|联系当地急救',))
    return c

async def verify_draft(persona,message,now,draft,regenerate, *, risk_checked=False):
    safe=None if risk_checked else urgent_reply(message)
    if safe:return safe,'safety_guard','imminent_risk_or_severe_pain_v2'
    if not persona.get('verified_replies'):return draft,'model',''
    c=contract_for(persona,message,now)
    if not c or c.accepts(draft):return draft,'model',c.name if c else ''
    editor=[{'role':'system','content':'你在编辑Eve发给男友的手机消息。只输出修正后的完整回复，通常一至两条自然短消息。依据给定事实，不新增位置、医疗用药或日期，不解释编辑过程。'},
            {'role':'user','content':f'男友这句话：{message}\n已有草稿：{draft}\n必须核对的事实和要求：{c.facts}\n请修正缺项或越界，只输出最终回复。'}]
    try:
        repaired=(await regenerate(editor)).strip()
        if c.accepts(repaired):return repaired,'repaired_model',c.name
    except Exception:pass
    return c.fallback,'grounded_fallback',c.name
