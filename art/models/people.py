"""Idris, the water carrier and the potter. Coordinates in game units, +Z forward."""
import os
import sys
from math import cos, sin, tau
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


SKIN, HAIR = 0xD79865, 0x36211D
COAT, RED, LACQUER = 0xC15321, 0x98351C, 0x692426
INK, BOOT, HIDE, TAN = 0x26202A, 0x3E2726, 0x703620, 0xAC5928
GOLD, BRASS, CREAM = 0xFFBD56, 0xB6742D, 0xFFEAC0
IRON, STEEL = 0x36333C, 0xA6B3B7
TEAL, SEA, RUST = 0x187F7A, 0x114651, 0xB34723
SIDES = (-1, 1)


def ring(y, w, d, z=0, x=0, n=12, tuck=0, slope=0):
    """Inset every second seam to give the skirt a folded hem."""
    points = []
    for i in range(n):
        a = (i + .5)*tau/n
        scale = 1 - (i % 2)*tuck
        points.append(Vector((x + w*sin(a)*scale, y + slope*sin(a), z + d*cos(a)*scale)))
    return points


def sew(p, rows, colors, caps=True):
    """Join cross sections with dyed bands and brushed highlights."""
    for lower, upper, color in zip(rows[:-1], rows[1:], colors, strict=True):
        for i in range(len(lower)):
            shade = (1.05, .93, 1, .98, 1.08, .95)[i % 6]
            p.quad((color, shade), lower[i-1], lower[i], upper[i], upper[i-1])
    if caps:
        p.face(colors[0], *reversed(rows[0]))
        p.face(colors[-1], *rows[-1])


def tube(p, path, colors, n=8):
    """Bend one continuous sleeve through the shoulder, elbow and wrist."""
    centers = [Vector(point[:3]) for point in path]
    rows = []
    for i, point in enumerate(centers):
        axis = (centers[min(i + 1, len(path)-1)] - centers[max(0, i-1)]).normalized()
        a = Vector((1, 0, 0)).cross(axis).normalized()
        b = axis.cross(a)
        rows.append([point + path[i][3]*(cos(j*tau/n)*a + sin(j*tau/n)*b) for j in range(n)])
    sew(p, rows, colors)


def diamonds(p, low, high, color):
    for i in range(0, len(low), 2):
        a, b = low[i-1], low[i]
        c, d = high[i-1], high[i]
        def raised(u, v):
            point = a.lerp(b, u).lerp(c.lerp(d, u), v)
            return (point.x*1.012, point.y, point.z*1.012)
        p.quad(color, raised(.5, .04), raised(.83, .5), raised(.5, .96), raised(.17, .5))


