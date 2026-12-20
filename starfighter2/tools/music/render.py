"""60 s electronic arrangement of J.S. Bach BWV 847, Prelude (Breitkopf & Härtel, 1866).
Public-domain edition, typeset by Davide Castellone: https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=550
Uses the score's two MIDI staves, no recorded performances, sample packs or network calls.
From starfighter2: python3 tools/music/render.py (numpy, scipy, mido, ffmpeg).
"""
from hashlib import sha256
from pathlib import Path
from subprocess import run

import mido
import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
score = HERE / 'bwv847a.mid'
assert sha256(score.read_bytes()).hexdigest() == '9e29d5b640d875bcfa93824cc963a4d9419ce2139cfd4e786148d45127e602d8'
midi = mido.MidiFile(score)
sr, tau = 44100, 2 * np.pi
length = sr * 60
rng = np.random.default_rng(847)
# 38 bars. Accelerate into the Presto, ease out for the Adagio and hold the fermata.
times = np.cumsum([0] + [1.6]*27 + [1.30]*6 + [2.15] + [1.47]*3 + [2.44])
assert abs(times[-1]-60) < 1e-6

def seconds(beat):
    if beat >= 148:
        return np.interp(beat, [148, 151, 152], [times[37], 58.8, 60])
    return np.interp(beat/4, np.arange(39), times)

# LilyPond switches hands across staves. Gather simultaneous notes first.
voices = {}
for staff in midi.tracks[1:]:
    tick = 0
    held = {}
    for msg in staff:
        tick += msg.time
        if msg.type == 'note_on' and msg.velocity:
            held[msg.note] = tick
        elif msg.type in ('note_on', 'note_off'):
            start = held.pop(msg.note)
            beat = start / midi.ticks_per_beat
            voices.setdefault(beat, {})[msg.note] = seconds(tick/midi.ticks_per_beat) - seconds(beat)
    assert not held and tick == 152*midi.ticks_per_beat

def clock(duration):
    return np.arange(round(sr*duration))/sr

