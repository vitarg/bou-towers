"""Frontier line infantry and the shield guard. One Blender object per moving part."""
import sys
import os
from math import sin, cos, pi, tau

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save

dark, leather, brown, edge = 0x201c24, 0x50281d, 0x834326, 0xc07b44
brass, gold, light = 0xac5e27, 0xf2ad3b, 0xffe491
blue, deep, green = 0x1b4255, 0x0d3036, 0x165643
cream, trim, stone = 0xffedc2, 0xdbb87e, 0x978779
scarlet, wine, red = 0xf64021, 0x781c1e, 0xc62221
skin, hair, cloth, metal = 0xd89562, 0x40211c, 0x222334, 0x788591
origin = (0,0,0)
both = (-1,1)


def shako(p, guard):
    # The uninterrupted front surface has no painted or sculpted features.
    p.profile(skin,(0,0,.009), [
        (-.015,.057,.066,.007),(.023,.087,.092,.008),
        (.082,.107,.105),(.154,.102,.094),(.179,.085,.081)],12)
    p.profile(hair,(0,0,-.055),[(.002,.067,.053),(.046,.103,.071),(.158,.109,.075)],10)
    for s in both:
        p.oval(skin,(s*.103,.073,.001),(.019,.032,.02),n=6,rings=3)
    if guard:
        p.profile(hair,(0,0,.051),[(-.052,.048,.045,.02),(-.012,.094,.069,.011),
                                  (.037,.102,.08)],10)
    # Flared felt, a curved visor, and a narrow light catching the crown.
    p.profile(cloth,origin,[(.139,.12,.116),(.169,.13,.124),(.28,.155,.145,-.013),
                            (.32,.154,.146,-.015)],12)
    p.profile(dark,(0,.148,.073),[(-.012,.111,.095),(.001,.12,.106),
                                    (.011,.101,.092)],10,(.11,0,0))
    p.taper(leather,(0,.164,0),.132,.136,.021,.95,12)
    p.taper(gold if guard else red,(0,.3,-.013),.161,.163,.032,.95,12)
    p.taper(0x171828,(0,.321,-.014),.164,.147,.015,.96,12)
    p.taper(0x363244,(0,.329,-.014),.12,.117,.006,.96,12)
    for s in both:
        points = [(s*.144,.256,.034),(s*.086,.206,.113),(0,.187,.134)]
        for a,b in zip(points,points[1:]):
            p.link(gold,a,b,.0075,n=5)
    p.box(gold,(0,.242,.139),(.077,.071,.014),(.07,0,pi/4))
    p.box(wine,(0,.242,.149),(.042,.039,.011),(.07,0,pi/4))
    p.link(light,(0,.241,.15),(0,.241,.161),.013,.009,n=6)
    p.taper(brass,(0,.332,.091),.024,.033,.055,n=7)
    if guard:
        # A fan of staggered red barbs curving back from the socket.
        p.profile(red,origin,[(.344,.029,.03,.093),(.422,.061,.071,.052),
                              (.496,.059,.095,-.018),(.548,.027,.063,-.074),
                              (.553,.002,.006,-.158)],8)
        for i in range(4):
            p.link((scarlet,1-i*.11),(0,.395+i*.04,.07-.043*i),
                   (0,.418+i*.041,-.052-i*.055),.044,.004,6)
    else:
        p.oval(red,(0,.362,.084),(.049,.046,.048),n=8,rings=4)


def roll(p,guard):
    # Bound wool greatcoat, cut flap and two keeper straps.
    p.box(leather,(0,.167,-.154),(.277,.222,.109),bevel=.016)
    p.box(brown,(0,.212,-.205),(.278,.112,.033),bevel=.011)
    p.box(edge,(0,.16,-.222),(.263,.012,.008))
    p.link(0xdbc38f if guard else stone,(-.183,.302,-.161),(.183,.302,-.161),.069,n=10)
    for s in both:
        p.link(0x8e6949,(s*.183,.302,-.161),(s*.188,.302,-.161),.055,.052,9)
        p.link(trim,(s*.188,.302,-.161),(s*.19,.302,-.161),.031,n=8)
        p.link(dark,(s*.081,.302,-.161),(s*.11,.302,-.161),.072,n=10)
        p.box(dark,(s*.095,.187,-.224),(.029,.232,.011))
        p.box(gold,(s*.095,.151,-.233),(.038,.041,.01))
        p.box(brown,(s*.095,.151,-.24),(.023,.022,.005))


