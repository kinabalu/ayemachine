"""Compare the Metro opening match against many pitch-matched syllables, and look for repeats in the Metro track."""
import sys
import numpy as np, librosa
from scipy.signal import butter, sosfiltfilt, resample

SR = 22050
SOS = butter(4, [250, 5000], "bandpass", fs=SR, output="sos")
L = lambda p: librosa.load(p, sr=SR)[0]
gv, mv, mi, mm = [L(p) for p in sys.argv[1:5]]
N = int(.035 * SR); ORD = int(.21 * SR)


def stats(a, b):
    """Return median grain NCC and longest in-order run of grains (lag step 5-18 ms per 10 ms)."""
    V = np.lib.stride_tricks.sliding_window_view(b, N); e = np.linalg.norm(V, axis=1); c, p = [], []
    for i in range(0, ORD, int(.01 * SR)):
        x = a[i:i + N]; s = V @ x / (e * np.linalg.norm(x) + 1e-9); s[e < .1 * e.max()] = 0
        j = int(s.argmax()); c.append(s[j]); p.append(j / SR)
    run = best = 1
    for d in np.diff(p):
        run = run + 1 if .005 <= d <= .018 else 1; best = max(best, run)
    return float(np.median(c)), best


aye = sosfiltfilt(SOS, gv[int(33.30 * SR):int(33.72 * SR)]); opening = sosfiltfilt(SOS, mv[:int(.3 * SR)])
print("ACTUAL opening vs aye (median ncc, longest run of 22):", stats(opening, aye))
print("same, from full mixes:", stats(sosfiltfilt(SOS, mm[:int(.3 * SR)]), aye))
res = []
for name, y in (("gunna", gv), ("metro", mv)):
    f, v, _ = librosa.pyin(y, sr=SR, fmin=80, fmax=700, frame_length=1024, hop_length=256)
    T = np.arange(len(f)) * 256 / SR
    for o in np.arange(1, len(y) / SR - 1, .1):
        if name == "gunna" and 32.9 < o < 33.8: continue
        k = (T >= o) & (T < o + .21) & v
        if k.sum() < 10: continue
        r = 175 / np.median(f[k]); s = y[int(o * SR):int((o + .3 * max(r, 1) + .1) * SR)]
        s = resample(s, int(len(s) / r))
        if len(s) < .3 * SR or not .4 < r < 2.5: continue
        res.append((*stats(sosfiltfilt(SOS, s), aye), name, round(float(o), 1)))
c = np.array([r[0] for r in res]); q = np.array([r[1] for r in res])
print("PITCH-MATCHED NULL n=%d | ncc median %.3f 99%% %.3f max %.3f | run median %d 99%% %d max %d" % (len(res), np.median(c), np.percentile(c, 99), c.max(), np.median(q), np.percentile(q, 99), q.max()))
print("top null by ncc", sorted(res, reverse=True)[:3], "\ntop null by run", sorted(res, key=lambda r: -r[1])[:3])
for name, y in (("vocals", mv), ("instrumental", mi), ("mix", mm)):
    Y = sosfiltfilt(SOS, y); t = Y[int(.015 * SR):int(.2 * SR)]; t = t / np.linalg.norm(t)
    cs = np.concatenate([[0], np.cumsum(Y ** 2)]); e = np.sqrt(cs[len(t):] - cs[:-len(t)])
    from scipy.signal import fftconvolve
    z = np.abs(fftconvolve(Y, t[::-1], "valid")) / (e + 1e-9); z[e < .05 * e.max()] = 0; h = []
    for _ in range(8):
        i = int(z.argmax()); h.append((round(float(z[i]), 3), round(i / SR, 2))); z[max(0, i - 2000):i + 2000] = 0
    print("repeats of opening in", name, h)
