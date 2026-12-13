extends SceneTree
# Fixed purchases, 60 Hz simulation, no rendering or deliberate waits.
const Battle = preload("res://battle.gd")
const Plans = preload("res://tests/battle_test.gd")
const ORDERS = [Plans.GORGE_A, Plans.FOREST, Plans.PASS]
const GOALS = [Vector2.ZERO, Vector2(7,3), Vector2(-7.3,3.8)]

func _initialize():
    var failed := false
    for level in ORDERS.size():
        var b = Battle.new(level)
        var started := Time.get_ticks_usec()
        var i := 0
        var event_count := 0
        while b.state == "ready" and b.time < 900.0:
            while i < ORDERS[level].size():
                var op: Array = ORDERS[level][i]
                if not (b.build(op[0], op[1]) if op.size()==2 else b.upgrade(op[0])):
                    break
                i += 1
            if not b.start_wave(): break
            if level: b.move_hero(GOALS[level])
            while b.state == "active" and b.time < 900.0:
                if level and b.cooldowns[0] <= 0.0:
                    b.use_skill(0,b.hero)
                b.tick()
                event_count += b.events.size()
                b.events.clear()
        var elapsed := Time.get_ticks_usec() - started
        var ticks := roundi(b.time / b.STEP)
        print("map=%d ticks=%d hp=%d kills=%d events=%d ms=%.2f us_per_tick=%.2f"%[
            level+1, ticks, b.hp, b.kills, event_count,elapsed/1e3,float(elapsed)/maxi(1,ticks)])
        if b.state != "won" or i != ORDERS[level].size(): failed = true
    quit(1 if failed else 0)
