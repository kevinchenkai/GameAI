extends "a4512_orders.gd"
## 拍 /apk 和宣传页用的八张废土重燃截图。中英文用同一组存档、位置和镜头。
## phone- 开头的四张放进 /apk 的手机外框，边距大一些，避开圆角。
## 用法见 apk/README.md 的“重拍截图”。要放进游戏项目副本的 tools/art/ 里运行。
const Refit := preload("res://tests/cases/test_refit_menu.gd")
const PHONE := Vector4(52,26,52,26)
const FLAT := Vector4(20,12,20,12)


func _page_case(suite: String,id: String) -> Dictionary:
	for c: Dictionary in Cases.read(suite).cases:
		if c.caseId==id:
			return c.duplicate(true)
	check(false,"case "+id)
	return {}


func _page_stand(c: Dictionary,map: String,x: int,y: int,facing: String) -> void:
	c.saved.state.world.merge({"mapId":map,"x":x,"y":y,"facing":facing,"suppressAnchorId":""},true)
	_sample(c)


func _page_look(label: String,dest := "") -> void:
	hud.toast_left = 0
	hud.scene.cell_px = 24
	hud.scene.terrain.night = false
	hud.scene.reframe()
	if dest:
		hud.guide.navigate(hud,dest)
	hud.scene.advance_ambience(.52)
	await _shot(label)


func _run() -> void:
	await _prepare_orders()
	boot._apply_margins(FLAT)
	await _page_battles()
	await _page_shop()
	await _page_town()
	var c := _page_case("east","windmill_and_back")
	_page_stand(c,"field",115,44,"W")
	await _page_look("road","fort_sign")
	c = _page_case("chapter","opening_full")
	_sample(c)
	hud.send(c.steps[1].request.type,c.steps[1].request.payload)
	hud.toast_left = 0
	boot._apply_margins(PHONE)
	await _draw_frame()
	await _shot("phone-story")
	await _done("SHOTS")


func _page_battles() -> void:
	# 巨炮：先是选指令，再演第三回合，猎人防御，麦穗开火。
	var c := _page_case("session","duo_mark")
	_sample(c)
	boot._apply_margins(PHONE)
	await _draw_frame()
	await _shot("phone-battle")
	boot._apply_margins(FLAT)
	var rounds: Array = c.steps.filter(func(s: Dictionary)->bool: return s.get("request",{}).get("type")=="BATTLE_ROUND")
	hud.send("BATTLE_ROUND",rounds[0].request.payload)
	hud.activate("skip")
	hud.send("BATTLE_ROUND",rounds[1].request.payload)
	for tick in 13:
		hud.player.tick(.05)
		hud.arena._process(.05)
	await _shot("cannon")
	hud.activate("skip")
	await _draw_frame()
	# 泥沼潜伏者：跳过出场，停在选指令。
	c = _page_case("east","river_win")
	_sample(c)
	for i in range(1,c.steps.size()):
		if hud.v.mode=="BATTLE":
			break
		hud.send(c.steps[i].request.type,c.steps[i].request.payload)
	hud.activate("skip")
	await _draw_frame()
	check(hud.v.mode=="BATTLE" and hud.hits.has("pick0"),"lurker orders")
	# 看实际画出来的字，防止还停在上一场
	inspected.clear()
	await _shot("lurker")
	check(inspected.has(hud.t("monster.bog_lurker.name")),"lurker on screen "+str(inspected.keys()))


func _page_shop() -> void:
	_sample({"saved":{"revision":410,"state":Refit.new()._state(2484,Callable())}})
	hud.repeat_until = 0
	await _draw_frame()
	if hud.hits.has("tab_parts"):
		await _tap("tab_parts")
	await _shot("garage")
	boot._apply_margins(PHONE)
	await _draw_frame()
	await _shot("phone-garage")


func _page_town() -> void:
	_page_stand(_page_case("chapter","home_ask_on_foot"),"town_start",8,10,"S")
	await _page_look("phone-town")
	boot._apply_margins(FLAT)
	_page_stand(_page_case("chapter","home_ask_on_foot"),"town_start",13,9,"S")
	await _page_look("town")
	hud.guide.open(hud,true)
	while true:
		await create_timer(.4).timeout
		hud.repeat_until = 0
		await _draw_frame()
		if not hud.hits.has("prev"):
			break
		await _tap("prev")
	await _tap("pin_shop")
	await _shot("map")
	hud.guide.close(hud)
