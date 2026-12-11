"""LAST FIRE — ljudeffekter och ambiens med Stable Audio Open 1.0 (lokalt på grafikkortet).

  D:/GamesProjects/ai-ljud/venv/Scripts/python tools/ljud/gen_ljud.py            alla → tools/ljud/ut/<namn>_<k>.wav
  ... gen_ljud.py chop amb_rain                                                    bara de namngivna
  --n 4  varianter per ljud, --steg 120  diffusionssteg

Tar det delade låset D:/GamesProjects/_lock/heavy.lock (en tung process åt gången på datorn) och kör med
BelowNormal-prioritet. tools/ljud/valj.py lyssnar sedan med AST-modellen och väljer bästa varianten.
Licens: Stability AI Community License – fritt kommersiellt bruk under 1 MUSD i årsintäkter; ljuden är våra.
"""
import os
import sys
import json
import time

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
UT = os.path.join(HERE, "ut")
LOCK = r"D:\GamesProjects\_lock\heavy.lock"
NEG = "low quality, music, melody, speech, voice, talking, distorted, muffled, synthesizer, electronic beeps"
NEG_MUS = "low quality, speech, voice, talking, distorted, noise, hiss"

# namn: (prompt, sekunder att generera, sekunder att behålla, slinga, stereo, musik tillåten)
L = {
    # ---- effekter (mono, korta)
    "chop": ("Axe chopping into a pine tree trunk, single sharp wooden thunk, close up, forest, field recording", 2, 0.5, False, False, False),
    "tree_fall": ("Large pine tree cracking, creaking and falling over, heavy crash and thud on forest ground, field recording", 6, 3.2, False, False, False),
    "rustle": ("Picking berries from a bush, quick rustle of leaves and twigs, close up", 2, 0.6, False, False, False),
    "clank": ("Hitting a pile of rusty scrap metal with an axe, metallic clank and rattle", 2, 0.7, False, False, False),
    "eat": ("Biting into a crunchy apple and chewing, close up, foley", 2, 0.9, False, False, False),
    "feed": ("Throwing wooden logs onto a campfire, logs thud then flames whoosh and flare up, crackling", 4, 2.2, False, False, False),
    "fire_up": ("Huge bonfire flaring up, big whoosh of roaring flames bursting high, crackling embers", 5, 3.0, False, False, False),
    "beacon": ("Large signal fire igniting, oil catches fire with a big whoosh, roaring flames, epic", 5, 3.2, False, False, False),
    "swing": ("Quick whoosh of swinging a heavy axe through the air, swish", 1, 0.45, False, False, False),
    "hit": ("Sword strike hitting a creature, heavy fleshy impact with a thud, combat foley", 2, 0.5, False, False, False),
    "hurt": ("Heavy punch impact to the body, dull thud, combat hit, close", 2, 0.5, False, False, False),
    "down": ("Body collapsing to the forest ground, heavy thud, dark low boom", 3, 1.6, False, False, False),
    "poof": ("Dark magical creature dissolving into smoke, ghostly hiss and whoosh, fantasy", 3, 1.2, False, False, False),
    "growl": ("Monster growl, short creepy snarl of a shadow creature, horror", 2, 1.0, False, False, False),
    "goblin": ("Small evil goblin monster hissing and snarling angrily, high pitched creature growl, fantasy creature sound effect, no voice", 3, 1.1, False, False, False),
    "roar": ("Huge troll monster roaring, deep giant beast roar, powerful, fantasy creature", 5, 2.6, False, False, False),
    "horn": ("Viking war horn blowing in the distance, long low deep horn call echoing through a forest", 6, 4.0, False, False, False),
    "twang": ("Bow string twang releasing an arrow, arrow whoosh flying past", 2, 0.8, False, False, False),
    "chest": ("Opening an old wooden treasure chest, creaky hinge, then coins and metal jingling", 3, 1.8, False, False, False),
    "craft": ("Hammering on wood and metal at a workbench, three hammer hits, crafting", 3, 1.6, False, False, False),
    "coins": ("Small handful of silver coins dropped and jingling, bright metallic clinks", 2, 0.9, False, False, False),
    "scream": ("Terrifying distant creature scream in a dark forest at night, horror, inhuman shriek", 4, 2.2, False, False, False),
    "wolf": ("Lone wolf howling in the distance at night across a forest, long howl, reverb", 7, 5.0, False, False, False),
    "owl": ("Owl hooting at night in a forest, two soft hoots, distant", 4, 2.2, False, False, False),
    "thunder": ("Loud thunder crack overhead followed by a long deep rolling rumble, thunderstorm", 9, 6.0, False, False, False),
    "steps": ("Footsteps walking slowly on dry leaves and grass in a forest, crunching leaves under boots, one person, steady pace, close up foley", 8, 4.0, True, False, False),
    "ui_click": ("Single soft wooden click, small wooden knock, user interface button", 1, 0.25, False, False, False),
    "ui_open": ("Short soft whoosh of a heavy cloth or paper page turning", 1, 0.5, False, False, False),
    # ---- stötar (musik tillåten)
    "sting_night": ("Dark ominous cinematic swell, deep low drone and distant drum boom, horror trailer hit", 7, 5.0, False, True, True),
    "sting_dawn": ("Warm hopeful cinematic swell, soft strings and a gentle choir, sunrise, short", 7, 5.0, False, True, True),
    "sting_quest": ("Short triumphant nordic fanfare, war horns and big drums, victory sting, epic", 6, 4.0, False, True, True),
    "sting_chapter": ("Epic nordic folk fanfare, hurdy gurdy, choir and huge frame drums, triumphant new chapter, cinematic", 9, 7.0, False, True, True),
    "sting_lose": ("Sad dark cinematic ending, low cello and fading drone, defeat", 8, 6.0, False, True, True),
    # ---- ambiens (stereo, slingor)
    "amb_fire": ("Close campfire crackling and popping, burning logs, steady fire, no wind, no music", 24, 18.0, True, True, False),
    "amb_day": ("Peaceful nordic pine forest in daytime, many birds singing, light breeze in the trees, nature ambience", 30, 24.0, True, True, False),
    "amb_night": ("Forest at night, crickets chirping, soft wind in pine trees, calm night ambience, nature", 30, 24.0, True, True, False),
    "amb_wind": ("Strong wind blowing through a pine forest, gusts howling and trees creaking, ambience", 24, 18.0, True, True, False),
    "amb_rain": ("Steady rain falling on forest leaves and ground, close, no thunder, ambience", 24, 18.0, True, True, False),
    "amb_storm": ("Heavy rainstorm with strong wind gusts in a forest, pouring rain, ambience", 24, 18.0, True, True, False),
}


