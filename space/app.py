"""PAKKA? as a Hugging Face ZeroGPU Space: the whole web app and Patram 1.5 behind one link.
The app itself is fetched from the public repo, so this folder is all the Space holds.
Set the Space secret HF_TOKEN (read access, Patram's terms accepted). Without it the app still runs, minus reading.
"""
import base64
import io
import mimetypes
import os
import tarfile
import traceback
import urllib.request
from pathlib import Path

import spaces  # must come before torch
import torch
import gradio as gr
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image

REF = "main"
MODEL = "bharatgenai/Patram1.5-7B"

urllib.request.urlretrieve(f"https://github.com/Anuj-ml/pakka/archive/{REF}.tar.gz", "src.tar.gz")
with tarfile.open("src.tar.gz") as tar:
    top = tar.getnames()[0].split("/")[0]
    tar.extractall("src", filter="data")
ROOT = Path("src") / top
PROMPT = (ROOT / "engine" / "prompt.js").read_text(encoding="utf-8").split("`")[1]

model = processor = None
if os.environ.get("HF_TOKEN"):
    try:
        from transformers import AutoModelForImageTextToText, AutoProcessor

        token = os.environ["HF_TOKEN"]
        processor = AutoProcessor.from_pretrained(MODEL, trust_remote_code=True, token=token)
        model = AutoModelForImageTextToText.from_pretrained(
            MODEL, trust_remote_code=True, token=token, torch_dtype=torch.bfloat16
        ).to("cuda").eval()
    except Exception:  # the site must still come up; the log says why reading is off
        traceback.print_exc()
        model = None

server = gr.Server()


@server.api(name="read")
@spaces.GPU(duration=40)
def read(image: str) -> dict:
    """One page as a data: URL in, the facts Patram saw out. Nothing is written to disk."""
    if model is None:
        return {"error": "Patram is not loaded on this Space yet."}
    if not image.startswith("data:image/") or len(image) > 12_000_000:
        return {"error": "That file is not a page this can read."}
    try:
        page = Image.open(io.BytesIO(base64.b64decode(image.split(",", 1)[1]))).convert("RGB")
    except (ValueError, OSError):
        return {"error": "That picture could not be opened."}
    content = [{"type": "image", "image": page}, {"type": "text", "text": PROMPT}]
    inputs = processor.apply_chat_template(
        [{"role": "user", "content": content}],
        add_generation_prompt=True, tokenize=True, return_dict=True, return_tensors="pt",
    ).to(model.device)
    with torch.inference_mode():
        out = model.generate(**inputs, max_new_tokens=1800, do_sample=False)
    return {"text": processor.decode(out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True)}


@server.get("/api/status")
def status():
    return {"space": True, "patram": model is not None, "brain": None, "ear": None}


@server.get("/")
def home():
    return RedirectResponse("/app/")


mimetypes.add_type("text/javascript", ".mjs")
for folder in ("app", "engine", "papers", "results", "voice"):
    server.mount(f"/{folder}", StaticFiles(directory=ROOT / folder, html=True), name=folder)

server.launch(ssr_mode=False)  # our own pages; Node SSR also hid the GPU function from ZeroGPU
