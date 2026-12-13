"""Rebuild the five original mono event sounds (Python 3, NumPy).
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


def jump():
    # Brief rush of air, silence, and a dry footfall at the destination.
    t = seconds(.45)
    y = .24 * air(t, 590) * puff(t, .054, .021)
    y += .18 * air(t, 1870) * puff(t, .092, .021)
    y += .78 * knock(t, .168, 161, .074)
    y += .17 * air(t, 595, 1.1) * puff(t, .198, .03)
    save("jump", y, .078)


def watch():
    # Distinct hollow wooden taps for Leyla's two posts.
    t = seconds(.47)
    y = .16 * air(t, 710) * puff(t, .093, .045)
    for start, hz in [(.044, 313), (.189, 282)]:
        y += knock(t, start, hz, .063)
        y += .19 * air(t, 1690) * puff(t, start+.01, .012)
    save("post", y, .077)


def mist():
    # Soft cloud spreading outward and losing its high end as it settles.
    t = seconds(.81)
    y = .54 * air(t, 1900, .54) * puff(t, .145, .055)
    y += .75 * air(t, 880, .68) * puff(t, .231, .092)
    y += .82 * air(t, 301, .51) * puff(t, .382, .14)
    save("mist", y, .073)


if __name__ == "__main__":
    boss()
    cleared()
    jump()
    watch()
    mist()
