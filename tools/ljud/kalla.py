"""LAST FIRE — vädret ur riktiga inspelningar (BigSoundBank, CC0), i stället för AI-slingorna som lät syntetiska.

  python tools/ljud/kalla.py        → audio/loop/amb_rain|amb_storm|amb_wind.m4a, audio/sfx/thunder_1..4.m4a

Källorna ligger i tools/ljud/kalla/ (se KALLOR.md där). Slingorna får falsk stereo av två bitar ur samma inspelning
med några sekunders förskjutning (regn och vind är brus, så de blir okorrelerade och breda) och en 2 s korsövertoning
i skarven. Behöver bara ffmpeg och numpy, inget grafikkort.
"""
import os
import sys
import subprocess

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
K = os.path.join(HERE, "kalla")
ROT = os.path.normpath(os.path.join(HERE, "..", ".."))
AUDIO = os.path.join(ROT, "audio")
SR = 44100


def bit(fil, a, b):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(a), "-t", str(b - a), "-i", os.path.join(K, fil),
                        "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32).astype(np.float64)


def stereo(fil, a, lang, skift):
    l, r = bit(fil, a, a + lang), bit(fil, a + skift, a + skift + lang)
    n = min(len(l), len(r), int(lang * SR))
    return np.stack([l[:n], r[:n]])


def lika(*xs):
    n = min(x.shape[-1] for x in xs)
    return [x[..., :n] for x in xs]


def slinga(x, f=2.0):
    n = int(f * SR)
    tail = x[:, -n:].copy()
    x = x[:, :-n].copy()
    r = np.sqrt(np.linspace(0, 1, n))
    x[:, :n] = x[:, :n] * r + tail * np.sqrt(1 - r ** 2)
    return x


