"""LAST FIRE — lyssnar på de genererade varianterna med AST (AudioSet-klassaren) och väljer de bästa.

  D:/GamesProjects/ai-ljud/venv/Scripts/python tools/ljud/valj.py           effekter + ambiens + musik som finns
  ... valj.py --bara musik       bara musiken      ... valj.py chop amb_rain    bara de namngivna

Varje variant får poäng = högsta sannolikheten bland ljudets målklasser (AudioSet) minus straff för tal och (för
effekter och ambiens) musik. Ljud som spelet vill ha två varianter av (chop_1/chop_2 …) får de två bästa.
Exporten är AAC i m4a, det som både Safari (iOS) och Chrome avkodar:
  effekter  → audio/sfx/<namn>.m4a   (mono 96 kb/s; stötarna stereo 128 kb/s), toppen redan −1 dBFS
  slingor   → audio/loop/<namn>.m4a  (stereo 128 kb/s, loudnorm −20 LUFS så lagren går att blanda)
  musik     → audio/music/<namn>.m4a (stereo 128 kb/s, loudnorm −16 LUFS, 3 s uttoning)
Poängen skrivs till tools/ljud/val.json så valet går att granska.
"""
import os
import io
import sys
import json
import subprocess

import numpy as np

os.environ.setdefault("HF_HUB_OFFLINE", "1")
HERE = os.path.dirname(os.path.abspath(__file__))
ROT = os.path.normpath(os.path.join(HERE, "..", ".."))
UT, UTM = os.path.join(HERE, "ut"), os.path.join(HERE, "ut-musik")
AUDIO = os.path.join(ROT, "audio")
M = "MIT/ast-finetuned-audioset-10-10-0.4593"

