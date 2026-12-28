"""Patram 1.5 behind one small OpenAI-style endpoint, for a GPU machine you control.
pip install "transformers==4.57.6" accelerate einops bitsandbytes pillow torch
Accept the terms on the model page, then set HF_TOKEN and PATRAM_KEY (any long random text) and run: python server.py
In Pakka's .env set PATRAM_URL to this machine and PATRAM_KEY to the same text. Use HTTPS or an SSH tunnel: papers are private.
"""
import base64, hmac, io, json, os, threading, torch
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image
from transformers import AutoModelForImageTextToText, AutoProcessor, BitsAndBytesConfig

MODEL, KEY, TOKEN = "bharatgenai/Patram1.5-7B", os.environ["PATRAM_KEY"], os.environ["HF_TOKEN"]
big = torch.cuda.get_device_properties(0).total_memory > 20e9
kw = {"torch_dtype": torch.bfloat16} if big else {"quantization_config": BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_compute_dtype=torch.float16)}
processor = AutoProcessor.from_pretrained(MODEL, trust_remote_code=True, token=TOKEN)
model = AutoModelForImageTextToText.from_pretrained(MODEL, trust_remote_code=True, token=TOKEN, device_map="cuda:0", **kw).eval()
one_at_a_time = threading.Lock()

def read(body):
    content = []
    for part in body["messages"][0]["content"]:
        if part["type"] == "text":
            content.append(part)
        else:  # only pictures sent in the request; never fetch an address
            head, data = part["image_url"]["url"].split(",", 1)
            if not head.startswith("data:image/"): raise ValueError("send the image as data")
            content.append({"type": "image", "image": Image.open(io.BytesIO(base64.b64decode(data))).convert("RGB")})
    inputs = processor.apply_chat_template([{"role": "user", "content": content}], add_generation_prompt=True, tokenize=True, return_dict=True, return_tensors="pt").to(model.device)
    with one_at_a_time, torch.inference_mode():
        out = model.generate(**inputs, max_new_tokens=min(int(body.get("max_tokens", 1500)), 2000), do_sample=False)
    return processor.decode(out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True)

class Handler(BaseHTTPRequestHandler):
    def reply(self, code, value):
        data = json.dumps(value).encode()
        self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def do_POST(self):
        if not hmac.compare_digest(self.headers.get("authorization", "").encode(), f"Bearer {KEY}".encode()): return self.reply(401, {"error": "wrong key"})
        size = int(self.headers.get("content-length", 0))
        if self.path != "/v1/chat/completions" or not 0 < size < 20e6: return self.reply(400, {"error": "bad request"})
        try: self.reply(200, {"choices": [{"message": {"role": "assistant", "content": read(json.loads(self.rfile.read(size)))}}]})
        except (KeyError, ValueError, OSError) as e: self.reply(422, {"error": str(e)[:200]})
    def log_message(self, *a): pass

print("Patram is ready", flush=True)
ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("PORT", 8000))), Handler).serve_forever()
