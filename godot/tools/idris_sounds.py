"""Generate Idris' two mono skill cues with the event-sound helpers (NumPy)."""
import numpy as np

from event_sounds import air, flutter, puff, save, seconds, wood


def chime():
    # One clapper contact on a bronze signal bell.
    t = seconds(.54)
    x = np.maximum(0, t - .014)
    strike = 1 - np.exp(-x/.002)
    y = .37 * air(t, 1380) * puff(t, .022, .007)
    for hz, decay, gain in [(322, .124, .73), (654, .114, 1.0),
                            (788, .088, .52), (974, .071, .35),
                            (1314, .061, .23), (1948, .038, .19)]:
        y += strike * gain * np.exp(-x / decay) * np.sin(2 * np.pi * hz * x)
    save("chime", y, .069)


def beacon():
    # Plant the marker, then let its pennant unfold.
    t = seconds(.39)
    y = wood(t, .029, 196) + .58 * flutter(t, .175)
    save("beacon", y, .078)


if __name__ == "__main__":
    chime()
    beacon()
