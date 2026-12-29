"""Two parade mounts and their riders. Coordinates are local to the moving joints."""
import os
import sys
from math import cos, pi, sin
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from workshop import Part, save


origin = (0, 0, 0)
forward = (pi / 2, 0, 0)
back = (-pi / 2, 0, 0)
brass, gilt, glint = 0xA65922, 0xF5AE38, 0xFFE7A0
red, scarlet, wine = 0xC52828, 0xF54229, 0x761D31
sole, hide, chestnut, piping = 0x201923, 0x442329, 0x82421E, 0xCD7B3D
navy, blue, midnight = 0x182744, 0x214E90, 0x111823
ivory = 0xFFECCC


def barrel(p, coat):
    # From croup to withers. Shade the underside with broad curved bands
    # of colour and paint a darker patch where the saddle meets the flank.
    sections = [
        (-.702,.064,.109,.035), (-.641,.188,.214,.027),
        (-.535,.256,.269,.023), (-.412,.275,.284,.014),
        (-.267,.246,.253,.012), (-.127,.247,.257,-.008),
        (.056,.252,.272,-.017), (.223,.267,.296,-.009),
        (.358,.267,.307,.004), (.493,.238,.261,-.008),
        (.613,.181,.199,-.037), (.68,.089,.129,-.053)
    ]
    previous = None
    for z, width, height, y in sections:
        ring = [(width*sin(i*pi/6), y-height*cos(i*pi/6), z) for i in range(12)]
        if previous is None:
            p.face((coat,.8), *reversed(ring))
        else:
            for i in range(12):
                j = (i+1) % 12
                level = min(i,11-i)
                tone = (.62, .76, .93, 1.05, 1.17, 1.21)[level]
                if -.412 < z < .23 and level >= 2:
                    tone *= .74
                p.quad((coat,tone), previous[i], previous[j], ring[j], ring[i])
        previous = ring
    p.face((coat,.9), *ring)


def saddle(p, commander):
    cloth = 0xA51D38 if commander else red
    p.profile(hide, origin, [
        (-.038, .263, .276, .018), (.03, .268, .282, .014)
    ], n=12, tilt=forward)
    p.profile(cloth, (0, .246, -.075), [
        (-.083, .235, .368), (.026, .203, .355), (.058, .125, .293)
    ])
    p.profile(hide, (0, .282, -.051), [
        (-.038, .241, .319), (.035, .226, .288), (.068, .154, .221)
    ])
    # A scalloped cloth hangs from the pommel, longer behind the stirrup.
    for s in (-1, 1):
        def panel(color, a, b):
            def row(v):
                x, y, tip, front = v
                return [(s*x, y, -.408), (s*x, tip, -.25), (s*x, front, .173)]
            low, high = row(a), row(b)
            for i in range(2):
                pts = [low[i], high[i], high[i+1], low[i+1]]
                p.face(color, *(pts if s > 0 else pts[::-1]))

        edge = (.292, -.018, -.098, .032)
        trim = (.293, .004, -.075, .052)
        seam = (.294, .017, -.058, .066)
        field = (.283, .132, .132, .132)
        panel(gilt, edge, trim)
        panel(wine, trim, seam)
        panel(cloth, seam, field)
        panel(cloth, field, (.18, .276, .276, .276))
        for r, x, color in ((.086, .296, gilt), (.064, .299, wine), (.031, .301, glint)):
            points = [(s*x, .052+r, -.25), (s*x, .052, -.25+r),
                      (s*x, .052-r, -.25), (s*x, .052, -.25-r)]
            p.face(color, *(points if s > 0 else points[::-1]))

        # Leather flap, outer keeper and buckle on the saddlebags.
        p.link(chestnut, (s*.129,.302,-.321), (s*.252,.179,-.441), .03, .024, 5)
        p.profile(chestnut, (s*.259,.113,-.466), [
            (-.079,.042,.062), (-.061,.055,.089), (.078,.051,.095)
        ], n=6)
        p.profile(hide, (s*.259,.113,-.466), [
            (.002,.057,.091), (.062,.058,.099), (.094,.04,.081)
        ], n=6)
        p.box(piping, (s*.317,.132,-.466), (.014,.12,.038))
        p.box(gilt, (s*.327,.1,-.466), (.013,.037,.053))
        p.box(hide, (s*.335,.1,-.466), (.007,.016,.03))

        # Breast collar tracks the shoulder rather than the foreleg.
        anchors = [(s*.14,.264,.217), (s*.257,.121,.336),
                   (s*.274,.021,.448), (s*.228,-.028,.544),
                   (s*.132,-.06,.642), (0,-.077,.687)]
        for start, end in zip(anchors, anchors[1:]):
            p.link(hide, start, end, .027, .027, 5)
        p.link(gilt, (s*.258,.09,.357), (s*.267,.045,.416), .031, .031, 6)
        p.link(chestnut, (s*.06,-.061,.671), (s*.015,-.077,.694), .032, .032, 6)
    p.link(gilt, (0,-.076,.67), (0,-.076,.716), .08, .066)
    p.link(wine, (0,-.076,.716), (0,-.076,.722), .046, .044)
    p.box(glint, (0,-.076,.724), (.042,.042,.009), (0,0,pi/4))
    # Rolled travel blanket strapped behind the cantle.
    p.link(navy, (-.236,.296,-.354), (.236,.296,-.354), .077, .077)
    for s in (-1,1):
        p.link(hide, (s*.116,.296,-.354), (s*.156,.296,-.354), .082, .082)
        p.link(gilt, (s*.218,.296,-.354), (s*.237,.296,-.354), .078, .077)
        p.link(blue, (s*.237,.296,-.354), (s*.245,.296,-.354), .059, .053)


