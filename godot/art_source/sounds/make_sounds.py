"""Makes every sound of the game from noise and tones, so none needs a licence.

    python make_sounds.py <game's assets/sounds folder>
"""
import math
import random
import struct
import sys
import wave
from pathlib import Path

RATE = 22050


def low_pass(samples, hertz):
    share = 1 - math.exp(-2 * math.pi * hertz / RATE)
    held, out = 0.0, []
    for s in samples:
        held += share * (s - held)
        out.append(held)
    return out


def shot(seconds, boom, bright, tail, seed):
    """A crack of noise, a falling thump, and an echo from the street."""
    chance = random.Random(seed)
    count = int(seconds * RATE)
    crack = low_pass([chance.uniform(-1, 1) * math.exp(-i / RATE * 55) for i in range(count)], bright)
    body = low_pass([chance.uniform(-1, 1) * math.exp(-i / RATE * 16) for i in range(count)], bright * 0.3)
    echo = low_pass([chance.uniform(-1, 1) * math.exp(-i / RATE * tail) * min(1, i / RATE * 20) for i in range(count)], 900)
    out, angle = [], 0.0
    for i in range(count):
        t = i / RATE
        angle += 2 * math.pi * boom * (0.4 + math.exp(-t * 30)) / RATE
        out.append(crack[i] * 1.3 + body[i] * 1.6 + math.sin(angle) * math.exp(-t * 18) * 0.9 + echo[i] * 0.5)
    return out


def clicks(times, seconds, seed):
    """Metal parts: short ringing ticks at the given moments."""
    chance = random.Random(seed)
    out = [0.0] * int(seconds * RATE)
    for at, pitch, loud in times:
        for i in range(int(0.07 * RATE)):
            t = i / RATE
            ring = math.sin(2 * math.pi * pitch * t) + 0.6 * math.sin(2 * math.pi * pitch * 2.7 * t)
            out[int(at * RATE) + i] += loud * math.exp(-t * 70) * (0.5 * ring + chance.uniform(-1, 1))
    return out


def thud(seconds, pitch, seed):
    chance = random.Random(seed)
    noise = low_pass([chance.uniform(-1, 1) for _ in range(int(seconds * RATE))], 700)
    return [math.exp(-i / RATE * 28) * (math.sin(2 * math.pi * pitch * i / RATE) + noise[i]) for i in range(len(noise))]


def tone(steps, each):
    out = []
    for pitch in steps:
        out += [math.sin(2 * math.pi * pitch * i / RATE) * math.exp(-i / RATE * 9) for i in range(int(each * RATE))]
    return out


def engine(seconds, cycles, seed):
    """One turn of an engine after another, uneven like a real one. Ends where it begins, so it can loop."""
    chance = random.Random(seed)
    count = int(seconds * RATE)
    loud = [1 + chance.uniform(-0.15, 0.15) for _ in range(cycles)]
    out = []
    for i in range(count):
        turn = i / count * cycles
        part = turn % 1
        pulse = math.exp(-part * 7) * math.sin(2 * math.pi * part * 3) * loud[int(turn)]
        out.append(pulse + 0.35 * math.sin(2 * math.pi * turn) + 0.15 * math.sin(4 * math.pi * turn + 1))
    return low_pass(out + out, 1400)[count:]


def noise_loop(seconds, low, high, seed):
    """Tyres: a band of noise that ends where it begins."""
    chance = random.Random(seed)
    count = int(seconds * RATE)
    noise = [chance.uniform(-1, 1) for _ in range(count)]
    bright = low_pass(noise + noise, high)[count:]
    dull = low_pass(noise + noise, low)[count:]
    return [b - d for b, d in zip(bright, dull)]


def crash(seed):
    metal = clicks([(0.0, 410, 1.0), (0.03, 730, 0.8), (0.07, 540, 0.6), (0.16, 980, 0.3), (0.27, 1300, 0.2)], 0.6, seed)
    bang = shot(0.6, 70, 2400, 10, seed)
    return [m * 0.7 + b for m, b in zip(metal, bang)]


def save(folder, name, samples, loud, loops=False):
    peak = max(abs(s) for s in samples)
    fade = int(0.01 * RATE) # No click where a sound ends
    count = len(samples)
    data = [int(32767 * loud * s / peak * (1 if loops else min(1, (count - i) / fade))) for i, s in enumerate(samples)]
    with wave.open(str(folder / f"{name}.wav"), "wb") as file:
        file.setparams((1, 2, RATE, count, "NONE", ""))
        file.writeframes(struct.pack(f"<{count}h", *data))
    print(name, f"{count / RATE:.2f} s")


if __name__ == "__main__":
    out = Path(sys.argv[1])
    save(out, "rifle", shot(0.55, 95, 5200, 9, 1), 0.85)
    save(out, "smg", shot(0.35, 130, 6500, 13, 2), 0.7)
    save(out, "shotgun", shot(0.8, 62, 3600, 6, 3), 0.95)
    save(out, "sniper", shot(1.1, 70, 4800, 4, 4), 0.95)
    save(out, "pistol", shot(0.4, 150, 5800, 12, 5), 0.75)
    save(out, "reload", clicks([(0.05, 1500, 0.7), (0.55, 1100, 1.0), (0.63, 1900, 0.5)], 0.75, 6), 0.5)
    save(out, "empty", clicks([(0.0, 2300, 1.0)], 0.1, 7), 0.4)
    save(out, "hurt", thud(0.25, 90, 8), 0.7)
    save(out, "hit", clicks([(0.0, 3200, 1.0)], 0.08, 9), 0.4)
    save(out, "eliminated", tone([660, 990], 0.14), 0.4)
    save(out, "engine", engine(1.0, 32, 10), 0.6, loops=True)
    save(out, "skid", noise_loop(0.8, 900, 2600, 11), 0.5, loops=True)
    save(out, "crash", crash(12), 0.9)
    save(out, "explosion", shot(2.2, 42, 1500, 2.4, 13), 0.98)
    save(out, "door", thud(0.22, 130, 14), 0.5)
    save(out, "pickup", tone([520, 780], 0.07), 0.35)
    save(out, "heal", tone([440, 550, 660, 880], 0.11), 0.4)
    save(out, "round_start", tone([440, 440, 880], 0.22), 0.45)
    save(out, "round_won", tone([523, 659, 784, 1047, 784, 1047], 0.16), 0.45)