# namn: (målklasser – delsträngar av AudioSet-etiketter, antal varianter spelet vill ha, typ)
T = {
    "chop": (["Wood", "Chop", "Thump", "Thunk", "Knock", "Whack", "Crack"], 2, "sfx"),
    "tree_fall": (["Crack", "Creak", "Smash", "Breaking", "Thump", "Wood"], 1, "sfx"),
    "rustle": (["Rustl", "Crumpl", "Crunch", "Tearing", "Rattle"], 2, "sfx"),
    "clank": (["Clang", "Clank", "Clatter", "Clink", "Metal", "Rattle", "Ding"], 2, "sfx"),
    "eat": (["Chewing", "Biting", "Crunch"], 1, "sfx"),
    "feed": (["Fire", "Crackle", "Wood", "Whoosh"], 1, "sfx"),
    "fire_up": (["Fire", "Whoosh", "Crackle"], 1, "sfx"),
    "beacon": (["Fire", "Whoosh"], 1, "sfx"),
    "swing": (["Whoosh", "Whack", "Swish"], 2, "sfx"),
    "hit": (["Thump", "Thunk", "Slap", "Whack", "Punch", "Bang"], 2, "sfx"),
    "hurt": (["Thump", "Thunk", "Slap", "Whack", "Punch", "Bang"], 2, "sfx"),
    "down": (["Thump", "Thunk", "Boom", "Bang"], 1, "sfx"),
    "poof": (["Whoosh", "Hiss"], 2, "sfx"),
    "growl": (["Growl", "Roar", "Snarl"], 2, "sfx"),
    "goblin": (["Growl", "Scream", "Squeal", "Hiss", "Snarl", "Screech"], 1, "sfx"),
    "roar": (["Roar", "Growl"], 1, "sfx"),
    "horn": (["Bugle", "Brass", "French horn", "Foghorn", "Didgeridoo"], 1, "sfx"),
    "twang": (["Twang", "Whoosh", "Arrow"], 1, "sfx"),
    "chest": (["Creak", "Coin", "Jingle", "Squeak"], 1, "sfx"),
    "craft": (["Hammer", "Knock", "Wood", "Thunk", "Tap"], 1, "sfx"),
    "coins": (["Coin", "Jingle", "Clink"], 1, "sfx"),
    "scream": (["Scream", "Shriek", "Squeal", "Yell", "Howl"], 1, "sfx"),
    "wolf": (["Howl"], 1, "sfx"),
    "ui_click": (["Click", "Knock", "Tick", "Wood", "Tap", "Thunk"], 1, "sfx"),
    "ui_open": (["Rustl", "Whoosh", "Paper", "Crumpling", "Shuffl"], 1, "sfx"),
    "sting_night": (["Music", "Drum", "Orchestra", "Ambient music", "Drone"], 1, "sting"),
    "sting_dawn": (["Music", "Orchestra", "Choir", "String"], 1, "sting"),
    "sting_quest": (["Music", "Brass", "Drum", "Orchestra"], 1, "sting"),
    "sting_chapter": (["Music", "Drum", "Choir", "Orchestra", "Hurdy"], 1, "sting"),
    "sting_lose": (["Music", "Cello", "Orchestra", "Sad music", "Drone"], 1, "sting"),
    "steps": (["Walk, footsteps"], 1, "loop"),
    "amb_fire": (["Fire", "Crackle"], 1, "loop"),
    # thunder, amb_wind, amb_rain, amb_storm, amb_day, amb_night, owl, crow, bird*, twig kommer sedan 0.7.1 från riktiga inspelningar: tools/ljud/kalla.py
    # skogen runt spelaren (0.7.1)
    # Rået (0.7.1)
    "rae_moan": (["Growl", "Groan", "Roar", "Moan", "Howl"], 2, "sfx"),
    "rae_breath": (["Breathing", "Pant", "Gasp", "Wheeze", "Snort"], 1, "sfx"),
    "rae_growl": (["Growl", "Roar", "Snarl"], 2, "sfx"),
    "rae_knock": (["Knock", "Wood", "Thump", "Tap"], 1, "sfx"),
    "rae_snap": (["Crack", "Breaking", "Snap", "Wood"], 2, "sfx"),
    "rae_shriek": (["Scream", "Shriek", "Screech", "Squeal"], 2, "sfx"),
    "rae_hit": (["Growl", "Snarl", "Roar", "Slap", "Whack", "Bite"], 1, "sfx"),
    "rae_drone": (["Drone", "Scary music", "Ambient music", "Music"], 1, "sting"),
}
# skogens bädd: bort med mullret under 200 Hz (mikrofonvind) så fåglarna och syrsorna hörs
HOGPASS = {}   # (amb_day/amb_night görs nu av kalla.py)
MUSIK = ["meny", "dag", "natt", "strid", "sista"]
# Handval som går före AST-poängen (AST hör inte stil): meny_2 klassas som heavy metal, meny_1 är akustisk gitarr.
TVINGA = {"meny": ["meny_1.wav"]}

_fe = _m = None


def model():
    global _fe, _m
    if _m is None:
        import torch
        from transformers import ASTFeatureExtractor, ASTForAudioClassification
        torch.set_num_threads(4)
        _fe = ASTFeatureExtractor.from_pretrained(M)
        _m = ASTForAudioClassification.from_pretrained(M).eval()
    return _fe, _m


def decode(path):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"], capture_output=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


