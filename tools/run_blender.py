"""SANDDUNDER — kör ett Blender-skript headless, en tung process åt gången på hela datorn.

    python -I tools/run_blender.py Art/blender/props/_smoke.py [-- extra args]

Regler (PocketBot delar datorn, se memory feedback_tunga-jobb-pocketbot):
  * Låset D:/GamesProjects/_lock/heavy.lock delas med Unreal (tools/wd.sh) och andra projekt:
    bara EN tung process åt gången. Vi väntar tills låset är ledigt.
  * Processen körs med prioriteten BelowNormal.
  * Minnesvakt: över WD_BLENDER_MAX_GB (standard 6 GB) dödas körningen.
  * Ingen tidsgräns (Carl 2026-10-29): förhandsbilder och samma minnestak dygnet runt.
  * Loggen hamnar i Saved/Blender/<skript>.log, sista raderna skrivs ut.
"""
import os
import sys
import time
import json
import subprocess
import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLENDER = r"D:\Tools\blender-4.5.15-windows-x64\blender.exe"
LOCK_DIR = r"D:\GamesProjects\_lock"
LOCK = os.path.join(LOCK_DIR, "heavy.lock")
STALE_S = 3 * 3600


def pid_alive(pid):
    try:
        out = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True).stdout
        return str(pid) in out
    except Exception:
        return True


def ue_running():
    """Kör någon Unreal (editor eller kommandorad, vilket projekt som helst)? En process som redan har avslutats men
    ligger kvar i listan (en tråd som fastnat efter en krasch vid avslut) räknas inte."""
    ps = ("@(Get-Process -Name UnrealEditor,UnrealEditor-Cmd -ErrorAction SilentlyContinue | "
          "Where-Object { try { -not $_.HasExited } catch { $true } }).Count")
    try:
        out = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, timeout=30).stdout.strip()
        return int(out or "0") > 0
    except Exception:
        try:
            out = subprocess.run(["tasklist", "/FI", "IMAGENAME eq UnrealEditor.exe", "/NH"], capture_output=True, text=True).stdout
            return "UnrealEditor" in out
        except Exception:
            return False


def acquire(label):
    os.makedirs(LOCK_DIR, exist_ok=True)
    waited = 0
    while True:
        # aldrig Blender samtidigt som Unreal, inte heller nattetid (PocketBot-regeln: alltid högst EN tung process)
        if os.environ.get("WD_ALLOW_HEAVY") != "1" and ue_running():
            if waited % 60 == 0:
                print(f"run_blender: väntar på att Unreal ska stänga ({waited // 60} min)", flush=True)
            time.sleep(10)
            waited += 10
            continue
        try:
            fd = os.open(LOCK, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            with os.fdopen(fd, "w") as f:
                json.dump({"pid": os.getpid(), "label": label, "t": time.time()}, f)
            return
        except FileExistsError:
            try:
                info = json.load(open(LOCK))
                stale = (time.time() - info.get("t", 0)) > STALE_S or not pid_alive(info.get("pid", 0))
            except Exception:
                stale = (time.time() - os.path.getmtime(LOCK)) > STALE_S
            if stale:
                print("run_blender: gammalt lås tas bort", flush=True)
                try:
                    os.remove(LOCK)
                except OSError:
                    pass
                continue
            if waited % 60 == 0:
                print(f"run_blender: väntar på låset ({info.get('label', '?')}) {waited // 60} min", flush=True)
            time.sleep(5)
            waited += 5


def release():
    try:
        info = json.load(open(LOCK))
        if info.get("pid") == os.getpid():
            os.remove(LOCK)
    except Exception:
        pass


def rss_gb(pid):
    """Arbetsminne i GB f\u00f6r processen OCH dess barn (tasklist g\u00e5r inte att tolka p\u00e5 svensk Windows \u2014 Get-Process g\u00f6r det)."""
    try:
        cmd = (f"$ids = @({pid}); $ids += (Get-CimInstance Win32_Process -Filter 'ParentProcessId={pid}' | Select-Object -ExpandProperty ProcessId); "
               f"$s = 0; foreach ($i in $ids) {{ try {{ $s += (Get-Process -Id $i -ErrorAction Stop).WorkingSet64 }} catch {{}} }}; [Console]::Out.Write($s)")
        out = subprocess.run(["powershell", "-NoProfile", "-Command", cmd], capture_output=True, text=True, timeout=20).stdout.strip()
        return int(float(out)) / (1024 ** 3) if out else 0.0
    except Exception:
        return 0.0


_RSS_FAILS = 0


def rss_gb_checked(pid):
    """Som rss_gb, men larmar om vakten inte f\u00e5r n\u00e5got v\u00e4rde (d\u00e5 hellre stoppa \u00e4n att l\u00e5ta en skenande k\u00f6rning forts\u00e4tta)."""
    global _RSS_FAILS
    g = rss_gb(pid)
    if g <= 0.0:
        _RSS_FAILS += 1
        if _RSS_FAILS >= 6:
            print("run_blender: minnesvakten f\u00e5r inga v\u00e4rden \u2014 avbryter f\u00f6r s\u00e4kerhets skull", flush=True)
            return 1e9
    else:
        _RSS_FAILS = 0
    return g


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return 2
    script = os.path.abspath(args[0])
    extra = args[1:]
    if extra and extra[0] == "--":
        extra = extra[1:]
    max_gb = float(os.environ.get("WD_BLENDER_MAX_GB", "6"))
    name = os.path.splitext(os.path.basename(script))[0]
    logdir = os.path.join(ROOT, "Saved", "Blender")
    os.makedirs(logdir, exist_ok=True)
    logpath = os.path.join(logdir, name + ".log")
    acquire(f"blender {name}")
    rc = 1
    try:
        cmd = [BLENDER, "-b", "--python", script]
        if extra:
            cmd += ["--"] + extra
        t0 = time.time()
        timeout = float(os.environ.get("WD_BLENDER_TIMEOUT_MIN", "45")) * 60
        with open(logpath, "w", encoding="utf-8", errors="replace") as log:
            p = subprocess.Popen(cmd, stdout=log, stderr=subprocess.STDOUT, cwd=os.path.dirname(script),
                                 creationflags=subprocess.BELOW_NORMAL_PRIORITY_CLASS)
            peak = 0.0
            while p.poll() is None:
                time.sleep(2)
                g = rss_gb_checked(p.pid)
                peak = max(peak, g)
                if g > max_gb:
                    p.kill()
                    print(f"run_blender: DÖDAD — {g:.1f} GB RAM (tak {max_gb} GB)", flush=True)
                    rc = 137
                    break
                if time.time() - t0 > timeout:
                    p.kill()
                    print(f"run_blender: DÖDAD — timeout {timeout / 60:.0f} min", flush=True)
                    rc = 124
                    break
            else:
                rc = p.returncode
        dt = time.time() - t0
        tail = open(logpath, encoding="utf-8", errors="replace").read().splitlines()
        keep = [l for l in tail if any(k in l for k in ("EXPORT", "MANIFEST", "PREVIEW", "REVIEW", "TRIS", "BOUNDS", "Error", "Traceback", "FEL", "rror:", "line "))]
        print("\n".join(keep[-40:] if keep else tail[-25:]))
        print(f"run_blender: {name} klar på {dt:.0f} s, slutkod {rc}, topp {peak:.1f} GB RAM, logg {logpath}", flush=True)
    finally:
        release()
    return rc


if __name__ == "__main__":
    sys.exit(main())
