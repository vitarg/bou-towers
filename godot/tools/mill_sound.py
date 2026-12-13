"""Generate Golden Mills from scratch. Python 3 and NumPy only."""
from pathlib import Path
import struct
import numpy as np


RATE = 14_000
N = round(16.5 * RATE)
TAU = np.pi * 2
rng = np.random.default_rng(216435)
mix = np.zeros((2, N))


def band(length, center, width):
    """Periodic noise shaped in octaves, rolled off before Nyquist."""
    hz = np.fft.rfftfreq(length, 1 / RATE)
    shape = np.exp(-.5 * (np.log2(np.maximum(1, hz) / center) / width)**2)
    shape *= np.clip((hz - 41) / 58, 0, 1) * np.clip((6330 - hz) / 950, 0, 1)
    y = np.fft.irfft(shape * np.fft.rfft(rng.standard_normal(length)), n=length)
    return y / np.std(y)


def place(start, pan, samples):
    # Wrap every sound onto one continuous ring. Keep short transients
    # phase-aligned between channels for playback on a single speaker.
    ix = (round(start * RATE) + np.arange(samples.size)) % N
    angle = np.pi * (1 + pan) / 4
    mix[0, ix] += samples * np.cos(angle)
    mix[1, ix] += samples * np.sin(angle)


def stream():
    phase = TAU * np.arange(N) / N
    current = 1 + .11 * np.sin(3 * phase) + .06 * np.cos(7 * phase)
    bed = .095 * band(N, 223, .76) + .105 * band(N, 719, .84)
    for channel in mix:
        channel += current * (bed + .069 * band(N, 343, .92))
        channel += .049 * band(N, 1720, .74)
    # Small air pockets rise through the outflow.
    for _ in range(1650):
        hz = np.exp(rng.uniform(np.log(279), np.log(2830)))
        decay = rng.uniform(.007, .019) * (700 / hz)**.55
        t = np.arange(round(7 * decay * RATE)) / RATE
        y = np.sin(TAU * hz * t * (1 + .034 * t / decay))
        y *= (1 - np.exp(-t / .0017)) * np.exp(-t / decay)
        place(rng.uniform(0, N / RATE), rng.uniform(-.86, .86), y * rng.uniform(.075, .26))


def wheel():
    # Two turns. Each board retains its own weight as the current varies.
    weights = rng.uniform(.64, 1.24, 12)
    for i in range(24):
        start = (i + .19) * N / (24 * RATE) + rng.uniform(-.019, .019)
        weight = weights[i % 12] * rng.uniform(.86, 1.09)
        side = rng.uniform(-.36, -.16)
        t = np.arange(8192) / RATE
        # Hollow timber under load, then the short wash over the blade.
        phase = TAU * t * rng.uniform(135, 146)
        wood = np.sin(phase) + .69 * np.sin(1.84 * phase) + .34 * np.sin(3.43 * phase)
        wood += .42 * band(t.size, 344, .62)
        wood *= (1 - np.exp(-t / .007)) * np.exp(-t / .073)
        place(start, side, .27 * weight * wood)
        wash = .156 * band(t.size, 418, .58) * np.exp(-.5 * ((t - .10) / .062)**2)
        wash += .084 * band(t.size, 1370, .69) * np.exp(-.5 * ((t - .19) / .105)**2)
        place(start + .023, side + .18, weight * wash * (1 - np.exp(-t / .018)))
        if i % 6 == 2:
            # Friction at the axle, pitched below most action cues.
            creak = .146 * band(t.size, rng.uniform(258, 297), .085)
            creak += .076 * band(t.size, 511, .115)
            creak *= .77 + .23 * np.sin(TAU * (21 * t + 26 * t**2))
            place(start - .289, side, creak * np.sin(np.pi * t * RATE / t.size)**3)


def wheat():
    # Soft gusts move across the two banks between individual stalks.
    for start, side in [(1.34, .71), (6.28, -.63), (10.62, .68), (15.48, -.72)]:
        n = 32768
        env = np.sin(np.pi * np.arange(n) / n)**3
        gust = .072 * band(n, 2120, .65) + .035 * band(n, 3907, .39)
        place(start, side, env * gust)
        for _ in range(53):
            offset = rng.integers(n)
            rustle = band(1024, rng.uniform(2040, 3890), .54)
            rustle *= np.sin(np.pi * np.arange(1024) / 1024)**3
            place(start + offset / RATE, side, .078 * env[offset] * rustle)


def chunk(tag, data):
    return tag + struct.pack("<I", len(data)) + data


def write_wav():
    y = np.tanh(mix * .94)
    y -= y.mean(axis=1, keepdims=True)
    y *= .096 / np.sqrt(np.mean(y * y))
    # Pick a quiet splice close to zero in both ears, preserving the ring.
    cost = sum(np.sum(np.roll(y, i, axis=1)**2, axis=0) for i in (-1, 0, 1))
    y = np.roll(y, -int(cost.argmin()), axis=1)
    assert np.max(np.abs(y)) < .9
    pcm = np.rint(np.column_stack((y, y[:, :1])).T * 32767).astype("<i2")
    fmt = struct.pack("<HHIIHH", 1, 2, RATE, RATE*4, 4, 16)
    loop = struct.pack("<15I", 0, 0, 10**9 // RATE, 60, 0, 0, 0, 1, 0, 0, 0, 0, N, 0, 0)
    body = b"WAVE" + chunk(b"fmt ", fmt) + chunk(b"data", pcm.tobytes()) + chunk(b"smpl", loop)
    path = Path(__file__).resolve().parents[1] / "sounds" / "mill.wav"
    path.write_bytes(chunk(b"RIFF", body))


if __name__ == "__main__":
    stream()
    wheel()
    wheat()
    write_wav()