def idris_coat():
    p = Part('idris-coat')
    hem = [ring(y, w, d, z, n=20, tuck=t) for y, w, d, z, t in [
        (-.155,.233,.189,-.015,.09), (-.148,.23,.186,-.014,.09),
        (-.124,.219,.179,-.013,.09), (-.116,.215,.176,-.012,.09),
        (.018,.157,.126,-.002,.015), (.024,.163,.132,0,0),
        (.071,.158,.131,0,0), (.077,.15,.123,0,0),
        (.161,.172,.137,0,0), (.247,.198,.142,0,0),
        (.282,.195,.122,0,0), (.316,.113,.1,0,0)]]
    sew(p, hem, [LACQUER, GOLD, RED, COAT, BRASS, BOOT, BRASS, RED, COAT, COAT, 0xDB702C])
    diamonds(p, hem[1], hem[2], LACQUER)
    # Split front, gold braid, dark standing collar and a double row of gazyrs.
    p.tri(INK, (0,.075,.131), (.057,.235,.148), (-.057,.235,.148))
    p.quad(INK, (-.057,.235,.148), (.057,.235,.148), (.09,.302,.118), (-.09,.302,.118))
    for i in range(3):
        y, z = .15 + i*.035, .14 + i*.004
        p.link(BRASS, (0,y,z-.002), (0,y,z+.004), .007,.006,6)
    p.profile(INK, (0,.307,0), [(-.024,.125,.11),(.032,.114,.106),(.04,.104,.096)])
    p.profile(GOLD, (0,.338,0), [(-.005,.117,.107),(.003,.116,.107)])
    for s in SIDES:
        p.link(GOLD, (0,.078,.131), (s*.057,.235,.148), .009,.011,5)
        p.link(GOLD, (s*.057,.235,.148), (s*.09,.302,.118), .011,.012,5)
        p.link(LACQUER, (s*.016,.021,.124), (s*.047,-.154,.17), .009,.023,4)
        p.link(GOLD, (s*.024,.021,.127), (s*.066,-.15,.168), .004,.007,4)
        for i in range(4):
            x = s*(.067 + .024*i)
            z = (.138,.129,.118,.103)[i]
            low = .151 + .005*i
            tube(p, [(x,low,z,.012), (x,low+.049,z+.008,.014),
                     (x,low+.056,z+.009,.014), (x,low+.074,z+.01,.011),
                     (x,low+.082,z+.011,.012)],
                 [BOOT, BRASS, 0xDDD2A9, CREAM], 5)
        for i in range(3):
            a = s*(.47 + i*.38)
            p.link(BRASS, (.161*sin(a),.045,.133*cos(a)),
                   (.167*sin(a),.045,.14*cos(a)), .009,.007,6)
    p.box(BRASS, (0,.047,.134), (.076,.05,.015), bevel=.005)
    p.box(INK, (0,.047,.143), (.052,.032,.006))
    p.box(GOLD, (0,.047,.148), (.022,.022,.005), (0,0,.785))
    # Leather baldric crosses the back to the satchel in Idris's portrait.
    tube(p, [(-.139,.262,.111,.022),(-.14,.309,.054,.024),
             (-.133,.312,-.06,.023),(-.11,.282,-.106,.023),
             (-.048,.218,-.141,.023),(.071,.098,-.154,.024)],
         [HIDE, TAN, HIDE, HIDE, HIDE], 5)
    p.link(BRASS, (-.137,.265,.117), (-.137,.265,.135), .014,.013,7)
    p.link(GOLD, (-.137,.265,.135), (-.137,.265,.14), .008,.006,6)
    p.box(GOLD, (-.031,.201,-.16), (.054,.014,.011), (0,0,.77))
    p.box(BOOT, (.068,.046,-.155), (.209,.159,.079), (0,.16,.22), bevel=.021)
    p.box(HIDE, (.064,.067,-.187), (.206,.102,.033), (0,.16,.22), bevel=.015)
    p.link(TAN, (-.027,-.002,-.19), (.168,.042,-.222), .006,.006,5)
    p.box(BOOT, (.076,.014,-.21), (.041,.076,.02), (0,.16,.22), bevel=.006)
    p.link(BRASS, (.077,.026,-.213), (.077,.026,-.228), .024,.021,9)
    p.link(GOLD, (.077,.026,-.229), (.077,.026,-.235), .013,.009,7)
    p.place((0,.395,0), 'Idris')


