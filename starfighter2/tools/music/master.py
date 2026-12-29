"""Rebuild the three scores and four mono layers from the local AudioGen WAVs."""
from pathlib import Path
import argparse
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
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', str(master),
                    '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '2',
                    str(master.with_suffix('.mp3'))], check=True)


def game_track(name):
    # Encode directly from the stereo master. Match the previous in-game loudness.
    # AudioToolbox is only required when remastering, never during a web or APK build.
    master = MASTERS / f'sf2-{name}.wav'
    target = ROOT / f'src/assets/sf2-{name}.m4a'
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', str(master),
                    '-map_metadata', '-1', '-af', 'volume=-0.4dB', '-ar', '44100', '-ac', '2',
                    '-c:a', 'aac_at', '-aac_at_mode', 'cbr', '-b:a', '80k',
                    '-movflags', '+faststart', str(target)], check=True)
    probe = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'a:0',
                                     '-show_streams', '-of', 'json', str(target)])
    stream = json.loads(probe)['streams'][0]
    if (stream['codec_name'] != 'aac' or stream['profile'] != 'LC' or stream['channels'] != 2
            or stream['sample_rate'] != '44100' or abs(float(stream['duration']) - 180) > .1
            or target.stat().st_size > 1_900_000):
        raise ValueError(f'Unexpected AAC output: {target}')
    print(target.name, target.stat().st_size, 'bytes')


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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-only', action='store_true', help='Use existing mastered WAVs')
    args = parser.parse_args()
    if not args.game_only:
        effect('pulse', .033, .14, 115)
        effect('salvo', .029, .51, 80)
        effect('boost', .04, .89, 65)
        effect('breach', .067, 1.14, 46)
    for track in ('ring', 'rift', 'corona'):
        if not args.game_only:
            score(track)
        game_track(track)
