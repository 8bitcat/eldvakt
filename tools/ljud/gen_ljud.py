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
    # skogens bädd (0.7.1): de första blev mest mullrande mikrofonvind, så fåglarna och syrsorna drunknade
    "amb_day": ("Calm quiet nordic pine forest ambience in daytime, soft rustling pine needles and leaves, distant faint songbirds, airy, close detailed field recording",
                30, 24.0, True, True, False, "microphone wind noise, rumble, low hum, traffic"),
    "amb_night": ("Quiet forest at night, many crickets chirping steadily all around, very faint distant breeze, calm, detailed field recording",
                  30, 24.0, True, True, False, "microphone wind noise, rumble, low hum, traffic, birds"),
    # ---- skogen: enstaka ljud som spelas runt spelaren, åt olika håll (0.7.1)
    "bird": ("A single chaffinch singing one short cheerful song phrase, close and clear, quiet pine forest, field recording", 4, 3.0, False, False, False),
    "bird2": ("A blackbird singing a short melodic phrase in a quiet forest, clear, field recording", 4, 3.0, False, False, False),
    "bird3": ("Small forest birds chirping and twittering briefly, great tit calling, quiet forest, field recording", 4, 3.0, False, False, False),
    "woodpecker": ("Woodpecker drumming rapidly on a hollow tree trunk, a little distant, quiet forest, field recording", 4, 3.0, False, False, False),
    "crow": ("A single crow cawing twice, a little distant, quiet forest, field recording", 4, 3.0, False, False, False),
    "cuckoo": ("A cuckoo calling a few times in a distant forest, field recording", 5, 4.0, False, False, False),
    "twig": ("A single dry twig snapping on the forest floor, sharp wooden crack, close, quiet background", 2, 1.0, False, False, False),
    "creak": ("An old pine tree slowly creaking and groaning in the wind, wooden creak, forest", 5, 4.0, False, False, False),
    "leaves": ("A soft gust of wind rustling through birch leaves, swelling and fading, forest", 5, 4.0, False, False, False),
    "fox": ("A red fox barking and screaming at night in a distant forest, eerie, field recording", 4, 3.0, False, False, False),
    # ---- Rået (0.7.1): skrämmande på riktigt
    "rae_moan": ("Deep inhuman guttural moan of a monster in a dark forest, slow, wet, terrifying horror creature, long reverb", 5, 4.0, False, False, False),
    "rae_breath": ("Heavy slow raspy breathing of a large monster very close, wet deep inhale and exhale, horror creature, intimate, terrifying", 4, 3.2, False, False, False),
    "rae_growl": ("Low menacing guttural growl rumbling, horror monster right behind you, close, terrifying", 4, 3.0, False, False, False),
    "rae_knock": ("Three slow heavy knocks on a hollow wooden tree trunk in a dark silent forest, eerie, distant, reverb", 4, 3.0, False, False, False),
    "rae_snap": ("A heavy branch cracking under the foot of a large creature in a dark forest, close, sharp", 2, 1.2, False, False, False),
    "rae_shriek": ("Horrifying inhuman screeching shriek of a monster lunging to attack, horror movie jump scare, piercing", 3, 2.4, False, False, False),
    "rae_hit": ("Monster claws slashing and a vicious snarling bite, brutal horror attack, flesh tearing, close", 2, 1.4, False, False, False),
    "rae_drone": ("Dark horror tension drone, low dissonant strings and deep sub bass rumble swelling, ominous, something is watching you",
                  9, 8.0, False, True, True),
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
                try:                       # D:/GamesProjects/ai-ljud/DELA-GRAFIKKORTET.md: ett lås vars process är död tas över
                    import psutil
                    dod = not psutil.pid_exists(int(info.get("pid", 0)))
                except Exception:
                    dod = False
                if dod or time.time() - info.get("t", 0) > 3 * 3600:
                    os.remove(LOCK)
                    continue
            except Exception:
                pass
            if w % 600 == 0:
                print(f"väntar på låset {w // 600} min", flush=True)
            time.sleep(0.1)        # kolla ofta: andra släpper låset bara 3–5 s mellan sina ljud (förut 5 s → svalt ut i 52 min)
            w += 1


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
    # Låset tas per ljud och släpps mellan ljuden, så att andra spel (Tornvakt) kan turas om på kortet i stället för
    # att två körningar delar det samtidigt (då tar minnet slut och båda går 5–10 gånger långsammare).
    import torch
    from diffusers import StableAudioPipeline
    pipe = StableAudioPipeline.from_pretrained("stabilityai/stable-audio-open-1.0", torch_dtype=torch.float16).to("cuda")
    sr = pipe.vae.sampling_rate
    for nm in namn:
        # redan gjort (alla varianter finns): hoppa över, så att en avbruten körning kan fortsätta. --om gör om.
        if "--om" not in sys.argv and all(os.path.exists(os.path.join(UT, f"{nm}_{k + 1}.wav")) for k in range(n)):
            print("finns", nm, flush=True)
            continue
        prompt, gen, keep, loop, stereo, mus, *extra = L[nm]
        lock()
        try:
            seed = 4242 + sum(map(ord, nm)) + (1000 if extra else 0)
            g = torch.Generator("cuda").manual_seed(seed)
            neg = (NEG_MUS if mus else NEG) + (", " + extra[0] if extra else "")
            ut = pipe(prompt, negative_prompt=neg, num_inference_steps=steg, audio_end_in_s=float(gen),
                      num_waveforms_per_prompt=n, generator=g).audios
            for k in range(n):
                a = ut[k].float().cpu().numpy()
                if not stereo:
                    a = a.mean(axis=0)
                x = efter(a, sr, keep, loop)
                sf.write(os.path.join(UT, f"{nm}_{k + 1}.wav"), x.T, sr, subtype="PCM_16")
            print("ok", nm, flush=True)
            torch.cuda.empty_cache()
        finally:
            unlock()
        time.sleep(6)          # DELA-GRAFIKKORTET.md: släpp, vänta minst 5 s (den som väntar kollar var 0,1 s)


if __name__ == "__main__":
    main()
