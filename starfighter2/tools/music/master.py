"""Rebuild the three scores and four mono layers from the local AudioGen WAVs."""
from pathlib import Path
import array
import json
import subprocess
import wave

ROOT = Path(__file__).resolve().parents[2]
MASTERS = ROOT / 'art/audio/masters'
SOURCE = MASTERS / 'original'


def render(name, *args):
    return subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-nostats', '-y',
                           '-i', str(SOURCE / (name + '.wav')), *map(str, args)],
                          check=True, capture_output=True)


def score(name):
    # Remove rumble and leave headroom around lock/flak cues on phone speakers.
    filters = ('highpass=f=35,equalizer=f=2450:t=q:w=0.85:g=-1.5,'
               'afade=t=in:d=0.02,afade=t=out:st=178.6:d=1.4,loudnorm=I=-17:TP=-2:LRA=8')
    first = render(name, '-af', filters + ':print_format=json', '-f', 'null', '-')
    report = first.stderr.decode()
    m = json.loads(report[report.rindex('{'):report.rindex('}')+1])
    second = (f":measured_I={m['input_i']}:measured_LRA={m['input_lra']}"
              f":measured_TP={m['input_tp']}:measured_thresh={m['input_thresh']}"
              f":offset={m['target_offset']}:linear=true:print_format=summary")
    master = MASTERS / f'sf2-{name}.wav'
    output = render(name, '-af', filters + second + ',aresample=48000,apad,atrim=end_sample=8640000',
                    '-c:a', 'pcm_s16le', master)
    print(name, output.stderr.decode().split('Output Integrated:')[-1].strip(), flush=True)
    for path, quality in [(MASTERS, ['-q:a', '2']), (ROOT / 'src/assets', ['-b:a', '112k', '-ar', '44100'])]:
        subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', str(master),
                        '-map_metadata', '-1', '-c:a', 'libmp3lame', *quality,
                        str(path / f'sf2-{name}.mp3')], check=True)


def effect(name, start, duration, cutoff):
    filters = (f'atrim=start={start}:duration={duration},asetpts=PTS-STARTPTS,'
               f'highpass=f={cutoff},afade=t=in:d=0.001,afade=t=out:st={duration-.035}:d=0.035')
    pcm = render(name, '-af', filters, '-ar', 24000, '-ac', 1, '-f', 's16le', '-').stdout
    samples = array.array('h', pcm)
    gain = 30000 / max(map(abs, samples))
    # Canonical 44-byte PCM header for the worker, no metadata chunks.
    with wave.open(str(ROOT / f'src/audio/{name}.wav'), 'wb') as w:
        w.setparams((1, 2, 24000, 0, 'NONE', 'not compressed'))
        w.writeframes(array.array('h', (round(x * gain) for x in samples)).tobytes())


if __name__ == '__main__':
    effect('pulse', .033, .14, 115)
    effect('salvo', .029, .51, 80)
    effect('boost', .04, .89, 65)
    effect('breach', .067, 1.14, 46)
    for track in ('ring', 'rift', 'corona'):
        score(track)
