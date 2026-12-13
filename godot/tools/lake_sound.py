"""Generate the seamless Lake Kezenoy field bed. Python 3 and NumPy only."""
from pathlib import Path
import struct
import numpy as np


RATE = 14_000
N = round(16.5 * RATE)
TAU = np.pi * 2
rng = np.random.default_rng(864123)
water = np.zeros((2, N))


def band(length, center, span):
    """Cyclic, soft-edged noise band, with width in octaves."""
    f = np.fft.rfftfreq(length, 1 / RATE)
    bins = np.fft.rfft(rng.standard_normal(length))
    bins *= np.exp(-0.5 * (np.log2(np.maximum(1, f) / center) / span)**2)
    bins *= np.clip((f - 43) / 50, 0, 1) * np.clip((6300 - f) / 900, 0, 1)
    y = np.fft.irfft(bins, n=length)
    return y / np.std(y)


def breeze():
    # Faint wind leaves the shore quiet between swells.
    x = TAU * np.arange(N) / N
    gust = .81 + .18 * np.sin(x * 2.0) + .21 * np.cos(x * 5.0)
    shared = .108 * band(N, 187, .98) + .039 * band(N, 567, 1.04)
    for channel in water:
        channel += (shared + .072 * band(N, 238, .94)) * gust + .023 * band(N, 1870, .91)


def place(start, pan, samples, depth=0):
    # Wrap every sound and its reflections onto the same continuous ring.
    angle = np.pi * (1 + pan) / 4
    first = np.arange(len(samples)) + round(start * RATE)
    delta = round(pan * 6)
    for c, gain in enumerate((np.cos(angle), np.sin(angle))):
        water[c, (first + delta * (1-c)) % N] += samples * gain
        if depth:
            for delay, weight in ((.043, .17), (.086, .11), (.142, .065)):
                offset = round((delay + .007 * c) * RATE)
                water[c, (first + offset) % N] += samples * depth * weight


def lap(start, pan, strength, width):
    # A shallow swell touches stone, folds into small ripples, and recedes.
    n = 16384
    t = np.arange(n) / RATE / width
    rise = 1 - np.exp(-t / .047)
    close = np.clip((.78 - t) / .16, 0, 1) ** 2
    low = band(n, rng.uniform(182, 232), .72)
    lip = band(n, rng.uniform(470, 743), .59)
    edge = band(n, 1580, .86)
    crest = .19 * low * np.exp(-.5 * ((t - .22) / .17)**2)
    crest += .26 * lip * np.exp(-.5 * ((t - .17) / .08)**2)
    crest += .15 * edge * np.exp(-.5 * ((t - .31) / .12)**2)
    place(start, pan, crest * rise * close * strength, .29)
    # Tiny pockets of air rise in pitch as they collapse. Each bubble has a
    # different location, decay, pitch and arrival time within the same lap.
    for _ in range(rng.integers(43, 74)):
        stamp = np.clip(rng.normal(.22, .105), 0, .61)
        hz = np.exp(rng.uniform(np.log(251), np.log(2930)))
        tau = rng.uniform(.007, .021) * (663 / hz)**.57
        u = np.arange(round(6 * tau * RATE)) / RATE
        pulse = np.sin(TAU * hz * u * (1 + .057 * u / tau))
        pulse *= (1 - np.exp(-u / .0018)) * np.exp(-u / tau)
        pulse *= rng.uniform(.12, .48) * strength * (600 / hz)**.28
        place(start + stamp * width, pan + rng.uniform(-.17, .17), pulse)
    # A quieter return wave moves in the opposite direction.
    r = np.sin(np.pi * np.arange(n) / n)**3
    back = .108 * band(n, 296, .92) + .045 * band(n, 1304, .94)
    place(start+.075, pan * .3, strength * r * back)


def bird(start, pan, level, calls):
    for delay, length, pitch, slope, arch in calls:
        t = np.arange(round(length * RATE)) / RATE
        u = t / length
        f = pitch + slope * u + arch * np.sin(np.pi * u) + 32 * np.sin(TAU * 29 * t)
        phase = TAU / RATE * np.cumsum(f)
        y = (np.sin(phase) + .053 * np.sin(2 * phase)) * np.sin(np.pi * u)**1.5
        place(start + delay, pan, y * level * rng.uniform(.83, 1.04), 1.0)


def chunk(tag, data):
    return tag + struct.pack("<I", len(data)) + data


def write_wav():
    water[:] -= water.mean(axis=1, keepdims=True)
    # Gently round isolated crests. Leave headroom for battle effects.
    y = np.tanh(water * .86)
    y -= y.mean(axis=1, keepdims=True)
    y *= .096 / np.sqrt(np.mean(y * y))
    # Rotate the ring to a naturally quiet, low-slope splice in both ears.
    candidates = np.arange(1, RATE // 4)
    cost = np.sum(y[:, candidates]**2 + (y[:, candidates+1] - y[:, candidates-1])**2, axis=0)
    y = np.roll(y, -int(candidates[cost.argmin()]), axis=1)
    assert np.max(np.abs(y)) < .91
    pcm = np.rint(np.column_stack((y, y[:, :1])).T * 32767).astype("<i2")
    fmt = struct.pack("<HHIIHH", 1, 2, RATE, RATE*4, 4, 16)
    loop = struct.pack("<15I", 0, 0, 10**9 // RATE, 60, 0, 0, 0, 1, 0, 0, 0, 0, N, 0, 0)
    body = b"WAVE" + chunk(b"fmt ", fmt) + chunk(b"data", pcm.tobytes()) + chunk(b"smpl", loop)
    path = Path(__file__).resolve().parents[1] / "sounds" / "lake.wav"
    path.write_bytes(chunk(b"RIFF", body))


if __name__ == "__main__":
    breeze()
    for i, t in enumerate([.31, 1.59, 2.45, 4.68, 6.03, 7.98, 9.43, 10.37, 12.58, 14.33, 15.84]):
        side = .58 * np.sin(i * 2.24) + rng.uniform(-.14, .14)
        lap(t, side, rng.uniform(.76, 1.17), rng.uniform(.82, 1.36))
    # Two brief, distant calls in the still water between sets of ripples.
    bird(3.84, -.36, .116, [(0, .122, 2240, -315, 574), (.153,.09, 1910, 452, 161),
                             (.292,.097, 2310, -442, 210)])
    bird(11.62, .53, .096, [(0, .146, 1740, 173, 712), (.227,.134, 2113, -547, 64)])
    write_wav()