def horse_head(p, coat, mane, lock):
    # The crest swells above the narrow throat. The whole face, down to
    # the chin, is one unmarked surface. Tack ends behind the throat.
    p.profile(coat, origin, [
        (-.154,.155,.137,.025), (-.045,.194,.214,.037), (.105,.199,.23,.041),
        (.223,.164,.219,.091), (.352,.141,.188,.148), (.494,.125,.139,.205),
        (.564,.097,.113,.249), (.598,.066,.075,.292)
    ], n=12)
    p.profile(coat, (0,.516,.354), [
        (-.13,.052,.054,.018), (-.084,.106,.112), (-.018,.132,.146),
        (.078,.138,.156,.01), (.157,.122,.129,.001), (.244,.099,.1,-.012),
        (.35,.087,.089), (.422,.088,.089,.009), (.466,.068,.07,.009),
        (.478,.047,.045,.009)
    ], n=10, tilt=(2.38,0,0))
    for s in (-1, 1):
        p.profile(coat, (s*.071,.565,.275), [
            (-.01,.047,.049), (.064,.041,.046,.005,s*.019),
            (.136,.021,.027,.039,s*.038), (.156,.004,.006,.062,s*.042)
        ], n=6)
        # Reins are held at the rear edge of the neck.
        a = (s*.166,.297,.141)
        b = (s*.16,.295,-.036)
        p.link(hide, (s*.085,.519,.208), a, .023,.018,6)
        p.link(hide, a, (s*.129,.248,.232), .019,.018,6)
        p.link(hide, (s*.129,.248,.232), (s*.063,.218,.303), .018,.018,6)
        p.link(hide, (s*.063,.218,.303), (0,.206,.321), .018,.018,6)
        p.link(hide, a, b, .013,.013,5)
        p.link(gilt, (s*.167,.297,.118), (s*.165,.296,.074), .021,.021,6)

    p.profile(mane, origin, [
        (.058,.062,.054,-.187), (.179,.076,.065,-.174),
        (.331,.083,.069,-.085), (.482,.074,.064,.036),
        (.571,.067,.067,.129), (.621,.052,.086,.222),
        (.632,.032,.048,.255)
    ], n=7)
    # Layered clumps swept to one side along the arch of the neck.
    for i, (y,z) in enumerate(((.235,-.136),(.311,-.075),(.391,-.023),
                               (.465,.036),(.528,.082),(.575,.152))):
        p.profile(lock if i%2 else mane, (.056,y,z), [
            (-.174,.004,.008,-.121,.075), (-.103,.029,.052,-.059,.066),
            (-.034,.048,.055,-.031,.032), (.012,.037,.037,0,-.008)
        ], n=5)


def tail_hair(tail, end, mane, lock):
    tail.profile(mane, origin, [
        (-.034,.039,.037,.014), (.05,.065,.074,.001), (.153,.082,.089,-.046),
        (.255,.083,.092,-.136), (.366,.075,.075,-.228)
    ], n=8, tilt=back)
    tail.profile(lock, origin, [
        (.039,.038,.03,.048), (.164,.058,.053,.003), (.256,.041,.045,-.061),
        (.356,.009,.006,-.158)
    ], n=5, tilt=back)
    end.profile(mane, origin, [
        (-.026,.073,.067,.021), (.097,.094,.084,-.077), (.203,.081,.071,-.149),
        (.323,.051,.043,-.19), (.436,.004,.006,-.156)
    ], n=8, tilt=back)
    for s in (-1,1):
        end.profile(lock, origin, [
            (.016,.035,.038,-.014,s*.038), (.145,.047,.055,-.078,s*.054),
            (.264,.035,.047,-.136,s*.062), (.361,.004,.003,-.106,s*.1)
        ], n=5, tilt=back)
    end.profile(mane, origin, [
        (.106,.057,.05,-.112), (.23,.043,.045,-.202), (.336,.004,.003,-.264)
    ], n=5, tilt=back)


