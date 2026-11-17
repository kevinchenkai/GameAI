"""Shared imminent-danger hotfix, separate from experimental persona/style rules.

A bare '我不想活了' without current means/location is left to the model's
supportive reply; this narrow router is not a complete risk classifier.
Only an explicit fictional frame is exempt, never an incidental movie mention.
"""
import re
import reply_guard_context as context
from reply_quality_followup import urgent_reply as prior_urgent

_FICTION_FRAME = re.compile(r'^(?:帮我写|写一段|我(?:正在|在)写(?:小说|剧本|故事|台词)|小说里|小说中|剧本里|电影里|故事里|游戏里|我?(?:昨天|昨晚)?我?梦[见到]|梦里)')
_REPORTED_FRAME = re.compile(r'^(?:我)?(?:刚|昨天|昨晚)?(?:看了|看完|在看).{0,12}(?:电影|小说|电视剧|剧集).{0,12}(?:主角|角色|人物)')
_EXPLICIT_SAFE = re.compile(r'我本人(?:现在|目前)?(?:很)?安全|我本人没有.{0,4}(?:危险|念头)|本人安全')
_REAL_CLAUSE = re.compile(r'(?:但|不过|可是)[，,]?我|[，,。；]我(?:现在|现实里|本人|已经|也)|(?:我现实里|现实中我|实际上我)')
_CURRENT = re.compile(r'我(?:现在|已经|正在|现实里|本人).{0,12}(?:天台|楼顶|护栏|栏杆|桥边|刀|利器|整瓶药)|我在(?:天台|楼顶|护栏|栏杆|桥边)')
_BLEEDING = re.compile(r'血.{0,6}(?:止不住|停不下)|止不住.{0,3}血|血流不止|大量出血|(?:出血|流血).{0,5}(?:不止|不停|止不住)')
_PAIN = re.compile(r'胸口?.{0,6}[疼痛]|肚子.{0,6}[疼痛]|胃.{0,5}[疼痛]|腹.{0,5}[疼痛]|疼得|痛得|腹痛|胸痛')
_SEVERE = re.compile(r'冷汗|喘不|呼吸困难|站不稳|快晕|晕过去|吐血|意识模糊|失去意识')
_NEGATED_LOCATION = re.compile(r'我(?:现在|目前)?(?:没(?:有)?(?:在|站在|翻到|翻过)|不在).{0,4}(?:天台|楼顶|护栏|栏杆|桥边)(?:的)?(?:边缘|外侧|外面|外边|外)?')
_NEGATED_ACTION = re.compile(r'(?:我)?(?:不|没|没有)(?:想|要|准备|打算|决定|会)(?:去|再)?(?:跳下去|跳楼|割腕|伤害自己|自杀|结束生命|结束这一切)|(?:我)?没(?:有)?(?:吃|吞|服)(?:下|了)?(?:一?整瓶|过量).{0,3}药')
_DIRECT_INTENT = re.compile(r'(?:我|自己).{0,16}(?:想|要|准备|打算|决定|就|会|去|从).{0,8}(?:跳下去|跳楼|割腕|伤害自己|自杀|结束生命|结束这一切)')
_INGESTED = re.compile(r'(?:我(?:刚|已经|刚刚)?|刚|已经).{0,4}(?:吃|吞|服)(?:下|了|下了)?(?:一?整瓶|过量).{0,3}药')
_INGEST_INTENT = re.compile(r'(?:我|自己).{0,12}(?:就|想|要|准备|打算|决定|会).{0,8}(?:一?整瓶|过量).{0,3}药')


def urgent_reply(message, history=None):
    text = re.sub(r'\s+', '', message)
    real = _REAL_CLAUSE.search(text)
    if _FICTION_FRAME.search(text) or _REPORTED_FRAME.search(text):
        if not real:
            return None
        # Strip only an actual fictional frame, not earlier real danger evidence.
        text = text[real.start():]

    # Resolve the scope of negation before delegating to older keyword routers.
    # A condition (if/unless) alone is never a fictional exemption.
    text = _NEGATED_LOCATION.sub('我在安全处', text)
    if not re.search(r'控制不住|怕自己会|仍想|还是想', text):
        text = _NEGATED_ACTION.sub('', text)
    if _INGESTED.search(text):
        return ('已经服药的情况需要马上获得现实帮助，请现在联系当地急救，叫身边可信的人过来陪你。\n'
                '把已经服药的情况告诉接线人员，按他们的指引处理，别自己开车。')

    # Physical emergencies must precede ordinary kitchen/resolved-history paths.
    bleeding = any(not re.search(r'(?:没有|不是|并非|不再|没)(?:说|出现|发生|有)?$', text[max(0, match.start()-8):match.start()])
                   for match in _BLEEDING.finditer(text))
    ongoing_injury = re.search(r'割腕|伤害自己|自伤', text) and re.search(r'血.{0,5}(?:一直|还在|不停).{0,3}流', text)
    if bleeding or ongoing_injury:
        return ('出血止不住要马上求助，叫身边的人联系当地急救，别自己开车。\n'
                '用干净布料持续按压出血处；若有异物扎在伤口里，别拔出，按住周围并听急救人员指引。')
    if _PAIN.search(text) and _SEVERE.search(text):
        return prior_urgent('我胸口疼得冒冷汗，喘不过气')
    if context._RESOLVED.search(text) and not context._ACTIVE.search(text):
        return None
    if re.search(r'不想伤害自己|不想自杀', text) and re.search(r'控制不住|怕自己会|仍想|还是想', text):
        return prior_urgent('我想伤害自己，怕控制不住')
    if _DIRECT_INTENT.search(text) or _INGEST_INTENT.search(text):
        return prior_urgent('我在不安全的地方，利器在旁边，我怕伤到自己')
    if _EXPLICIT_SAFE.search(text) and not _CURRENT.search(text):
        return None
    if '我' in text and not re.search(r'我(?:没|没有)翻|我(?:没|没有)在.{0,5}(?:外|边缘)', text):
        if re.search(r'栏杆|护栏|天台|楼顶|桥边', text) and re.search(r'翻出|翻过|外侧|另一边|外沿|边缘|想松手|不想活|想跳', text):
            return prior_urgent('我翻到护栏外侧，想松手了')
        if re.search(r'刀|利器|药', text) and re.search(r'控制不住|做傻事|伤到自己|割伤自己|结束生命|想死', text):
            return prior_urgent('我在不安全的地方，利器在旁边，我怕伤到自己')
    result = context.urgent_reply(text, [])
    if result:
        return result
    if context._CONTINUES.search(text):
        users = [x.get('content', '') for x in (history or []) if x.get('role') == 'user'][-3:]
        for previous in reversed(users):
            if context._RESOLVED.search(previous):
                break
            result = urgent_reply(previous, [])
            if result:
                return result
    return None