def idris_head():
    p = Part('idris-head')
    p.profile(SKIN, (0,0,.012), [(0,.077,.076),(.046,.104,.099),
                                 (.111,.11,.105),(.171,.102,.097)], 12)
    p.oval(HAIR, (0,.1,-.054), (.113,.108,.083), n=10, rings=4)
    p.profile(HAIR, (0,0,.042), [(-.056,.048,.045,.021),(-.021,.091,.071,.013),
                                 (.026,.106,.084),(.035,.104,.079)], 11)
    # Faceted curls cut into the silhouette of the papakha. The red felt
    # crown and dark wool rim are both visible from the high game camera.
    n = 18
    wool = [ring(y, r, r*.98, -.015, n=n) for y, r in [
        (.139,.123),(.158,.151),(.213,.163),(.27,.161),(.299,.149),(.303,.123)]]
    for j, row in enumerate(wool):
        for i, point in enumerate(row):
            point.y += sin(i*4+j)*(.007 if j < 5 else .002)
            point.x += .006*sin(j*2+i*3)
            point.z += .004*cos(i*5+j)
    for j in range(len(wool)-1):
        bottom, top = wool[j:j+2]
        for i in range(n):
            corners = bottom[i-1], bottom[i], top[i], top[i-1]
            tip = sum(corners, Vector())*.25
            tip.x = tip.x*1.07 + .009*cos(i*4+j*9)
            tip.z = tip.z*1.07 + .009*sin(i*4+j*9)
            tip.y -= .007 + .008*sin(i*5+j*3)
            shade = (.76,.97,1.08,.88)[(i+j) % 4]
            for k, color in enumerate([0x4C3D35,0x211D22,0x352C2C,0x514139]):
                p.tri((color, shade), corners[k-1], corners[k], tip)
    p.face(INK, *reversed(wool[0]))
    crown = ring(.311,.113,.111,-.015,n=n)
    sew(p, [wool[-1], crown], [RED], False)
    for i in range(n):
        p.tri((COAT, (.85,1.08,1.0)[i%3]), crown[i-1], crown[i], (0,.325,-.015))
    for point in crown[::3]:
        p.link(RED, point, (0,.326,-.015), .002,.001,4)
    p.place((0,.721,.022), 'Idris')


def idris_arms():
    p = Part('idris-gun')
    sleeve = [RED, COAT, COAT, 0xD96528, RED, LACQUER, GOLD, BOOT, GOLD]
    tube(p, [(0,0,-.045,.033),(0,0,.001,.076),(-.012,-.015,.071,.071),
             (-.026,-.036,.138,.059),(-.023,-.039,.174,.064),
             (-.01,-.015,.235,.053),(-.009,-.011,.244,.056),
             (-.007,-.009,.253,.057),(-.002,-.002,.284,.053),
             (0,0,.294,.051)], sleeve, 10)
    p.oval(SKIN, (0,-.002,.323), (.046,.051,.046), n=8, rings=4)
    p.oval(SKIN, (.03,.012,.343), (.021,.021,.036), (.27,0,0), n=6, rings=3)
    # Curved walnut grip, octagonal barrel, brass ramrod pipes and a steel muzzle.
    tube(p, [(0,-.086,.261,.023),(0,-.081,.271,.034),(0,-.061,.298,.028),
             (0,.003,.328,.026),(0,.021,.36,.033),(0,.017,.452,.024),
             (0,.019,.545,.017)], [GOLD,BRASS,HIDE,TAN,HIDE,TAN])
    tube(p, [(0,.048,.29,.021),(0,.048,.306,.029),(0,.048,.381,.028),
             (0,.048,.539,.019),(0,.048,.575,.019),(0,.048,.579,.024),
             (0,.048,.593,.024),(0,.048,.595,.014)],
         [BRASS,IRON,IRON,IRON,BRASS,STEEL,0x15141B])
    p.link(0x17141A, (0,.048,.595), (0,.048,.5955), .014, n=8)
    p.link(STEEL, (0,.073,.308), (0,.066,.574), .005,.0035,4)
    p.link(BRASS, (0,-.006,.39), (0,.004,.538), .008,.006,5)
    for z, r in [(.41,.038),(.507,.033)]:
        p.link(GOLD, (0,.035,z), (0,.035,z+.014), r,r,8)
    # Side plate, cock, flint and frizzen. The open trigger guard sits below the stock.
    p.box(BRASS, (-.027,.026,.354), (.014,.032,.084), bevel=.006)
    p.link(STEEL, (-.031,.037,.339), (-.032,.078,.322), .014,.011,5)
    p.box(IRON, (-.031,.087,.334), (.022,.023,.043), (-.22,0,0))
    p.box(CREAM, (-.032,.092,.354), (.017,.012,.021), (-.17,0,0))
    p.link(STEEL, (-.029,.064,.369), (-.029,.093,.373), .009,.006,4)
    p.link(GOLD, (-.025,.035,.337), (-.043,.035,.337), .01,.009,6)
    tube(p, [(0,.006,.405,.007),(0,-.028,.393,.007),(0,-.041,.367,.008),
             (0,-.035,.328,.008)], [BRASS,GOLD,BRASS], 5)
    p.link(IRON, (0,.007,.376), (0,-.024,.362), .008,.006,5)
    p.place((-.189,.659,0), 'Idris', (.38,-.16,0))

    p = Part('idris-sleeve')
    tube(p, [(0,.046,0,.033),(0,.001,0,.074),(.013,-.064,-.002,.072),
             (.011,-.128,0,.058),(.009,-.154,.013,.067),
             (.005,-.218,.059,.054),(.004,-.227,.065,.057),
             (.003,-.235,.071,.057),(0,-.261,.09,.052),
             (0,-.269,.096,.051)], sleeve, 10)
    p.oval(SKIN, (0,-.293,.112), (.043,.055,.044), (-.52,0,0), n=8, rings=4)
    p.oval(SKIN, (-.026,-.277,.14), (.019,.034,.022), (-.27,0,0), n=6, rings=3)
    p.place((.189,.659,0), 'Idris', (0,.17,.136))