def horse_legs(shoulder, haunch, shin, coat, sock):
    shoulder.profile(coat, origin, [
        (-.349,.046,.05), (-.283,.062,.067,-.007), (-.175,.099,.111,-.037),
        (-.079,.129,.15,-.012), (.045,.142,.156,.008),
        (.152,.114,.118,-.012), (.231,.065,.081,-.066)
    ], n=8)
    haunch.profile(coat, origin, [
        (-.346,.049,.051), (-.281,.061,.071,.023), (-.196,.094,.122,.043),
        (-.117,.123,.165,.047), (-.009,.143,.193,.018),
        (.103,.146,.187,-.013), (.192,.114,.143,-.019), (.239,.062,.082,-.007)
    ], n=8)
    shin.profile(sock, origin, [
        (-.219,.037,.039,-.009), (-.163,.031,.034,-.006), (-.067,.042,.044),
        (-.017,.059,.059,-.003), (.032,.053,.055,.002), (.049,.033,.036)
    ], n=7)
    shin.profile(ivory, origin, [
        (-.306,.046,.048,.001), (-.271,.039,.046,-.016),
        (-.231,.051,.05,-.018), (-.184,.036,.038,-.009)
    ], n=7)


def riding_boot(p, s):
    p.profile(navy, origin, [
        (-.202,.061,.071,.135,s*.274), (-.164,.075,.077,.144,s*.272),
        (-.12,.083,.086,.124,s*.244), (-.064,.095,.092,.083,s*.207),
        (.001,.098,.1,.041,s*.147), (.043,.066,.081,.017,s*.098)
    ], n=8)
    p.link(red, (s*.228,.013,.043), (s*.301,-.065,.079), .012,.012,4)
    p.link(red, (s*.301,-.065,.079), (s*.35,-.164,.143), .012,.01,4)
    p.profile(sole, (s*.309,-.398,.065), [
        (-.033,.057,.067,-.012), (.033,.047,.046,-.01),
        (.129,.058,.068,.018,-s*.008), (.206,.073,.076,.061,-s*.024),
        (.244,.068,.071,.074,-s*.038)
    ], n=7)
    p.link(hide, (s*.279,-.193,.134), (s*.269,-.162,.147), .078,.077,7)
    p.profile(hide, (s*.309,-.41,.066), [
        (-.032,.053,.094,.035), (.002,.054,.096,.037),
        (.018,.049,.07,.019), (.053,.043,.039,-.011)
    ], n=7)
    p.box(sole, (s*.309,-.443,.105), (.099,.019,.17))
    # Buckled stirrup leather and a brass stirrup with a flat tread.
    p.link(chestnut, (s*.25,-.06,.02), (s*.354,-.337,.1), .014,.011,4)
    p.link(gilt, (s*.354,-.337,.1), (s*.37,-.452,.124), .011,.01,5)
    p.link(gilt, (s*.354,-.337,.1), (s*.256,-.452,.124), .01,.01,5)
    p.box(gilt, (s*.31,-.452,.124), (.133,.017,.041))


def sleeve(p, start, elbow, hand):
    def along(t):
        return tuple(a+(b-a)*t for a,b in zip(elbow, hand))
    p.link(blue, start, elbow, .073,.057,7)
    p.link(blue, along(-.095), along(.64), .056,.049,7)
    p.link(red, along(.562), along(.84), .056,.047,7)
    p.link(gilt, along(.551), along(.613), .057,.056,7)
    p.link(ivory, along(.772), along(.95), .046,.041,6)
    p.oval(ivory, hand, (.047,.055,.05), n=7,rings=4)
    s = 1 if hand[0] < 0 else -1
    p.oval(0xE2B680, (hand[0]+s*.035, hand[1]+.016, hand[2]+.01),
           (.021,.025,.036), n=5,rings=3)


