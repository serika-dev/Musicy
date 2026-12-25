"""Musicy vocal removal worker.

Asks Musicy for a song, removes the vocals, uploads the instrumental and its
streaming tiers, and repeats. See README.md for setup.

The model lives in a child process that is started for the first job and ended
when the queue runs dry, so an idle worker uses no GPU memory, and a crash or
hang in the model never takes the worker down with it.
"""
import fcntl
import logging
import multiprocessing as mp
import os
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import requests

MODEL = "vocals_mel_band_roformer.ckpt"
RATE = 44100
# The model peaks at 2.1 GB; leave some room for the desktop.
NEED_VRAM_MB = 2600
POLL_SEC = 20
UNLOAD_AFTER_SEC = 120

log = logging.getLogger("vocals")


class Stop(Exception):
    """The machine is shutting down, or the service was stopped."""


class Lost(Exception):
    """The job isn't ours any more."""


class Busy(Exception):
    """Something else needs the GPU right now."""


# ─── The model (child process) ───────────────────────────────────────────────


def model_process(conn, model_dir: str):
    signal.signal(signal.SIGINT, signal.SIG_IGN)
    signal.signal(signal.SIGTERM, signal.SIG_DFL)
    os.environ["TQDM_DISABLE"] = "1"
    import numpy as np
    import soundfile as sf
    import torch
    from audio_separator.separator import Separator

    def separate(model, src: str, dst: str) -> dict:
        mix = sf.read(src, dtype="float32", always_2d=True)[0]
        stems = model.separate(mix.copy(), return_numpy=True)
        voice = next(v for k, v in stems.items() if k.lower() == "vocals")
        if abs(len(voice) - len(mix)) > RATE // 10:
            raise RuntimeError(f"got {len(voice)} samples for {len(mix)}")
        n = min(len(voice), len(mix))
        out = mix.copy()
        # What's left of the song without the voice keeps its exact timing.
        out[:n] -= voice[:n]
        sf.write(dst, np.clip(out, -1, 1), RATE, subtype="PCM_16")

        # How loud the voice is, against the song's average level.
        secs = max(1, n // RATE)
        power = lambda x: (x[: secs * RATE].reshape(secs, -1) ** 2).mean(1) + 1e-12
        v, level = power(voice), power(mix).mean()
        return {
            "seconds": secs,
            "voiceDb": float(10 * np.log10(v.mean() / level)),
            "sungSeconds": int((10 * np.log10(v / level) > -20).sum()),
        }

    try:
        sep = Separator(
            model_file_dir=model_dir,
            output_format="WAV",
            log_level=logging.ERROR,
            normalization_threshold=1.0,
        )
        sep.load_model(model_filename=MODEL)
        model = sep.model_instance
        # The library turns loud stems down, and then subtracting the voice
        # would leave some of it behind. Put the limit out of reach.
        model.normalization_threshold = 1e6
    except Exception as e:
        conn.send(("oom" if "out of memory" in str(e).lower() else "error", repr(e)))
        return
    conn.send(("ready", None))
    while True:
        try:
            src, dst = conn.recv()
        except EOFError:
            return
        try:
            conn.send(("done", separate(model, src, dst)))
        except Exception as e:
            conn.send(("oom" if "out of memory" in str(e).lower() else "error", repr(e)))
        if torch.cuda.is_available():
            torch.cuda.empty_cache()


# ─── The worker ──────────────────────────────────────────────────────────────


class Worker:
    def __init__(self, url: str, key: str, home: Path):
        self.url = url.rstrip("/") + "/api/internal/separation"
        self.name = socket.gethostname()[:100]
        self.models = home / "models"
        self.models.mkdir(parents=True, exist_ok=True)
        self.http = requests.Session()
        self.http.headers["Authorization"] = f"Bearer {key}"
        self.child = None
        self.conn = None
        self.job = None
        self.last_beat = 0.0
        self.no_room = {}

    # Musicy

    def post(self, path: str, body: dict, patience: int = 0) -> dict:
        """POST, trying again for `patience` seconds when the site is away."""
        until = time.time() + patience
        while True:
            try:
                r = self.http.post(
                    f"{self.url}/{path}", json={"worker": self.name, **body}, timeout=60
                )
                if r.status_code == 409:
                    raise Lost()
                if r.status_code < 500:
                    if not r.ok:
                        raise RuntimeError(f"HTTP {r.status_code}: {r.text[:200]}")
                    return r.json()
                problem = f"HTTP {r.status_code}"
            except requests.RequestException as e:
                problem = type(e).__name__
            if time.time() >= until:
                raise ConnectionError(f"Musicy is unreachable ({problem})")
            time.sleep(10)

    def tell(self, action: str, patience: int = 0, **body):
        return self.post(self.job["id"], {"action": action, **body}, patience)

    def beat(self):
        """Keep the job ours. A short outage is fine, losing the job isn't."""
        if time.time() - self.last_beat < 60:
            return
        try:
            self.tell("extend")
        except ConnectionError as e:
            log.warning("%s", e)
        self.last_beat = time.time()

    # The model

    def gpu_is_busy(self) -> bool:
        if self.child or not shutil.which("nvidia-smi"):
            return False
        try:
            out = subprocess.run(
                ["nvidia-smi", "--query-gpu=memory.free", "--format=csv,noheader,nounits"],
                capture_output=True, text=True, timeout=20, check=True,
            ).stdout
            return max(int(x) for x in out.split()) < NEED_VRAM_MB
        except (subprocess.SubprocessError, ValueError):
            return False

    def wait_for_model(self, deadline: float):
        while not self.conn.poll(5):
            if not self.child.is_alive():
                raise RuntimeError(f"the model process died ({self.child.exitcode})")
            if time.time() > deadline:
                raise RuntimeError("the model took too long")
            self.beat()
        try:
            kind, value = self.conn.recv()
        except EOFError:
            raise RuntimeError("the model process died") from None
        if kind == "oom":
            raise Busy(value)
        if kind == "error":
            raise RuntimeError(value)
        return value

    def separate(self, src: Path, dst: Path, duration: float) -> dict:
        if not self.child:
            ctx = mp.get_context("spawn")
            self.conn, theirs = ctx.Pipe()
            self.child = ctx.Process(
                target=model_process, args=(theirs, str(self.models)), daemon=True
            )
            self.child.start()
            theirs.close()
            # The first start downloads 900 MB.
            self.wait_for_model(time.time() + 3600)
        self.conn.send((str(src), str(dst)))
        return self.wait_for_model(time.time() + 1800 + 20 * duration)

    def unload(self):
        if self.child:
            self.child.terminate()
            self.child.join(10)
            if self.child.is_alive():
                self.child.kill()
            self.conn.close()
        self.child = self.conn = None

    # A job

    def process(self, tmp: Path):
        job, started = self.job, time.time()
        log.info("%s (%d:%02d)", job["title"], *divmod(job["duration"], 60))

        original = tmp / "original"
        with requests.get(job["source"], stream=True, timeout=60) as r:
            r.raise_for_status()
            with open(original, "wb") as f:
                for chunk in r.iter_content(1 << 20):
                    f.write(chunk)
        self.beat()
        mix, master = tmp / "mix.wav", tmp / "master.wav"
        ffmpeg("-i", original, "-map", "0:a:0", "-vn", "-ac", "2", "-ar", RATE,
               "-c:a", "pcm_f32le", mix)
        duration = (mix.stat().st_size - 100) / (RATE * 8)
        info = self.separate(mix, master, duration)
        done = {"model": MODEL, "duration": duration, "sampleRate": RATE}

        if is_instrumental(info) and not job["keepIfNoVocals"]:
            self.tell("complete", 600, noVocals=True, **done)
            log.info("no singing found, marked as an instrumental %s", info)
            return

        for o in job["outputs"]:
            path = tmp / f"{o['quality']}.{o['format'].lower()}"
            # The same settings the site uses, so both versions start on the
            # same sample.
            codec = (["-c:a", "flac", "-compression_level", "8"] if o["format"] == "FLAC"
                     else ["-c:a", "libmp3lame", "-b:a", f"{o['bitRateKbps']}k"])
            ffmpeg("-i", master, *codec, path)
            self.upload(o, path)
        self.tell("complete", 600, **done)
        log.info("done in %d s %s", time.time() - started, info)

    def upload(self, output: dict, path: Path):
        for attempt in range(5):
            self.beat()
            try:
                with open(path, "rb") as f:
                    r = requests.put(output["uploadUrl"], data=f, timeout=600,
                                     headers={"Content-Type": output["contentType"]})
                if r.ok:
                    return
                problem = f"HTTP {r.status_code}"
            except requests.RequestException as e:
                problem = type(e).__name__
            log.warning("upload of %s failed (%s)", output["quality"], problem)
            time.sleep(5 * 2**attempt)
        raise RuntimeError(f"couldn't upload {output['quality']}: {problem}")

    def run_job(self):
        self.last_beat = time.time()
        # Not the default /tmp, which is often memory.
        with tempfile.TemporaryDirectory(dir=self.models.parent, prefix="job-") as tmp:
            try:
                self.process(Path(tmp))
            except Lost:
                log.info("someone changed this song meanwhile, dropping it")
                self.unload()
            except Busy as e:
                self.unload()
                tries = self.no_room[self.job["id"]] = self.no_room.get(self.job["id"], 0) + 1
                if tries < 5:
                    log.info("not enough GPU memory, trying again later")
                    self.give_up("release")
                    time.sleep(300)
                else:
                    self.give_up("fail", error=f"Not enough GPU memory: {e}")
            except Stop:
                self.unload()
                self.give_up("release")
                raise
            except Exception as e:
                log.exception("failed")
                self.unload()
                self.give_up("fail", error=f"{type(e).__name__}: {e}")
        self.job = None

    def give_up(self, action: str, **body):
        try:
            self.tell(action, **body)
        except (Lost, ConnectionError, RuntimeError) as e:
            # Its lease runs out by itself.
            log.warning("couldn't %s the job: %s", action, e)

    def run(self):
        log.info("worker %s for %s", self.name, self.url)
        idle_since = time.time()
        while True:
            busy = self.gpu_is_busy()
            try:
                self.job = self.post("claim", {"busy": busy}).get("job")
            except (Lost, ConnectionError, RuntimeError) as e:
                log.warning("%s", e)
                time.sleep(60)
                continue
            if self.job:
                self.run_job()
                idle_since = time.time()
                continue
            if self.child and time.time() - idle_since > UNLOAD_AFTER_SEC:
                self.unload()
            time.sleep(60 if busy else POLL_SEC)


def is_instrumental(info: dict) -> bool:
    """Songs measure -3 to -8 dB and instrumentals -32 or less. Those can still
    have a few seconds of vocal effects."""
    return info["voiceDb"] < -30 and info["sungSeconds"] <= 0.02 * info["seconds"]


def ffmpeg(*args):
    r = subprocess.run(["ffmpeg", "-y", "-v", "error", *map(str, args)],
                       stdin=subprocess.DEVNULL, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f"ffmpeg: {r.stderr[-400:]}")


def main():
    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stdout)
    key = os.environ.get("SEPARATION_WORKER_KEY")
    if not key:
        sys.exit("SEPARATION_WORKER_KEY is not set")
    home = Path(os.environ.get("VOCALS_HOME") or Path.home() / ".local/share/musicy-vocals")
    home.mkdir(parents=True, exist_ok=True)
    lock = open(home / "lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        sys.exit("A worker is already running here")
    # Left behind by a crash or power cut.
    for old in home.glob("job-*"):
        shutil.rmtree(old, ignore_errors=True)

    def stop(*_):
        raise Stop()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    worker = Worker(os.environ.get("MUSICY_URL", "https://music.serika.dev"), key, home)
    try:
        worker.run()
    except Stop:
        log.info("stopped")
    finally:
        worker.unload()


if __name__ == "__main__":
    main()