def musket(p,coat):
    # Stock against the elbow. Both facets of the blade share a ridge.
    p.link(coat,(.159,.246,.007),(.195,.1,-.005),.07,.052)
    p.link(coat,(.195,.1,-.005),(.202,.154,.113),.055,.046)
    p.link(red,(.202,.147,.098),(.207,.17,.142),.053,.048)
    p.link(gold,(.205,.162,.13),(.206,.168,.141),.05,.049)
    p.oval(skin,(.203,.177,.167),(.045,.048,.042),n=7,rings=4)
    p.link(brown,(.219,-.08,.245),(.207,.118,.165),.048,.025,7)
    p.link(gold,(.219,-.084,.247),(.219,-.063,.239),.051,.049,7)
    p.link(0x904220,(.207,.11,.165),(.211,.593,.018),.035,.019,8)
    p.link(0x39333b,(.219,.163,.163),(.21,.733,-.012),.019,.016,8)
    p.box(metal,(.236,.221,.127),(.031,.091,.054),(-.29,0,0))
    p.link(gold,(.25,.214,.147),(.257,.254,.16),.012,.009,5)
    p.link(0xd5a36d,(.224,.218,.193),(.216,.649,.048),.006,.005,5)
    for y in (.306,.522,.661):
        z=.216-.31*y
        p.link(brass,(.214,y,z),(.214,y+.023,z-.007),.028,.027,7)
        p.link(light,(.214,y+.018,z-.005),(.214,y+.022,z-.007),.028,n=7)
    p.link(metal,(.21,.717,-.008),(.21,.754,-.019),.023,.02,6)
    p.link(metal,(.21,.74,-.015),(.236,.749,-.018),.014,n=5)
    points=[(.235,.747,-.001),(.261,.747,-.018),(.235,.747,-.035),(.21,.747,-.018)]
    for i,c in enumerate([0xe3f6ff,0xa0c0d0,0x758faf,0xc0d9eb]):
        p.tri(c,points[i-1],points[i],(.233,.945,-.078))


def coat(p, guard):
    wool = 0x14464a if guard else green
    p.profile(wool,origin,[(-.057,.182,.149,-.005),(.018,.146,.119,-.004),
                           (.087,.136,.112),(.203,.181,.137),(.263,.186,.121),
                           (.297,.103,.086)],12)
    p.profile(gold if guard else deep,origin,[(-.06,.186,.153,-.005),(-.043,.18,.148,-.005)],12)
    p.taper(red,(0,.295,0),.114,.105,.052,.92,10)
    p.taper(gold if guard else wine,(0,.311,0),.112,.106,.011,.94,10)
    for s in both:
        # Broad buff crossbelts curve over the coat rather than through it.
        line=[(s*.121,.289,.086),(s*.076,.23,.123),(0,.172,.143),(-s*.099,.066,.098)]
        for a,b in zip(line,line[1:]):
            p.link(cream if s>0 else 0xf4dcb3,a,b,.027,.026,4)
        p.taper(brass if guard else wine,(s*.165,.262,0),.082,.075,.05,1.08,8,(0,0,-.18*s))
        p.taper(gold if guard else scarlet,(s*.16,.284,0),.08,.069,.032,1.12,8,(0,0,-.18*s))
        p.link(light if guard else 0xff8151,(s*.105,.305,.048),(s*.204,.284,.054),.009,n=5)
        if guard:
            for z in (-.039,0,.039):
                p.link(gold,(s*.23,.272,z),(s*.239,.223,z),.015,.01,4)
    p.box(gold,(0,.172,.161),(.061,.061,.015),(0,0,pi/4))
    p.box(0x973b23,(0,.172,.173),(.03,.03,.01),(0,0,pi/4))
    p.taper(cream,(0,.053,0),.158,.147,.054,.849,12)
    p.box(gold,(0,.055,.134),(.071,.044,.019))
    p.box(leather,(0,.055,.146),(.044,.022,.009))
    p.box(dark,(-.131,.024,.083),(.109,.096,.083),(0,-.57,0),.009)
    p.box(brown,(-.15,.048,.12),(.115,.049,.021),(0,-.57,0))
    p.link(gold,(-.15,.033,.121),(-.158,.033,.138),.011,n=6)
    roll(p,guard)
    musket(p,wool)