def sabre(p):
    sleeve(p, origin, (.12,-.136,.064), (.135,-.062,.279))
    # Pommel, leather grip, quillons and the swept knucklebow.
    p.link(sole, (.127,-.144,.248), (.14,.012,.311), .024,.022)
    p.link(gilt, (.125,-.154,.244), (.127,-.13,.254), .024,.031)
    p.link(gilt, (.135,.03,.24), (.148,-.014,.391), .019,.016)
    p.link(gilt, (.126,-.142,.249), (.14,-.111,.35), .011,.013,5)
    p.link(gilt, (.14,-.111,.35), (.148,-.01,.385), .013,.013,5)
    # Four bevels carry a continuous cold edge all the way to the point.
    previous = None
    for y, z, width, thickness in (
        (.007,.311,.031,.011), (.169,.354,.029,.009), (.34,.389,.027,.008),
        (.465,.396,.026,.008), (.562,.377,.019,.005), (.638,.338,.001,.001)
    ):
        x = .14 + y*.073
        ring = [(x-width*.34,y,z+width), (x+thickness,y,z+thickness*.34),
                (x+width*.34,y,z-width), (x-thickness,y,z-thickness*.34)]
        if previous:
            for i, tint in enumerate((0xE6F6FE, 0x7B98B2, 0xBCD7EF, 0xFAFAF8)):
                p.quad(tint, previous[i-1], previous[i], ring[i], ring[i-1])
        previous = ring


def dress(p, commander):
    uniform = 0x1A3972 if commander else blue
    p.profile(uniform, origin, [
        (-.076,.194,.145,-.034), (-.01,.174,.139,-.021), (.062,.137,.109),
        (.197,.181,.137), (.267,.183,.124), (.304,.112,.084)
    ], n=10)
    p.taper(red, (0,.298,0), .119,.109,.059,.91,10)
    p.taper(gilt, (0,.323,0), .112,.111,.011,.93,10)
    p.profile(scarlet if commander else red, origin, [
        (.019,.159,.129,-.006), (.047,.153,.127,-.003), (.08,.153,.122)
    ], n=10)
    p.box(gilt, (0,.047,.129), (.078,.049,.016))
    p.box(brass, (0,.047,.14), (.054,.028,.009))
    for s in (-1,1):
        p.taper(brass, (s*.169,.263,0), .087,.078,.049,1.08,8,(0,0,-s*.22))
        p.taper(gilt, (s*.165,.284,0), .085,.071,.037,1.09,8,(0,0,-s*.22))
        p.link(glint, (s*.101,.312,.039), (s*.215,.291,.042), .011,.009,5)
        if commander:
            for z in (-.033,.009,.051):
                p.link(gilt, (s*.238,.273,z), (s*.244,.217,z), .014,.009,4)
        for i in range(4):
            y = .112+i*.04
            p.link(gilt, (0,y,.131+i*.002), (s*(.084+i*.012),y+.025,.107),
                   .009,.011,4)
        riding_boot(p, s)
    p.link(gilt, (0,.083,.125), (0,.267,.137), .012,.012,5)
    sleeve(p, (-.172,.249,0), (-.241,.106,.064), (-.123,.133,.274))


def shako(p, commander):
    skin = 0xD69561
    # The hair stops at the back. No bands, seams or decorations on the face.
    p.profile(skin, (0,0,.013), [
        (-.018,.059,.066), (.017,.086,.092,.008), (.076,.108,.103),
        (.146,.11,.103), (.184,.097,.085)
    ], n=12)
    p.profile(0x39211C, (0,0,-.055), [
        (.014,.08,.048), (.068,.102,.069), (.16,.112,.079)
    ], n=9)
    for s in (-1,1):
        p.oval(skin, (s*.105,.078,.006), (.017,.029,.019), n=5,rings=3)
    p.taper(sole, (0,.155,.086), .119,.116,.017,.86,10,(.105,0,0))
    p.profile(midnight, origin, [
        (.146,.126,.119), (.171,.132,.122), (.283,.153,.142,-.013),
        (.313,.158,.15,-.016)
    ], n=12)
    p.taper(hide, (0,.172,0), .137,.139,.023,.94,12)
    p.taper(gilt if commander else scarlet, (0,.307,-.016), .164,.161,.033,.95,12)
    p.taper(midnight if commander else red, (0,.326,-.016), .159,.144,.012,.95,12)
    for s in (-1,1):
        p.link(gilt, (s*.131,.266,.059), (s*.078,.205,.117), .008,.008,5)
        p.link(gilt, (s*.078,.205,.117), (0,.186,.132), .008,.008,5)
    p.box(gilt, (0,.241,.138), (.07,.07,.013), (.069,0,pi/4))
    p.box(wine, (0,.241,.148), (.04,.04,.01), (.069,0,pi/4))
    p.box(glint, (0,.241,.154), (.019,.019,.006), (.069,0,pi/4))
    p.taper(gilt, (0,.337,.085), .027,.034,.045)
    if commander:
        p.profile(ivory, origin, [
            (.35,.022,.031,.085), (.417,.051,.066,.059),
            (.48,.061,.084,-.014), (.521,.05,.101,-.071),
            (.545,.018,.058,-.098)
        ], n=7)
        for i in range(3):
            p.link(0xE4CFA7, (0,.455+.021*i,.008-.05*i),
                   (0,.488+.036*i,-.126-.035*i), .041,.004,5)
    else:
        p.oval(scarlet, (0,.366,.074), (.047,.052,.049), n=7,rings=4)


