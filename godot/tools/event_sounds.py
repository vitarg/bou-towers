"""Rebuild mono battle and event sounds (Python 3, NumPy).
No downloaded samples or runtime synthesis. Keep the existing sell.wav for
the coin timbre in the wave-reward sound.
"""
from pathlib import Path
import wave

import numpy as np

RATE = 22050
SOUNDS = Path(__file__).resolve().parents[1] / "sounds"
rng = np.random.default_rng(763403)


def seconds(duration):
    return np.arange(round(duration * RATE)) / RATE


def save(name, y, rms):
    # Keep both ends at zero. Limit each cue to a safe peak even under a
    # different NumPy version, leaving room for several sounds at once.
    y -= y.mean()
    taper = np.sin(np.linspace(0, np.pi / 2, 130)) ** 2
    y[:len(taper)] *= taper
    y[-len(taper):] *= taper[::-1]
    y *= min(rms / np.sqrt(np.mean(y ** 2)), .45 / np.max(abs(y)))
    with wave.open(str(SOUNDS / (name + ".wav")), "wb") as stream:
        stream.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        stream.writeframes(np.rint(y * 32767).astype("<i2").tobytes())


def air(t, center, width=.6):
    # Periodic noise filtered to one broad band, with width in octaves.
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    shape = np.exp(-.5 * (np.log2(np.maximum(1, f) / center) / width) ** 2)
    y = np.fft.irfft(shape * np.fft.rfft(rng.standard_normal(len(t))), n=len(t))
    return y / np.std(y)


def puff(t, peak, width):
    return np.exp(-.5 * ((t - peak) / width) ** 2)


def knock(t, start, hz, decay):
    # Damped, inharmonic resonance. A fast initial pitch drop gives weight.
    x = np.maximum(0, t - start)
    phase = 2 * np.pi * hz * (x + .016 * (1 - np.exp(-x / .025)))
    tail = (1 - np.exp(-x / .004)) * np.exp(-x / decay)
    return tail * (np.sin(phase) + .38 * np.sin(1.81 * phase) + .19 * np.sin(3.21 * phase))


def boss():
    # A distant rockfall followed by a low rumble, unlike the two wave drums.
    t = seconds(.88)
    y = .37 * air(t, 147, .41) * puff(t, .36, .16)
    y += .18 * air(t, 385) * puff(t, .22, .10)
    y += knock(t, .11, 99, .27) + .48 * knock(t, .19, 127, .12)
    y += .11 * air(t, 1280) * puff(t, .15, .043)
    save("boss", y, .097)


def cleared():
    # Small coins settling in a pouch. Reuse short slices of the sale instead
    # of repeating a full sale or playing a victory cue on every round.
    with wave.open(str(SOUNDS / "sell.wav"), "rb") as stream:
        assert stream.getframerate() == RATE and stream.getnchannels() == 1
        coin = np.frombuffer(stream.readframes(stream.getnframes()), dtype="<i2") / 32768
    t = seconds(.54)
    y = .057 * air(t, 473) * puff(t, .22, .091)
    for start, offset, speed in [(.012, .114, .91), (.083, .172, .77), (.184, .138, 1.08)]:
        source = (t + offset - start) * speed
        y += np.interp(source * RATE, np.arange(len(coin)), coin) * puff(t, start+.065, .038)
    y += .19 * knock(t, .228, 238, .067)
    save("cleared", y, .072)


def wood(t, start, hz):
    # Short, fixed resonances of a board and the initial contact.
    x = np.maximum(0, t - start)
    phase = 2 * np.pi * hz * x
    body = np.sin(phase) + .55 * np.sin(2.36 * phase) + .29 * np.sin(4.14 * phase)
    y = .68 * body * (1 - np.exp(-x/.001)) * np.exp(-x/.015)
    y += .65 * air(t, hz, .49) * puff(t, start+.015, .014)
    return y + .49 * air(t, 1340, .87) * puff(t, start+.007, .005)


def flutter(t, start):
    # Two folds of cloth snapping open.
    flaps = puff(t, start, .019) + .64 * puff(t, start+.078, .025)
    y = air(t, 276, .62) * flaps
    y += .39 * air(t, 1310, .92) * (flaps + puff(t, start+.02, .009))
    return y


