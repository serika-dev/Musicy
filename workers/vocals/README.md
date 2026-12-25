# Vocal removal worker

Makes the instrumentals for Sing mode when a song has no official one. It asks
Musicy for work, so it can run anywhere with internet access: nothing connects
to it, and it never sees the storage keys (uploads use temporary links).

- **Model:** Mel-Band RoFormer vocals by Kimberley Jensen (MIT), downloaded on
  first use (900 MB). Removes all vocals, backing vocals included.
- **Needs:** Python 3.12, ffmpeg, 7 GB of disk. An NVIDIA card with 4 GB is
  enough: a GTX 1050 Ti takes a little over half the length of the song. It
  waits while something else is using the GPU's memory. Without a GPU it falls
  back to the CPU, which is a lot slower.

## Install

1. Give the site a long random `SEPARATION_WORKER_KEY` and redeploy. Without it
   nothing is queued and the worker routes refuse everyone.
2. On the worker's machine, put the same line in `~/.config/musicy-vocals.env`:
   `SEPARATION_WORKER_KEY=...` (add `MUSICY_URL=...` for another site).
3. Run `./install.sh`. Run it again after changing `worker.py`.

```
systemctl --user stop musicy-vocals      # pause; the current song goes back in the queue
systemctl --user start musicy-vocals
journalctl --user -u musicy-vocals -f    # log
```

The queue is in the admin area under Sing. A job is leased for 15 minutes and
the lease is renewed while it's being worked on, so when a machine disappears
another try starts by itself. After three failures it's marked as failed.
Several workers can run at once.

A song in which the model finds no singing is marked as an instrumental and
gets no copy. Setting the track to "Has vocals" overrules that.