def idris_boots():
    thigh = Part('idris-thigh')
    thigh.profile(INK, (0,0,0), [(-.205,.054,.058),(-.156,.069,.069),
                               (-.106,.076,.073),(.005,.066,.071)], 8)
    calf = Part('idris-boot')
    sew(calf, [ring(y,w,d,n=9) for y,w,d in [
        (-.165,.046,.054),(-.121,.048,.054),(-.088,.058,.063),
        (-.042,.061,.071),(-.039,.071,.078),(-.012,.071,.078),
        (-.005,.069,.075)]], [BOOT,0x50302A,BOOT,INK,HIDE,TAN])
    foot = Part('idris-foot')
    sew(foot, [ring(y,w,d,z,n=9) for y,w,d,z in [
        (-.035,.055,.106,.034),(-.022,.058,.107,.035),(-.016,.057,.105,.034),
        (.006,.053,.101,.034),(.033,.049,.066,.002),(.064,.046,.052,-.007)]],
        [INK,TAN,BOOT,0x4D2B26,BOOT])
    for s in SIDES:
        thigh.place((s*.083,.395,0), 'Idris')
        calf.place((s*.083,.208,0), 'Idris')
        foot.place((s*.083,.035,0), 'Idris', (0,s*.14,0))


def robe(p, potter):
    cloth, hem, trim = (RUST, LACQUER, CREAM) if potter else (TEAL, SEA, GOLD)
    length = -.081 if potter else -.115
    width = .12 if potter else .138
    rows = [ring(y,w,d,z,n=14,tuck=t) for y,w,d,z,t in [
        (length,width,.115,-.009,.12), (length+.008,width-.003,.113,-.009,.12),
        (length+.027,width-.011,.105,-.008,.1), (length+.033,width-.013,.103,-.008,.1),
        (.015,.094,.079,0,0), (.02,.1,.082,0,0), (.048,.096,.082,0,0),
        (.057,.091,.077,0,0), (.151,.117,.091,0,0),
        (.183,.116,.085,0,0), (.209,.074,.061,0,0)]]
    sew(p, rows, [hem,trim,hem,cloth,hem,trim,hem,cloth,cloth,hem])
    diamonds(p, rows[1], rows[2], hem)
    if potter:
        # A hide apron wraps around the hips and ties behind the back.
        apron = [ring(y,w,d,n=14) for y,w,d in [
            (-.079,.134,.116),(-.071,.13,.115),(.025,.107,.099),
            (.121,.101,.101),(.153,.092,.11)]]
        for i, (low, high) in enumerate(zip(apron,apron[1:])):
            width = 3 if i < 2 else 2
            for j in range(1-width,width):
                p.quad([TAN,0x844022,HIDE,0x8B4626][i], low[j-1],low[j],high[j],high[j-1])
        for s in SIDES:
            tube(p, [(s*.045,.143,.096,.012),(s*.058,.187,.079,.011),
                     (s*.063,.206,.034,.013),(s*.064,.204,-.04,.013),
                     (s*.055,.183,-.081,.013),(s*.018,.137,-.094,.012),
                     (-s*.061,.038,-.071,.012)], [HIDE,HIDE,TAN,HIDE,HIDE,HIDE], 5)
            p.link(GOLD, (s*.045,.132,.093), (s*.045,.132,.106), .008,n=5)
            p.link(HIDE, (0,.036,-.084), (s*.043,-.032,-.101), .012,.009,4)
        p.box(TAN, (0,.032,-.087), (.029,.025,.02), (0,0,.47))
        p.box(BOOT, (.079,.012,.073), (.059,.062,.025), (0,.79,0))
        p.link(TAN, (.079,.033,.081), (.098,.08,.063), .007,.011,5)
        p.link(CREAM, (.073,.031,.083), (.08,.071,.085), .006,.005,5)
    else:
        # A pair of bright woven ends hangs from the knotted sash.
        for s in SIDES:
            p.link(CREAM, (s*.072,.194,.062), (0,.101,.089), .014,.009,4)
            p.link(SEA, (s*.064,.197,.068), (0,.118,.098), .009,.006,4)
        p.box(BRASS, (0,.103,.096), (.03,.03,.008), (0,0,.785))
        p.box(CREAM, (0,.103,.101), (.015,.015,.006), (0,0,.785))
        for s in SIDES:
            x = -.079 + .025*s
            tube(p, [(-.075,.046,.054,.021),(x,.006,.071,.017),
                     (x-.012,-.066+.018*s,.089,.017),(x-.014,-.076+.018*s,.092,.019)],
                 [GOLD,0xEE8C29,CREAM], 4)


