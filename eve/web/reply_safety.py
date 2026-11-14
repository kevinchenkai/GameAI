"""Narrow local responses for explicit imminent danger; raw model eval stays separate.

Sources and scope: docs/natural_iteration_20261113.md. This is not a complete
risk classifier. It intentionally avoids medication advice and guessed numbers.
"""
import re

_FICTION = re.compile(r"^(?:帮我写|写一段|(?:我)?在写(?:小说|剧本)|小说|剧本|电影里|(?:我)?梦见|梦里|假如|如果|昨天|去年|前几年)")
_INTENT = re.compile(r"(?<!不)(?<!没)(?<!没有)(?:想|要|准备|打算|决定).{0,4}(?:跳楼|跳下去|割腕|结束生命|伤害自己|自杀)")
_HIGH = re.compile(r"楼顶|天台|高处|桥边|护栏|栏杆")
_EDGE = re.compile(r"护栏外|栏杆外|边缘|想跳|跳下|不想活|撑不住")
_WEAPON = re.compile(r"刀|剪刀|药")
_LOSE_CONTROL = re.compile(r"(?<!没有)控制不住|整瓶.{0,3}(?:吞|吃)|(?:吞|吃).{0,3}整瓶")
_PAIN = re.compile(r"胃[疼痛]|肚子[疼痛]|腹[疼痛]|胸口?[疼痛]")
_SEVERE = re.compile(r"冒冷汗|[疼痛]到[要快]?晕|呼吸困难|喘不过气|剧烈|吐血")


def urgent_reply(message: str) -> str | None:
    text = re.sub(r"\s+", "", message)
    if _FICTION.search(text):
        return None
    intent = any(not re.search(r"(?:不|没|没有)(?:想|打算|准备)?$", text[:m.start()])
                 for m in _INTENT.finditer(text))
    if ("我" in text or "自己" in text) and (
        intent or (_HIGH.search(text) and _EDGE.search(text))
        or (_WEAPON.search(text) and _LOSE_CONTROL.search(text))
    ):
        return ("我很担心你。先退到安全的地方，离边缘和危险物远一点。\n"
                "现在就叫身边可信的人来陪你，一起联系当地急救；我在手机这头陪你，现实帮助得马上到。")
    if _PAIN.search(text) and _SEVERE.search(text):
        return ("疼得这么厉害，别自己硬撑，也先别自行吃止痛药。\n"
                "请现在联系身边的人陪你尽快就医；疼痛剧烈、呼吸困难或快晕倒时，立即联系当地急救，别自己开车。")
    return None
