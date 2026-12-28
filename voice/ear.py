# Speech to text on this computer, for when there is no Groq key. python voice/ear.py <model folder>
import sys, io, json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
from faster_whisper import WhisperModel
model = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=6, download_root=sys.argv[1])
HINT = {'en': 'EMI, lakh, rupees, processing fee, bond, CTC, cashless, co-pay.', 'hi': 'ईएमआई, लाख, प्रतिशत, चार्ज, बीमा।'}
class Ear(BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get('content-length', 0))
        if not 0 < n < 12e6: self.send_error(413); return
        lang = 'hi' if parse_qs(urlparse(self.path).query).get('lang') == ['hi'] else 'en'
        try: parts, _ = model.transcribe(io.BytesIO(self.rfile.read(n)), language=lang, beam_size=1, vad_filter=True, initial_prompt=HINT[lang]); text = ' '.join(p.text.strip() for p in parts)
        except Exception as e: print(e, flush=True); self.send_error(422); return
        out = json.dumps({'text': text}).encode(); self.send_response(200); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(out))); self.end_headers(); self.wfile.write(out)
    def log_message(self, *a): pass
print('ear ready', flush=True); ThreadingHTTPServer(('127.0.0.1', 4341), Ear).serve_forever()