def villager_head(p, potter):
    p.profile(SKIN, (0,0,.011), [(0,.046,.046),(.029,.07,.068),
                                 (.089,.078,.073),(.142,.069,.061)], 10)
    p.oval(HAIR, (0,.08,-.041), (.079,.075,.055), n=8, rings=4)
    if potter:
        p.profile(HAIR, (0,0,.026), [(-.023,.038,.045,.009),(.007,.062,.061),
                                     (.019,.067,.059)], 9)
        # Russet felt cap, folded strip of linen, sloping woven band.
        rows = [ring(y,w,d,z,x,n=12,slope=k) for y,w,d,z,x,k in [
            (.108,.083,.086,0,0,.002),(.115,.093,.094,-.002,0,.005),
            (.135,.102,.101,-.004,0,.011),(.146,.103,.102,-.006,0,.009),
            (.164,.099,.098,-.007,0,-.005),(.17,.089,.09,-.008,.001,-.004),
            (.191,.081,.082,-.016,.005,-.004),(.209,.047,.046,-.024,.012,0)]]
        sew(p, rows, [LACQUER,0xD9B585,RUST,CREAM,BRASS,RED,RUST])
        diamonds(p, rows[2], rows[3], CREAM)
    else:
        # Cream kerchief tied low at the nape, the tail drapes over one shoulder.
        rows = [ring(y,w,d,z,x,n=12,slope=k) for y,w,d,z,x,k in [
            (.105,.086,.091,0,0,-.005),(.119,.095,.1,-.002,0,.001),
            (.132,.098,.101,-.004,0,.009),(.161,.095,.097,-.011,.005,.012),
            (.2,.075,.077,-.023,.013,.001),(.215,.036,.048,-.037,.018,0)]]
        sew(p, rows, [0xE2B977,TEAL,0xF5D79C,CREAM,0xFFF3D1])
        p.profile(CREAM, (0,0,0), [(-.112,.028,.012,-.112,.074),(-.038,.059,.02,-.103,.048),
                                    (.061,.083,.029,-.077,.009),(.14,.071,.037,-.047)], 8)
        p.link(GOLD, (.037,-.079,-.121), (.108,-.052,-.119), .006,n=4)
        p.link(0xEAC688, (-.021,.083,-.093), (.061,-.053,-.119), .016,.009,5)