def ut(x, namn, mapp, *filt, ch=2, kbps=128):
    x = x / (np.max(np.abs(x)) or 1) * 10 ** (-1 / 20)
    tmp = os.path.join(HERE, "ut", f"kalla_{namn}.wav")
    os.makedirs(os.path.dirname(tmp), exist_ok=True)
    import soundfile as sf
    sf.write(tmp, (x.T if x.ndim == 2 else x).astype(np.float32), SR, subtype="PCM_16")
    dst = os.path.join(AUDIO, mapp, namn + ".m4a")
    args = ["ffmpeg", "-v", "error", "-y", "-i", tmp]
    if filt:
        args += ["-af", ",".join(filt)]
    args += ["-ac", str(ch), "-ar", "44100", "-c:a", "aac", "-b:a", f"{kbps}k", "-movflags", "+faststart", dst]
    subprocess.run(args, check=True)
    print("ok", namn, f"{x.shape[-1] / SR:.1f} s", flush=True)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    LN = "loudnorm=I=-20:TP=-1.5:LRA=11"
    # regn: bsb_0740 (Rain and Thunder #2) 40–100 s, jämnt regn utan åska
    regn = stereo("bsb_0740.ogg", 40, 60, 9)
    ut(slinga(regn), "amb_rain", "loop", "highpass=f=60", LN)
    # storm: samma regn, tätare (två lager), och kraftig blåst i träden från bsb_1051 (Wind and tree squeaks)
    regn2 = stereo("bsb_0740.ogg", 46, 60, 13)
    vind = stereo("bsb_1051.ogg", 0, 60, 7)
    regn, regn2, vind = lika(regn, regn2, vind)
    storm = regn * 1.0 + regn2 * 0.7 + vind / (np.max(np.abs(vind)) or 1) * np.max(np.abs(regn)) * 0.9
    ut(slinga(storm), "amb_storm", "loop", "highpass=f=40", LN)
    # blåst: vind i träden från bsb_0904 (Wind in the Trees, prassel i kronorna) med byar från bsb_1051 under
    lov = stereo("bsb_0904.ogg", 0, 36, 5)
    byar = stereo("bsb_1051.ogg", 112, 36, 6)
    lov, byar = lika(lov, byar)
    blast = lov / (np.max(np.abs(lov)) or 1) + byar / (np.max(np.abs(byar)) or 1) * 0.45
    ut(slinga(blast), "amb_wind", "loop", "highpass=f=50", LN)
    # åska: enstaka knallar utan regn (Thunder #1, #6, #9, #11), mono, uttoning sist
    for i, (fil, a, b) in enumerate([("bsb_2718.ogg", 0, 18), ("bsb_3179.ogg", 0, 12), ("bsb_3182.ogg", 0, 25), ("bsb_3184.ogg", 11, 31)], 1):
        x = bit(fil, a, b)
        n = int(1.5 * SR)
        x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
        x[:int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR))
        ut(x, f"thunder_{i}", "sfx", ch=1, kbps=96)

    # ---- skogen (Carl 2026-12-12: riktiga inspelningar i stället för AI där de finns)
    # dag: fågelkör i stereo (bsb_1906 Birds Waking #4, 200–252 s) över en lugn skog (bsb_0100 Forest), 52 s
    kor = np.stack([bit2("bsb_1906.ogg", 200, 252, k) for k in (0, 1)])
    skog = stereo("bsb_0100.ogg", 1, 52, 2)
    kor, skog = lika(kor, skog)
    dag = kor / (np.max(np.abs(kor)) or 1) * 0.55 + skog / (np.max(np.abs(skog)) or 1)
    ut(slinga(dag), "amb_day", "loop", "highpass=f=120", LN)
    # natt: syrsor på en äng (bsb_1880 Campaign at Night #4, 120–180 s), riktig stereo
    natt = np.stack([bit2("bsb_1880.ogg", 120, 180, k) for k in (0, 1)])
    ut(slinga(natt), "amb_night", "loop", "highpass=f=150", LN)
    # enstaka ljud runt spelaren: rödhake (bird), koltrast (bird2), gärdsmyg (bird3), kråka, uggla, kvistar
    EN = {
        "bird": [(f"bsb_{i}.ogg", 0, 99) for i in range(1667, 1674)],
        "bird2": [(f"bsb_{i}.ogg", 0, 99) for i in (3481, 3483, 3485, 3487, 3490, 3491, 3493, 3500, 3502, 3503)],
        "bird3": [("bsb_3559.ogg", 0, 12), ("bsb_3559.ogg", 12, 24), ("bsb_3559.ogg", 24, 35)],
        "crow": [("bsb_3463.ogg", 0, 99), ("bsb_3464.ogg", 0, 99)],
        "owl": [("bsb_1763.ogg", 0, 99), ("bsb_1764.ogg", 0, 99), ("bsb_3460.ogg", 0, 99)],
        "twig": [("bsb_1300.ogg", 0, 99), ("bsb_1299.ogg", 0, 99)],
        # en vindby i lövverket (byarna ur bsb_0659 Wind in a Tree och bsb_0904 Wind in the Trees)
        "leaves": [("bsb_0659.ogg", 62, 70), ("bsb_0904.ogg", 9, 17)],
    }
    namn = []
    for bas, lista in EN.items():
        for k, (fil, a, b) in enumerate(lista, 1):
            x = trim(bit(fil, a, b))
            nm = f"{bas}_{k}"
            ut(x, nm, "sfx", "highpass=f=150", ch=1, kbps=96)
            namn.append(nm)
    print("FILER:", ", ".join(f"'{n}'" for n in namn))


def bit2(fil, a, b, kanal):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(a), "-t", str(b - a), "-i", os.path.join(K, fil),
                        "-af", f"pan=mono|c0=c{kanal}", "-f", "f32le", "-ar", str(SR), "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32).astype(np.float64)


def trim(x, tr=-42):
    """Tystnad före och efter bort (under tr dB under toppen), kort in- och uttoning."""
    m = np.max(np.abs(x)) or 1
    env = np.convolve(np.abs(x), np.ones(441) / 441, mode="same")
    over = np.where(env > m * 10 ** (tr / 20))[0]
    if len(over):
        x = x[max(0, over[0] - int(0.03 * SR)): min(len(x), over[-1] + int(0.25 * SR))].copy()
    fi, fo = int(0.005 * SR), min(int(0.15 * SR), len(x) // 3)
    x[:fi] *= np.linspace(0, 1, fi)
    x[-fo:] *= np.linspace(1, 0, fo)
    return x


if __name__ == "__main__":
    main()
