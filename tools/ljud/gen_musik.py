"""LAST FIRE — musiken med ACE-Step (lokalt, Apache 2.0). Instrumental nordisk folkmusik och mörk ambient.

  D:/GamesProjects/ai-ljud/venv-ace/Scripts/python tools/ljud/gen_musik.py         alla → tools/ljud/ut-musik/<namn>_<k>.wav
  ... gen_musik.py natt                                                              bara den
  --n 2  varianter per låt (tools/ljud/valj.py väljer)

Tar det delade låset D:/GamesProjects/_lock/heavy.lock (en tung process åt gången) och kör med BelowNormal-prioritet.
"""
import os
import sys
import json
import time

import soundfile as sf
import torchaudio

HERE = os.path.dirname(os.path.abspath(__file__))
UT = os.path.join(HERE, "ut-musik")
LOCK = r"D:\GamesProjects\_lock\heavy.lock"
sys.path.insert(0, r"D:\GamesProjects\ai-ljud\ACE-Step")


def _spara(path, wav, sample_rate, **kw):
    """torchaudio.save kräver torchcodec i nya torchaudio; skriv med soundfile i stället."""
    x = wav.detach().float().cpu().numpy()
    sf.write(str(path), x.T if x.ndim == 2 else x, int(sample_rate), subtype="PCM_16")


torchaudio.save = _spara

BAS = "instrumental, video game soundtrack, nordic folk, dark fantasy, scandinavian forest, cinematic"
# namn: (prompt, sekunder)
LATAR = {
    "meny": (f"{BAS}, campfire at night, nyckelharpa melody, soft hurdy gurdy drone, low male choir humming, slow frame drum, "
             "haunting and beautiful, melancholic, D minor, 72 bpm", 110),
    "dag": (f"{BAS}, peaceful daytime exploration, acoustic guitar fingerpicking, wooden flute melody, warm soft strings, "
            "light hand percussion, hopeful, G major, 88 bpm", 120),
    "natt": (f"{BAS}, dark ambient, tense night, low drones, eerie bowed strings, distant slow war drums, whispering textures, "
             "suspense, horror, C minor, 64 bpm", 120),
    "strid": (f"{BAS}, epic battle, pounding viking war drums, aggressive staccato strings, hurdy gurdy riff, throat singing, "
              "intense, E minor, 132 bpm", 95),
    "sista": (f"{BAS}, epic final battle, huge choir, massive taiko and frame drums, soaring nyckelharpa, heroic and desperate, "
              "A minor, 110 bpm", 120),
}


def lock():
    w = 0
    while True:
        try:
            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            with os.fdopen(fd, "w") as f:
                json.dump({"pid": os.getpid(), "label": "lastfire musik (ace-step)", "t": time.time()}, f)
            return
        except FileExistsError:
            try:
                if time.time() - json.load(open(LOCK)).get("t", 0) > 3 * 3600:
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
    args = [a for a in sys.argv[1:] if not a.startswith("--") and not a.isdigit()]
    n = int(sys.argv[sys.argv.index("--n") + 1]) if "--n" in sys.argv else 2
    namn = args or list(LATAR)
    os.makedirs(UT, exist_ok=True)
    try:
        import psutil
        psutil.Process().nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
    except Exception:
        pass
    lock()
    try:
        from acestep.pipeline_ace_step import ACEStepPipeline
        pipe = ACEStepPipeline(checkpoint_dir="", dtype="bfloat16", torch_compile=False, cpu_offload=True, overlapped_decode=True)
        for nm in namn:
            prompt, sek = LATAR[nm]
            for k in range(n):
                pipe(audio_duration=float(sek), prompt=prompt, lyrics="[instrumental]", infer_step=60, guidance_scale=15,
                     scheduler_type="euler", cfg_type="apg", omega_scale=10, manual_seeds=[(sum(map(ord, nm)) * 1009 + k * 7919) % 2**31],
                     guidance_interval=0.5, guidance_interval_decay=0.0, min_guidance_scale=3,
                     use_erg_tag=True, use_erg_lyric=False, use_erg_diffusion=True, oss_steps=None,
                     save_path=os.path.join(UT, f"{nm}_{k + 1}.wav"))
                print("ok", nm, k + 1, flush=True)
    finally:
        unlock()


if __name__ == "__main__":
    main()
