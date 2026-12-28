# Speaks every practice line once, on this computer, with the open Kokoro voices. Run: python voice/make.py <model folder>
import json, sys, pathlib, re, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
root = pathlib.Path(__file__).parent; m = pathlib.Path(sys.argv[1]); k = Kokoro(str(m/'kokoro.onnx'), str(m/'voices.bin'))
for id, p in json.loads((root/'pitches.json').read_text('utf8')).items():
    if len(sys.argv) > 2 and id not in sys.argv[2:]: continue
    for i, line in enumerate(p['lines']):
        a, sr = k.create(line, voice=p['voice'], speed=1.08, lang='hi' if p.get('lang') == 'hi' else 'en-us')
        a = a / max(.01, np.abs(a).max()) * .9
        out = root.parent/'app'/'voice'/f'{id}-{i}.mp3'; out.parent.mkdir(exist_ok=True); sf.write(out, a, sr)
    print(id, 'done', flush=True)