def band(samples, cutoff, mode='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, cutoff, mode, fs=sr, output='sos'), samples, axis=0)

def add(bus, at, samples, pan=0):
    start = round(at*sr)
    n = min(len(samples), length-start)
    if n > 0:
        bus[start:start+n] += samples[:n, None] * np.sqrt([1-pan, 1+pan])

def pitch(key):
    return 440*2**((key-69)/12)

def gate(t, hold, rise, release):
    return (1-np.exp(-t/rise))*np.exp(-np.maximum(t-hold,0)/release)

arp, pads, bass, kit = [np.zeros((length,2)) for _ in range(4)]
# Render both written voices. Accent the outer notes of the repeated figuration.
for beat, keys in sorted(voices.items()):
    at = seconds(beat)
    bar, slot = int(beat//4), beat*4 % 16
    energy = np.interp(beat, [0, 16, 36, 52, 68, 84, 100, 108, 129, 132, 136, 148],
                       [.26,.56,.94,.73,.48,.68,.95,.85,1,.32,.65,.95])
    for key, duration in keys.items():
        high = key == max(keys)
        level = 1 if slot % 8 == 0 else .75 if slot % 4 == 0 else .49 if slot % 2 == 0 else .30
        level *= (1 if high else .64) * (.6+.4*energy)
        if bar == 33 and duration < .09:
            level *= .6
        t = clock(duration+.42)
        phase = tau*pitch(key)*t
        tone = np.sin(phase + (.38+.58*energy)*np.exp(-22*t)*np.sin(phase*2+.2))
        tone += .37*np.sin(phase*.997+.15) + .13*np.cos(phase*2.004)
        env = gate(t,duration*.66,.003,.051)*(.38+.62*np.exp(-18*t))
        add(arp,at,tone*env*level*.27,(.22 if high else -.18)+.13*np.sin(beat*.41))
        # Sustained copies of the downbeat voices form a diffuse stereo bed.
        if slot % 8 == 0 or duration >= .32 or beat == 151:
            hold = max(duration, min(.84,seconds(beat+2)-at))
            t = clock(hold+1.4)
            for side in [-1,1]:
                phase = tau*pitch(key)*(1+side*.003)*t + side*.18*np.sin(t*5)
                wave = np.sin(phase)+.34*np.sin(phase*2)+.18*np.sin(phase*3)+.08*np.sin(phase*4)
                add(pads,at,wave*gate(t,hold*.78,.09,.22)*(.032+.022*energy),side*.64)
    if slot % 8 == 0 or beat == 151:
        # Octave doubling of the low stave. Preserve its pedal notes.
        bottom = min(keys)
        if 108 <= beat < 116:
            bottom = min(voices[108])
        if beat >= 137:
            bottom = 36  # the written tonic pedal under the final flourish
        while bottom > 40:
            bottom -= 12
        while bottom < 28:
            bottom += 12
        dur = seconds(beat+2)-at if beat != 151 else 1.2
        t = clock(dur+.2)
        phase = tau*pitch(bottom)*t
        body = np.sin(phase)+.55*np.sin(2*phase)+.33*np.sin(3*phase)+.16*np.sin(4*phase)
        pulse = .86-.14*np.cos(4*tau*t/dur)
        env = gate(t,dur*.89,.009,.04)*(.71+.29*np.exp(-7*t))
        add(bass,at,.31*np.tanh(body*1.25)*env*pulse)
    # Percussive articulation of the score, half-time under the quick upper voice.
    if bar == 33 or beat >= 149 or slot % 2 != 0:
        continue
    if slot in (0, 12) or (slot == 6 and energy>.72):
        t = clock(.32)
        kick = np.sin(tau*(54*t+1.9*(1-np.exp(-t*44))))*gate(t,.015,.001,.065)
        add(kit,at,kick*(.27+energy*.29))
    if slot == 8 and bar >= 3:
        t = clock(.26)
        air = band(rng.normal(size=len(t)),[600,4200],'bandpass')
        snap = .56*air*np.exp(-21*t) + .48*np.sin(tau*(162*t+.53*(1-np.exp(-52*t))))*np.exp(-30*t)
        add(kit,at,snap*(.28+.21*energy)*gate(t,.1,.001,.036))
    if slot % 4 == 2 and bar >= 5:
        t = clock(.094)
        hiss = band(rng.normal(size=len(t)),[3800,7700],'bandpass')
        add(kit,at,hiss*gate(t,.004,.0006,.013)*.074*energy,.28 if slot<8 else -.28)

# Short cross echoes of the written parts, followed by a dark stereo reverb.
arp = band(arp,3400)
room = np.zeros_like(pads)
for delay, amount in [(0.30,.22),(.6,.12),(.9,.061)]:
    d = round(delay*sr)
    room[d:] += amount*arp[:-d,::-1]
for c in range(2):
    t = clock(1.6)
    ir = band(rng.normal(size=len(t)),[170,3500],'bandpass')*gate(t,.02,.03,.28)
    ir /= np.linalg.norm(ir)
    room[:,c] += .32*signal.oaconvolve(arp[:,c]+pads[:,c],ir)[:length]
mix = band(arp+pads+room+bass+kit,32,'highpass')
mix = np.tanh(1.6*mix)
# Retain room for the SFX transient band on small speakers.
mix -= .31*band(mix,[1700,4000],'bandpass')
t = clock(60)
mix *= (np.minimum(1,t/.28)*np.clip((60-t)/.88,0,1)**1.5)[:,None]
assert np.isfinite(mix).all()
target = HERE.parents[1]/'src/assets/bwv847.mp3'
run(['ffmpeg','-v','error','-y','-f','f32le','-ac','2','-ar',str(sr),'-i','pipe:0',
     '-metadata','title=BWV 847 · Prelude / Star Fighter 2 (electronic adaptation)',
     '-metadata','composer=Johann Sebastian Bach','-metadata','comment=Mutopia 550 · 1866 Breitkopf & Haertel',
     '-af','volume=-5dB','-c:a','libmp3lame','-b:a','128k',str(target)],
    input=mix.astype('<f4').tobytes(),check=True)
print(target, target.stat().st_size, 'bytes')
