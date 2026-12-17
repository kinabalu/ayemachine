"""Search the whole Metro track for the Gunna syllable, with reversed, planted and unrelated controls."""
import sys
import numpy as np, librosa
from scipy.signal import butter, sosfiltfilt, fftconvolve, resample
from scipy.ndimage import zoom

SR, HOP, BPO = 11025, 64, 36
SOS = butter(4, [250, 4000], "bandpass", fs=SR, output="sos")


def band(y):
    """Band-limit to the voice range."""
    return sosfiltfilt(SOS, y)


def wave(X, t, semis=np.arange(-7, 7.001, 0.04)):
    """Return the strongest distinct waveform matches as (ncc, semitones, seconds)."""
    X = band(X); cs = np.concatenate([[0], np.cumsum(X ** 2)]); hits = []
    for st in semis:
        q = band(resample(t, int(round(len(t) / 2 ** (st / 12))))); q /= np.linalg.norm(q); n = len(q)
        e = np.sqrt(np.maximum(cs[n:] - cs[:-n], 0))
        c = np.abs(fftconvolve(X, q[::-1], "valid")) / (e + 1e-9); c[e < .05 * e.max()] = 0
        for _ in range(8):
            i = int(c.argmax()); hits.append((round(float(c[i]), 3), round(float(st), 2), round(i / SR, 2)))
            c[max(0, i - n // 2):i + n // 2] = 0
    out = []
    for h in sorted(hits, reverse=True):
        if all(abs(h[2] - o[2]) > .12 for o in out): out.append(h)
        if len(out) == 6: break
    return out


def cqt(y):
    """Return a log-magnitude constant-Q spectrogram."""
    C = np.abs(librosa.cqt(y, sr=SR, hop_length=HOP, fmin=110, n_bins=BPO * 5, bins_per_octave=BPO))
    return np.log1p(C / (np.percentile(C, 99) + 1e-9) * 20)


def spec(X, t):
    """Return the strongest distinct CQT matches as (score, semitones, stretch, seconds)."""
    CX = cqt(X); Q0 = cqt(np.pad(t, 1024))[:, 16:-16]; m = 21; hits = []
    for ts in (.6, .7, .8, .9, 1, 1.1, 1.25, 1.4, 1.6):
        Q = zoom(Q0, (1, ts), order=1)[m:-m]; Q = Q - Q.mean(); Q /= np.linalg.norm(Q); one = np.ones_like(Q)
        var = fftconvolve(CX ** 2, one, "valid") - fftconvolve(CX, one, "valid") ** 2 / Q.size
        S = fftconvolve(CX, Q[::-1, ::-1], "valid") / np.sqrt(np.maximum(var, .02 * var.max()))
        for _ in range(8):
            k, i = np.unravel_index(S.argmax(), S.shape)
            hits.append((round(float(S[k, i]), 3), round(float((k - m) * 12 / BPO), 2), ts, round(float(i * HOP / SR), 2)))
            S[:, max(0, i - Q.shape[1] // 2):i + Q.shape[1] // 2] = 0
    out = []
    for h in sorted(hits, reverse=True):
        if all(abs(h[3] - o[3]) > .12 for o in out): out.append(h)
        if len(out) == 6: break
    return out


L = lambda p: librosa.load(p, sr=SR)[0]
gv, mv, mi, mm = [L(p) for p in sys.argv[1:5]]
t = gv[int(33.37 * SR):int(33.64 * SR)]
print("aye inside My Soul:", wave(gv, t, np.arange(-.2, .21, .04))[:4], flush=True)
for n, X in (("vocals", mv), ("instrumental", mi), ("full mix", mm)):
    print("\nAYE vs", n, "\n  wave", wave(X, t), "\n  cqt ", spec(X, t), flush=True)
    print("  REVERSED wave", wave(X, t[::-1])[:2], "cqt", spec(X, t[::-1].copy())[:2], flush=True)
p = resample(t, int(len(t) * 2 ** (2 / 12))); M = mm.copy(); i = int(60 * SR)
M[i:i + len(p)] += p * np.sqrt((mv ** 2).mean() / (p ** 2).mean()) * 1.5
print("\nPLANTED -2st in full mix @60:", wave(M, t)[:2], spec(M, t)[:2], flush=True)
nw, ns = [], []
for o in np.linspace(18, 150, 12):
    u = gv[int(o * SR):int((o + .27) * SR)]
    if np.sqrt((u ** 2).mean()) < .3 * np.sqrt((gv ** 2).mean()): continue
    nw.append(wave(mv, u, np.arange(-7, 7.001, .08))[0][0]); ns.append(spec(mv, u)[0][0])
print("NULL other Gunna slices vs vocals: wave", sorted(nw), "cqt", sorted(ns))