def probs(x, win=6.0):
    """Medelsannolikhet per AudioSet-klass över fönster (sigmoid – flera klasser samtidigt)."""
    import torch
    fe, m = model()
    L = int(16000 * win)
    starts = [0] if len(x) <= L else list(range(0, len(x) - L // 2, L // 2))[:12]
    P = []
    for s in starts:
        inp = fe(x[s: s + L], sampling_rate=16000, return_tensors="pt")
        with torch.no_grad():
            P.append(torch.sigmoid(m(**inp).logits)[0].numpy())
    return np.mean(P, axis=0)


def klass(p, delar):
    lab = model()[1].config.id2label
    best, namn = 0.0, ""
    for i, l in lab.items():
        if any(d.lower() in l.lower() for d in delar) and p[i] > best:
            best, namn = float(p[i]), l
    return best, namn


def poang(path, mal, typ):
    x = decode(path)
    if len(x) < 1600 or float(np.sqrt(np.mean(x ** 2))) < 0.004:
        return -1.0, {"fel": "tyst"}
    p = probs(x)
    s, bast = klass(p, mal)
    tal, _ = klass(p, ["Speech", "Conversation", "Narration", "Babbling", "Singing", "Rapping"])
    straff = 0.9 * tal
    mus = 0.0
    if typ in ("sfx", "loop"):
        mus, _ = klass(p, ["Music"])
        straff += 0.6 * mus
    elif typ == "musik":
        sang, _ = klass(p, ["Singing", "Vocal music", "Choir", "Speech", "Rapping"])
        straff = 0.8 * sang
    return s - straff, {"mal": round(s, 3), "klass": bast, "tal": round(tal, 3), "musik": round(mus, 3)}


def ff(src, dst, *filt, ch=1, kbps=96):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    args = ["ffmpeg", "-v", "error", "-y", "-i", src]
    if filt:
        args += ["-af", ",".join(filt)]
    args += ["-ac", str(ch), "-ar", "44100", "-c:a", "aac", "-b:a", f"{kbps}k", "-movflags", "+faststart", dst]
    subprocess.run(args, check=True)


def langd(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    bara = sys.argv[sys.argv.index("--bara") + 1] if "--bara" in sys.argv else None
    args = [a for a in args if a != bara]
    try:
        import psutil
        psutil.Process().nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
    except Exception:
        pass
    valfil = os.path.join(HERE, "val.json")
    val = json.load(open(valfil, encoding="utf-8")) if os.path.exists(valfil) else {}
    jobb = []
    if bara != "musik":
        jobb += [(n, T[n], UT) for n in (args or T) if n in T]
    if bara != "sfx":
        jobb += [(n, ([], 1, "musik"), UTM) for n in (args or MUSIK) if n in MUSIK]
    for nm, (mal, antal, typ), mapp in jobb:
        var = sorted(f for f in os.listdir(mapp) if f.startswith(nm + "_") and f[len(nm) + 1:-4].isdigit() and f.endswith(".wav")) if os.path.isdir(mapp) else []
        if not var:
            print("saknas", nm)
            continue
        res = []
        for f in var:
            s, info = poang(os.path.join(mapp, f), mal or ["Music"], typ)
            res.append((s, f, info))
        res.sort(key=lambda r: -r[0])
        val[nm] = [{"fil": f, "poang": round(s, 3), **info} for s, f, info in res]
        valda = [r for f in TVINGA.get(nm, []) for r in res if r[1] == f] or res[:antal]
        for k, (s, f, info) in enumerate(valda):
            src = os.path.join(mapp, f)
            ut = f"{nm}_{k + 1}" if antal > 1 else nm
            if typ == "sfx":
                ff(src, os.path.join(AUDIO, "sfx", ut + ".m4a"), ch=1, kbps=96)
            elif typ == "sting":
                ff(src, os.path.join(AUDIO, "sfx", ut + ".m4a"), ch=2, kbps=128)
            elif typ == "loop":
                hp = [f"highpass=f={HOGPASS[nm]}:poles=2", f"highpass=f={HOGPASS[nm]}:poles=2"] if nm in HOGPASS else []
                ff(src, os.path.join(AUDIO, "loop", ut + ".m4a"), *hp, "loudnorm=I=-20:TP=-1.5:LRA=11", ch=1 if nm == "steps" else 2, kbps=96 if nm == "steps" else 128)
            else:
                d = langd(src)
                ff(src, os.path.join(AUDIO, "music", ut + ".m4a"), "afade=t=in:d=0.4", f"afade=t=out:st={max(0, d - 3):.2f}:d=3",
                   "loudnorm=I=-16:TP=-1.5:LRA=11", ch=2, kbps=128)
        print(f"{nm:14s} → {', '.join(f for _, f, _ in valda)}   " + "  ".join(f"{f[len(nm) + 1:-4]}:{s:+.2f}" for s, f, _ in res)
              + f"   [{valda[0][2].get('klass', '')}]", flush=True)
    json.dump(val, open(valfil, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
