"""Irodori-TTS で、JSON に書いた文をまとめて声にする（scripts/generate-voice.mjs が呼ぶ）。

使い方: <Irodori-TTS の python> speak.py jobs.json
jobs.json: [{"text", "out", "seed", "voice_caption"?, "style_caption"?, "ref_wav"?, ...SamplingRequest の項目}]
モデルは一度だけ読みこむ。GPU（CUDA）があれば使い、なければ CPU で動く。
"""

import json
import sys

import torch
from irodori_tts.inference_runtime import (
    InferenceRuntime,
    RuntimeKey,
    SamplingRequest,
    download_hf_checkpoint,
    save_wav,
)

MODEL = "Aratako/Irodori-TTS-v5-Small"

with open(sys.argv[1], encoding="utf-8") as f:
    jobs = json.load(f)
device = "cuda" if torch.cuda.is_available() else "cpu"
runtime = InferenceRuntime.from_key(
    RuntimeKey(checkpoint=download_hf_checkpoint(MODEL), model_device=device, codec_device=device)
)
for job in jobs:
    out = job.pop("out")
    result = runtime.synthesize(SamplingRequest(**job), log_fn=None)
    save_wav(out, result.audio, result.sample_rate)
    print(f"{out} {result.audio.shape[-1] / result.sample_rate:.2f}s", flush=True)