def steps(t, strides):
    # A sole lands, then scuffs loose grit with the toe.
    heel, sole, grit = air(t, 132, .48), air(t, 510), air(t, 1830, .82)
    y = np.zeros_like(t)
    for start, weight in strides:
        y += weight * (heel * puff(t, start, .019)
                       + .47 * sole * puff(t, start+.012, .012)
                       + .30 * grit * puff(t, start+.042, .022))
    return y


def actions():
    t = seconds(.21)
    save("pulse0", wood(t, .012, 248) + .62 * wood(t, .087, 180), .092)
    t = seconds(.22)
    save("pulse1", flutter(t, .047), .095)

    # A short rockslide with separate stones bouncing on the trail.
    t = seconds(.42)
    y = .76 * air(t, 124, .52) * puff(t, .119, .066)
    y += .42 * air(t, 604, .85) * puff(t, .172, .085)
    for start, hz in [(.031, 436), (.072, 865), (.133, 382), (.216, 1196), (.307, 726)]:
        y += .72 * air(t, hz, .38) * puff(t, start, .012)
        y += .34 * air(t, 2120) * puff(t, start+.009, .004)
    save("pulse2", y, .072)

    t = seconds(.17)
    save("pulse3", steps(t, [(.046, 1)]), .085)


def movement():
    # Accelerating footfalls for boost. A long stride and a firm landing for jump.
    t = seconds(.62)
    save("skill", steps(t, [(.046, 1), (.234, .79), (.385, 1), (.51, .84)]), .074)
    t = seconds(.45)
    y = steps(t, [(.058, .83), (.287, 1)])
    y += .48 * air(t, 620, .9) * puff(t, .337, .034)
    save("jump", y, .078)


def watch():
    # Distinct hollow wooden taps for Leyla's two posts.
    t = seconds(.47)
    y = .16 * air(t, 710) * puff(t, .093, .045)
    y += wood(t, .055, 318) + wood(t, .251, 291)
    save("post", y, .077)


def mist():
    # Boards slide into place and settle against their supports.
    t = seconds(.51)
    y = .27 * air(t, 680, .84) * puff(t, .12, .071)
    y += wood(t, .173, 165) + .82 * wood(t, .228, 213) + .66 * wood(t, .345, 122)
    y += .62 * air(t, 115, .52) * puff(t, .256, .064)
    save("mist", y, .073)


def firearms():
    # Separate RNG so regenerating rifle/pistol never shifts the other cues.
    local_rng = np.random.default_rng(918273)

    def band(t, center, width=.6):
        f = np.fft.rfftfreq(len(t), 1 / RATE)
        shape = np.exp(-.5 * (np.log2(np.maximum(1, f) / center) / width) ** 2)
        y = np.fft.irfft(shape * np.fft.rfft(local_rng.standard_normal(len(t))), n=len(t))
        return y / np.std(y)

    # Mountain flintlock rifle: crisp lock snap, deep barrel boom, short canyon roll.
    t = seconds(.38)
    y = .28 * band(t, 3600, .45) * puff(t, .009, .003)
    y += 1.05 * band(t, 190, .58) * puff(t, .020, .014)
    y += .85 * band(t, 1450, .82) * puff(t, .017, .009)
    y += .58 * knock(t, .012, 138, .055)
    y += .42 * band(t, 520, .75) * np.exp(-np.maximum(0, t - .022) / .085) * (t >= .018)
    y += .24 * band(t, 260, .65) * puff(t, .115, .072)
    save("rifle", y, .105)

    # Caucasian flintlock pistol: tighter, sharper crack with quicker decay.
    t = seconds(.25)
    y = .32 * band(t, 4100, .42) * puff(t, .008, .0025)
    y += .95 * band(t, 2250, .78) * puff(t, .014, .0065)
    y += .82 * band(t, 340, .52) * puff(t, .016, .010)
    y += .48 * knock(t, .010, 245, .032)
    y += .30 * band(t, 760, .70) * np.exp(-np.maximum(0, t - .018) / .045) * (t >= .015)
    save("pistol", y, .098)


if __name__ == "__main__":
    boss()
    cleared()
    movement()
    watch()
    mist()
    actions()
    firearms()
