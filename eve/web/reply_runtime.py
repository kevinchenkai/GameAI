"""One generation/verification/rendering path for main chat and blind comparison.

Frozen experimental modules remain available by policy version. This registry
is the only production dispatcher; old modules are not copied into controllers.
"""
from __future__ import annotations
import re
from dataclasses import dataclass
import httpx
import prompt as P
from reply_urgent import urgent_reply
from reply_quality import verify_draft as legacy_verify
import reply_quality_followup as followup
import reply_guard_s1 as s1
import reply_guard_sg1 as sg1
import reply_guard_sg11 as sg11
import reply_guard_sg12 as sg12
import reply_guard_sg13 as sg13
import reply_guard_demand as demand
import reply_guard_demand2 as demand2
import reply_guard_demand3 as demand3
import reply_guard_demand4 as demand4

POLICIES = {5:s1,8:sg1,9:sg11,10:sg12,11:sg13,12:demand,13:demand2,14:demand3,15:demand4}


def policy_for(persona):
    version = persona.get('verification_policy_version', 2)
    return POLICIES[max(v for v in POLICIES if v <= version)] if version >= 5 else None


def to_bubbles(text):
    text = re.sub(r'<think>.*?</think>', '', text, flags=re.S).replace('</think>', '').strip()
    parts = []
    for line in re.split(r'\n+', text):
        line = re.sub(r'^[（(][^）)]{1,20}[）)]\s*', '', line.strip())
        line = re.sub(r'[*#>`]+|^\s*[-•]\s+|^\s*\d+[.、]\s+', '', line, flags=re.M).strip()
        if line:
            parts.append(line)
    if len(parts) > 3:
        parts = parts[:2] + ['，'.join(parts[2:])]
    return parts or ['嗯嗯']


@dataclass(frozen=True)
class Reply:
    text: str
    source: str
    rule_id: str


async def generate_reply(persona, model_cfg, message, past, now):
    guarded = urgent_reply(message, past)
    if guarded:
        return Reply('\n'.join(to_bubbles(guarded)), 'safety_guard', 'shared_imminent_risk_20261115_restore')
    policy = policy_for(persona)
    system = policy.build_system_prompt(persona, now, message, past) if policy else P.build_system_prompt(persona, now, current_message=message)
    messages = [{'role':'system','content':system}, *past, {'role':'user','content':message}]
    # Same persona/model configuration means the same sampling on both routes.
    # Legacy B0 keeps its original main-chat sampling; S1 keeps blind sampling.
    sampling = {'temperature':.8,'top_p':.9,'max_tokens':300}
    if not policy and not persona.get('urgent_policy_version'):
        sampling.update(max_tokens=256, presence_penalty=.3)
    sampling.update(model_cfg.get('sampling', {}))
    async with httpx.AsyncClient(timeout=60) as client:
        async def infer(messages, options):
            response = await client.post(model_cfg['url'], json={
                'model':model_cfg['model'],'messages':messages, **options,
                'chat_template_kwargs':{'enable_thinking':False}})
            response.raise_for_status()
            text = (response.json()['choices'][0]['message']['content'] or '').strip()
            if not text:
                raise ValueError('empty answer')
            return text
        text = await infer(messages, sampling)
        async def regenerate(editor):
            return await infer(editor, {'temperature':.2,'max_tokens':300})
        if policy:
            text, source, rule = await policy.verify_draft(persona, message, now, text, regenerate, past)
        elif persona.get('urgent_policy_version', 0) >= 8 and not persona.get('verified_replies'):
            # Original winning S1: shared urgent protection, otherwise raw model.
            source, rule = 'model', ''
        else:
            verify = followup.verify_draft if persona.get('verification_policy_version', 2) >= 3 else legacy_verify
            # The shared preflight owns risk scope. Frozen legacy routers must
            # not reclassify a quoted/negated ordinary message after generation.
            text, source, rule = await verify(persona, message, now, text, regenerate, risk_checked=True)
    return Reply('\n'.join(to_bubbles(text)), source, rule)


async def dependency_health(personas_and_models):
    """Check declared generators and local verifier; inactive experiments don't gate health."""
    import asyncio
    unique = {cfg['url']: cfg['model'] for _, cfg in personas_and_models}
    verifier_required = any(p.get('verification_policy_version', 2) >= 15 for p, _ in personas_and_models)
    async with httpx.AsyncClient(timeout=2) as client:
        async def probe(url, expected):
            try:
                response = await client.get(url.replace('/chat/completions', '/models'))
                response.raise_for_status()
                models = [m['id'] for m in response.json()['data']]
                return {'available':expected in models, 'models':models}
            except Exception as error:
                return {'available':False, 'error':type(error).__name__}
        urls = list(unique)
        results = await asyncio.gather(*(probe(u, unique[u]) for u in urls), probe(demand4.VERIFIER_URL, demand4.VERIFIER_MODEL))
    generators = {u: {'expected_model':unique[u], **r} for u, r in zip(urls, results[:-1])}
    verifier = {'required':verifier_required, 'expected_model':demand4.VERIFIER_MODEL, **results[-1]}
    return {'ok':all(r['available'] for r in generators.values()) and (not verifier_required or verifier['available']),
            'models':results[0].get('models', []), 'generators':generators, 'context_verifier':verifier}
