"""Test whether Metro's opening syllable is a time-stretched copy of Gunna's, using pitch contour, envelope and local grains."""
import sys
import numpy as np, librosa, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.signal import butter, sosfiltfilt

SR = 22050
SOS = butter(4, [250, 5000], "bandpass", fs=SR, output="sos")
L = lambda p: librosa.load(p, sr=SR)[0]
gv, mv, gm, mm = [L(p) for p in sys.argv[1:5]]
G0, GD, MD = 33.30, .42, .42


def f0(y):
    """Return voiced pitch track times and values."""
    f, v, _ = librosa.pyin(y, sr=SR, fmin=80, fmax=700, frame_length=1024, hop_length=128)
    k = np.where(v)[0]
    return np.round(k * 128 / SR, 3), np.round(f[k], 1)


def grains(a, b, w=.035, step=.01):
    """For each grain of a, return time, best local NCC in b and the matching time."""
    n = int(w * SR); out = []
    for i in range(0, len(a) - n, int(step * SR)):
        x = a[i:i + n]
        if np.sqrt((x ** 2).mean()) < .2 * np.sqrt((a ** 2).max() / 8): continue
        W_ = np.lib.stride_tricks.sliding_window_view(b, n)
        e = np.linalg.norm(W_, axis=1); c = W_ @ x / (e * np.linalg.norm(x) + 1e-9); c[e < .1 * e.max()] = 0
        j = int(c.argmax()); out.append((i / SR, float(c[j]), j / SR))
    return np.array(out)


def path(g):
    """Return median grain NCC, fitted slope and share of grains within 15 ms of a straight line."""
    best = (0, 0)
    for s in np.arange(.5, 2.01, .02):
        for o in np.arange(-.15, .15, .005):
            k = np.mean(np.abs(g[:, 2] - (g[:, 0] * s + o)) < .015)
            if k > best[0]: best = (float(k), float(s))
    return "median grain ncc %.3f | on-line %.0f%% | slope %.2f | n=%d" % (np.median(g[:, 1]), best[0] * 100, best[1], len(g))


bg, bm = sosfiltfilt(SOS, gv), sosfiltfilt(SOS, mv)
g = bg[int(G0 * SR):int((G0 + GD) * SR)]; m = bm[:int(MD * SR)]
print("Gunna f0", *f0(gv[int(G0 * SR):int((G0 + GD) * SR)])); print("Metro f0", *f0(mv[:int(MD * SR)]))
print("metro level per 20ms dB", [round(float(20 * np.log10(np.sqrt((mv[int(x * SR):int((x + .02) * SR)] ** 2).mean()) + 1e-9))) for x in np.arange(0, .6, .02)])
gr = grains(m, g); print("\nMETRO OPENING -> GUNNA AYE:", path(gr)); print(np.round(gr, 3).tolist())
st = librosa.effects.time_stretch(gv[int(G0 * SR):int((G0 + GD) * SR)], rate=1.25)
print("CONTROL known 0.8x stretch of aye -> aye:", path(grains(sosfiltfilt(SOS, st), g)))
for o in (36.9, 45.3, 50.6, 58.0, 63.9, 75.0): print("NULL metro@%.1f -> aye:" % o, path(grains(bm[int(o * SR):int((o + MD) * SR)], g)))
for o in (16.0, 24.2, 37.6, 47.0, 71.3, 90.0, 110.0): print("NULL metro opening -> gunna@%.1f:" % o, path(grains(m, bg[int(o * SR):int((o + GD) * SR)])))
fig, ax = plt.subplots(2, 3, figsize=(17, 9))
for r, (a, b, o, n) in enumerate(((gv, gm, G0, "Gunna 0:33.3"), (mv, mm, 0, "Metro 0:00"))):
    for c, y in enumerate((a, b)):
        s = y[int(o * SR):int((o + .5) * SR)]; D = librosa.amplitude_to_db(np.abs(librosa.stft(s, n_fft=1024, hop_length=32)), ref=np.max)
        ax[r, c].imshow(D, origin="lower", aspect="auto", extent=[0, .5, 0, SR / 2], cmap="magma", vmin=-55); ax[r, c].set_ylim(0, 5000); ax[r, c].set_title(n + (" vocal" if c == 0 else " full mix"))
    s = a[int(o * SR):int((o + .5) * SR)]; ax[r, 2].plot(np.arange(len(s)) / SR, s, lw=.5); ax[r, 2].set_title(n + " waveform")
plt.tight_layout(); plt.savefig(sys.argv[5], dpi=70)