def efter(x, sr, keep, loop):
    """Ut: float32 (kanaler, prover). Tystnad före anslaget bort, längden, slingans korsövertoning, topp −1 dBFS."""
    x = x.astype(np.float64)
    if x.ndim == 1:
        x = x[None]
    x = x - x.mean(axis=1, keepdims=True)
    mono = np.abs(x).max(axis=0)
    if not loop:
        thr = 0.05 * mono.max()
        i = int(np.argmax(mono > thr))
        x = x[:, max(0, i - int(0.005 * sr)):]
    else:
        x = x[:, int(0.5 * sr):]          # början är ofta svag i en genererad slinga
    n = int(keep * sr)
    x = x[:, :n] if x.shape[1] >= n else np.pad(x, ((0, 0), (0, n - x.shape[1])))
    if loop:
        f = int(min(1.5, keep * 0.2) * sr)
        tail = x[:, -f:].copy()
        x = x[:, :-f]
        ramp = np.sqrt(np.linspace(0, 1, f))
        x[:, :f] = x[:, :f] * ramp + tail * np.sqrt(1 - ramp ** 2)
    else:
        f = int(min(0.5, keep * 0.3) * sr)
        x[:, -f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
        fi = int(0.002 * sr)
        x[:, :fi] *= np.linspace(0, 1, fi)
    m = np.max(np.abs(x)) or 1.0
    return (x / m * 10 ** (-1 / 20)).astype(np.float32)


def lock():
    os.makedirs(os.path.dirname(LOCK), exist_ok=True)
    w = 0
    while True:
        try:
            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            with os.fdopen(fd, "w") as f:
                json.dump({"pid": os.getpid(), "label": "lastfire ljud (stable audio)", "t": time.time()}, f)
            return
        except FileExistsError:
            try:
                info = json.load(open(LOCK))
                if time.time() - info.get("t", 0) > 3 * 3600:
                    os.remove(LOCK)
                    continue
            except Exception:
                pass
            if w % 60 == 0:
                print(f"väntar på låset {w // 60} min", flush=True)
            time.sleep(5)
            w += 5


def unlock():
    try:
        if json.load(open(LOCK)).get("pid") == os.getpid():
            os.remove(LOCK)
    except Exception:
        pass


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    n = int(sys.argv[sys.argv.index("--n") + 1]) if "--n" in sys.argv else 4
    steg = int(sys.argv[sys.argv.index("--steg") + 1]) if "--steg" in sys.argv else 120
    args = [a for a in args if not a.isdigit()]
    namn = args or list(L)
    os.makedirs(UT, exist_ok=True)
    try:
        import psutil
        psutil.Process().nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
    except Exception:
        pass
    lock()
    try:
        import torch
        from diffusers import StableAudioPipeline
        pipe = StableAudioPipeline.from_pretrained("stabilityai/stable-audio-open-1.0", torch_dtype=torch.float16).to("cuda")
        sr = pipe.vae.sampling_rate
        for nm in namn:
            prompt, gen, keep, loop, stereo, mus = L[nm]
            seed = 4242 + sum(map(ord, nm))
            g = torch.Generator("cuda").manual_seed(seed)
            ut = pipe(prompt, negative_prompt=NEG_MUS if mus else NEG, num_inference_steps=steg, audio_end_in_s=float(gen),
                      num_waveforms_per_prompt=n, generator=g).audios
            for k in range(n):
                a = ut[k].float().cpu().numpy()
                if not stereo:
                    a = a.mean(axis=0)
                x = efter(a, sr, keep, loop)
                sf.write(os.path.join(UT, f"{nm}_{k + 1}.wav"), x.T, sr, subtype="PCM_16")
            print("ok", nm, flush=True)
    finally:
        unlock()


if __name__ == "__main__":
    main()