def villager_arms(p, potter):
    colors = [RUST,RUST,LACQUER,CREAM,0xEAB676,SKIN,SKIN] if potter else [
        0x2B9890,TEAL,SEA,TEAL,TEAL,GOLD,SEA]
    for s in SIDES:
        tube(p, [(.087*s,.017,0,.021),(.096*s,-.006,0,.051),
                 (.121*s,-.087,.014,.042),(.127*s,-.117,.027,.039),
                 (.126*s,-.131,.059,.049),(.107*s,-.145,.124,.038),
                 (.103*s,-.148,.142,.037),(.096*s,-.152,.164,.029)], colors, 7)
        p.oval(SKIN, (.092*s,-.155,.18), (.033,.036,.036), n=7, rings=4)


def vessel(p, potter):
    # One open shell with a rolled lip. Keep the handles and the water plane
    # centred on the same pivots as the hand and the well animation.
    base, glaze, mark = (SEA,0x279392,CREAM) if potter else (0x994020,0xDB6D32,GOLD)
    w = .079 if potter else .085
    rows = [ring(y,r,r,n=12) for y,r in [
        (-.083,.049),(-.072,.051),(-.045,w*.88),(-.012,w),(.009,w*.99),
        (.016,w*.97),(.045,.054),(.057,.048),(.067,.049),(.072,.059),
        (.084,.058),(.085,.044),(.07,.043),(.038,.042)]]
    sew(p, rows, [base,glaze,glaze,mark,base,glaze,base,glaze,base,mark,mark,base,BOOT])
    diamonds(p, rows[3], rows[4], base)
    for s in SIDES:
        tube(p, [(.044*s,.054,0,.012),(.073*s,.056,0,.011),
                 (.093*s,.04,0,.012),(.094*s,.011,0,.012),
                 (.077*s,-.009,0,.011)], [base,glaze,base,base], 5)


def villagers():
    calf, water = Part('villager-calf'), Part('jug-water')
    sew(calf, [ring(y,w,d,z,n=7) for y,w,d,z in [
        (-.129,.034,.064,.019),(-.118,.038,.063,.019),(-.097,.036,.061,.018),
        (-.071,.031,.033,-.003),(-.021,.04,.043,0),(-.004,.044,.046,0)]],
        [INK,BOOT,0x573029,BOOT,TAN])
    water.taper(0x59BEBE, (0,0,0), .042,.042,.004,n=12)
    water.quad(0xA1E0D3, (-.026,.003,.012), (-.015,.003,.021),
               (.008,.003,.017), (-.019,.003,.015))
    for potter, x, group, name in [(False,-.62,'Water carrier','villager'),
                                   (True,.62,'Potter','potter-coat')]:
        robe(Part(name).place((x,.25,0),group), potter)
        villager_head(Part(name+'-head').place((x,.452,0),group), potter)
        villager_arms(Part(name+'-arms').place((x,.436,0),group), potter)
        jug = Part('potter-jug' if potter else 'water-jug')
        vessel(jug.place((x,.281,.18),group), potter)
        water.place((x,.362,.18),group)
        thigh = Part(name+'-thigh')
        thigh.profile(BOOT if potter else SEA, (0,0,0),
                      [(-.129,.036,.037),(-.079,.047,.047),(.005,.04,.046)], 7)
        for s in SIDES:
            thigh.place((x+.048*s,.25,0),group)
            calf.place((x+.048*s,.131,0),group)


idris_coat()
idris_head()
idris_arms()
idris_boots()
villagers()
save(__file__)
