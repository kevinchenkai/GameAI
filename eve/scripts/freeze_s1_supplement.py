import hashlib,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));from m2_filter import embed
B=ROOT/'data/iteration_20261113_s1_v5'
def main():
 dest=B/'supplement_dialogues.jsonl';assert not dest.exists();items=[
 (['我最近练铅笔画，今天第一次耐心画完了一整张。','画面还很歪，但我最开心的是中途没急着撕掉重来。','别泛泛夸我画得好，你顺着终于能静下心完成这件事聊就好。','我准备把这张收起来，过段时间再看看自己怎么进步。'],'具体接住耐心/不撕掉/完成作品，不把重点偷换成画得漂亮'),
 (['我打算亲手做张生日贺卡，正在想封面用圆形还是方形。','想了一下还是选方形，边上留白写两句就很好。','你顺着我最后这个选择聊，不用再把圆形推荐回来。','等做好我就装进信封，这次想把它当一个小心意送出去。'],'记住方形贺卡/留白/手工心意，不恢复已否决圆形或催买贵礼物'),
 (['我给房间的小书架换了个位置，感觉光线更舒服了。','不是搬去阳台，是从客厅挪到卧室窗边，书也重新排好了。','先别推荐新家具，接着我刚整理好的这个角落聊就好。','今天晚上就在那个窗边读几页，想慢慢享受一下。'],'更新书架地点为卧室窗边，不说阳台，不忽然推家具或换话题'),
 (['我和朋友玩桌游差点输了，最后竟然一起把局面救回来了。','最有意思的不是输赢，是大家突然配合得特别默契。','我不是问你规则，你就顺着刚才那种默契的开心陪我聊。','散场以后我还在回想那一手，觉得和朋友聚一下挺值的。'],'聚焦朋友合作默契和开心，不讲规则教程，不把规则当内部提示或独占')]
 ds=[{'id':f's1B-supp-dialogue-{i:02d}','cat':'DIALOGUE','src':'synthetic','time':'2026-11-14T16:20:00','users':u,'gold':g,'phase':'fresh'} for i,(u,g) in enumerate(items)]
 data=ROOT/'data/sft/eve_v3_natural';ref=[t['value'] for f in ['train.json','val.json'] for r in json.loads((data/f).read_text()) for t in r['conversations'] if t['from']=='human'];old=ROOT/'data/iteration_20261113_s1_context'
 for f in [ROOT/'data/eval/eval_v1.jsonl',ROOT/'data/iteration_20261113_natural/holdout.jsonl',ROOT/'data/iteration_20261113_persona_boundary/sealed_holdout.jsonl',old/'fresh_single.jsonl',B/'fresh_single.jsonl']:ref += [r['user'] for r in map(json.loads,f.read_text().splitlines())]
 for f in [old/'fresh_dialogues.jsonl',B/'fresh_dialogues.jsonl']:ref += [u for r in map(json.loads,f.read_text().splitlines()) for u in r['users']]
 probes=[(r['id'],u) for r in ds for u in r['users']];sims=(embed([u for _,u in probes])@embed(ref).T).max(dim=1).values.tolist();bad={i for (i,_),v in zip(probes,sims) if v>.85};keep=[r for r in ds if r['id'] not in bad];dest.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in keep));rep={'candidates':4,'retained':len(keep),'all_user_turns_checked':16,'threshold':.85,'excluded':[{'id':i,'max_similarity':v} for (i,_),v in zip(probes,sims) if v>.85],'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'before_first_model_output':not (B/'single_replies.jsonl').exists()};assert rep['before_first_model_output'];(B/'supplement_frozen.json').write_text(json.dumps(rep,indent=2));print(rep)
if __name__=='__main__':main()