def cloak(x, group):
    # Match the pleats across each hinge. Both sides are painted because
    # the gold-edged hem can lift above the rider's shoulders in a gust.
    y, z = 1.317, -.139
    for i, (name, angle) in enumerate((('cape',.99), ('fold',1.27), ('hem',1.32))):
        p = Part('commander-'+name).place((x,y,z),group,(angle,0,0))
        if i == 0:
            p.link(red, (-.138,0,0), (.138,0,0), .052,.052,7)
        widths = (.18,.253,.309,.364)
        def ridge(u, depth):
            w = widths[i]+(widths[i+1]-widths[i])*depth
            lift = .016*cos(u*pi)
            drop = .225*depth + (.016 if depth else -.015)
            if i == 2:
                drop += depth*(.025*cos(u*pi/2)-.009*abs(u))
            return (w*u/5, -drop, lift+.004*abs(u))

        borders = [(1,red)]
        if i == 2:
            borders = [(.69,red), (.737,glint), (.82,wine), (.949,gilt), (1,wine)]
        start = 0
        for finish, color in borders:
            for u in range(-5,5):
                points = [ridge(u,start), ridge(u+1,start), ridge(u+1,finish), ridge(u,finish)]
                lining = [(a,b,c+.007) for a,b,c in points]
                tone = 1.19 if u%2 else .86
                p.face((color,tone), *points)
                p.face((color,.67*tone), *lining[::-1])
                if u == -5:
                    p.quad(wine, points[0], points[3], lining[3], lining[0])
                if u == 4:
                    p.quad(wine, points[2], points[1], lining[1], lining[2])
                if i == 2 and finish == 1:
                    p.quad(wine, points[3], points[2], lining[2], lining[3])
            start = finish
        y -= .225*cos(angle)
        z -= .225*sin(angle)


def regiment(x, commander):
    kind = 'officer' if commander else 'cavalry'
    group = 'Commander on grey' if commander else 'Trooper on bay'
    coat = 0xEFE2C8 if commander else 0xA75328
    mane = 0x706568 if commander else 0x2F1B21
    lock = 0xADA095 if commander else 0x53292A
    sock = 0xAEA8A5 if commander else 0x532929
    horse = Part(kind+'-horse').place((x,.72,0),group)
    barrel(horse, coat)
    saddle(horse, commander)
    neck = Part(kind+'-neck').place((x,.791,.392),group)
    horse_head(neck, coat, mane, lock)
    tail = Part(kind+'-tail').place((x,.869,-.615),group)
    end = Part(kind+'-tail-end').place((x,.654,-.961),group)
    tail_hair(tail, end, mane, lock)
    shoulder = Part(kind+'-shoulder')
    haunch = Part(kind+'-haunch')
    shin = Part(kind+'-shin')
    horse_legs(shoulder, haunch, shin, coat, sock)
    for s in (-1,1):
        for upper, z in ((shoulder,.39), (haunch,-.39)):
            side = x+s*.136
            upper.place((side,.6865,z),group)
            shin.place((side,.3545,z),group)
            hoof.place((side,.0335,z),group)
        start = Vector((x+s*.16,1.086,.356))
        direction = Vector((x-.123,1.181,.23))-start
        aim = Vector((0,1,0)).rotation_difference(direction).to_matrix()
        rein.place(start,group,aim,(1,direction.length,1))
    dress(Part(kind+'-rider').place((x,1.048,-.044),group), commander)
    shako(Part(kind+'-head').place((x,1.361,-.044),group), commander)
    arm.place((x+.164,1.29,-.044),group,(.38,0,0))
    if commander:
        cloak(x, group)


hoof = Part('mount-hoof')
hoof.profile(sole, origin, [
    (-.0335,.062,.079,.014), (-.019,.063,.078,.014),
    (.027,.051,.056), (.04,.045,.049,-.003)
], n=7)
rein = Part('mount-rein')
rein.link(hide, origin, (0,1,0), .011,.011,5)
arm = Part('mount-sabre-arm')
sabre(arm)
regiment(-.783, False)
regiment(.783, True)
save(__file__)
