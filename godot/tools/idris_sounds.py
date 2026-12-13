"""Generate Idris' two mono skill cues with the event-sound helpers (NumPy)."""
import numpy as np

from event_sounds import air, knock, puff, save, seconds


def chime():
    # A bronze clapper rebounds on the same metal shell. The weak, faster
    # secondary contacts share the shell's partials rather than a tune.
    t = seconds(.706)
    y = np.zeros_like(t)
    for start, weight in [(.016, 1.0), (.137, .55), (.213, .285)]:
        x = np.maximum(0, t - start)
        strike = weight * (1 - np.exp(-x/.003))
        for hz, decay, gain in [(728, .131, 1.0), (742, .112, .35),
                                (1179, .102, .52), (1748, .064, .33),
                                (2753, .042, .21), (3433, .022, .11)]:
            y += strike * gain * np.exp(-x / decay) * np.sin(2 * np.pi * hz * x)
        y += .15 * weight * air(t, 1920) * puff(t, start + .008, .006)
    y += .14 * air(t, 507, .84) * puff(t, .14, .072)
    save("chime", y, .069)


def beacon():
    # A short intake followed by one grounded impact. A narrow, crackling
    # rush spreads away from the newly marked point, like a beacon flaring.
    t = seconds(.609)
    y = .23 * air(t, 1170, .66) * puff(t, .052, .023)
    y += .90 * knock(t, .097, 200, .12)
    y += .46 * air(t, 397, .38) * puff(t, .163, .055)
    y += .19 * air(t, 687, .52) * puff(t, .211, .082)
    y += .14 * air(t, 1490, .72) * puff(t, .314, .095)
    for start in [.129, .168, .254, .366, .396]:
        y += .17 * air(t, 2280) * puff(t, start, .0045)
    save("beacon", y, .078)


if __name__ == "__main__":
    chime()
    beacon()