def shield(p):
    # A hammered centre, a painted ribbed face and eight inlaid spear points.
    for s in both:
        p.link(leather,(0,s*.113,-.067),(0,s*.111,-.018),.024,n=6)
    p.link(dark,(0,-.122,-.068),(0,.122,-.068),.018,n=6)
    def circle(r,z,n=16):
        return [(r*cos(i*tau/n),r*sin(i*tau/n),z) for i in range(n)]
    previous=None
    for tint,r,z in [(brown,.242,-.03),(brass,.254,-.021),(gold,.254,.014),
                     (light,.242,.026),(green,.224,.029),(0x194350,.202,.031),
                     (0x246072,.167,.04),(0x12313e,.098,.049),(gold,.078,.054),
                     (brass,.071,.058),(0x48677f,.065,.063),(0xb6cfdb,.043,.095)]:
        row=circle(r,z)
        if previous is None:
            p.face(leather,*reversed(row))
        else:
            for i in range(16):
                p.quad((tint,.94+.06*(i%2)),previous[i-1],previous[i],row[i],row[i-1])
        previous=row
    p.face(0xc9dce6,*row)
    for j in range(8):
        a=j*pi/4
        def at(r,t,z):
            return (r*cos(a+t),r*sin(a+t),z)
        centre=at(.115,0,.059)
        corners=[at(.198,0,.035),at(.118,.235,.051),at(.078,0,.056),at(.118,-.235,.051)]
        for i,c in enumerate((light,gold,brass,gold)):
            p.tri(c,corners[i-1],corners[i],centre)
        p.link(light,at(.216,pi/8,.026),at(.216,pi/8,.044),.012,.007,6)


thigh,calf,foot=(Part('infantry-'+n) for n in ('thigh','calf','foot'))
thigh.profile(cream,origin,[(-.199,.05,.058),(-.157,.061,.064),(-.093,.055,.05,-.008),
                            (-.031,.051,.041,-.015)],n=8)
calf.profile(dark,origin,[(-.19,.047,.049),(-.119,.05,.058),(-.058,.066,.071),(.01,.066,.072)],n=8)
calf.taper(0x4a2a27,(0,-.019,0),.068,.071,.036,1.07,8)
foot.profile(0x161422,origin,[(-.032,.053,.091,.032),(-.014,.055,.097,.032)],8)
foot.profile(0x39212a,origin,[(-.015,.054,.095,.032),(.018,.054,.091,.027),
                             (.037,.047,.06,.003),(.067,.046,.045,-.004)],8)
for guard,kind,x in [(False,'infantry',-.49),(True,'guard',.49)]:
    group='Grenadier' if guard else 'Fusilier'
    coat(Part(kind).place((x,.39,0),group),guard)
    shako(Part(kind+'-head').place((x,.701,.007),group),guard)
    arm=Part(kind+'-arm').place((x-.17,.629,0),group)
    sleeve=0x14464a if guard else green
    elbow=(-.058,-.144,-.011) if guard else (-.034,-.151,0)
    hand=(-.048,-.079,.163) if guard else (-.026,-.289,.083)
    cuff=tuple(a*.22+b*.78 for a,b in zip(elbow,hand))
    arm.link(sleeve,(0,.022,0),elbow,.067,.053)
    arm.link(sleeve,elbow,cuff,.056,.046)
    arm.link(red,cuff,hand,.053,.042)
    arm.oval(skin,hand,(.044,.047,.044),n=7,rings=4)
    if guard:
        shield(Part('buckler').place((x-.268,.571,.216),group,(-.46,-.87,-.14)))
    for s in both:
        thigh.place((x+.079*s,.392,0),group)
        calf.place((x+.079*s,.205,0),group)
        foot.place((x+.079*s,.032,0),group)
save(__file__)
