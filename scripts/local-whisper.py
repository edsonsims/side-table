"""One private, long-lived CPU decoder. Audio and transcripts remain in memory."""

import json
from pathlib import Path
import sys

import ctranslate2 as ct
import numpy as np

model_dir = Path(__file__).resolve().parents[1] / ".journey-local/whisper-ct2"
model = ct.models.Whisper(
    str(model_dir), device="cpu", compute_type="int8", intra_threads=4
)
tokens = [
    bytes.fromhex(value)
    for value in json.loads((model_dir / "tokens.json").read_text())
]
mel = np.load(model_dir / "mel.npy", allow_pickle=False)
prompts = json.loads((model_dir / "prompts.json").read_text())
window = np.hanning(401)[:-1].astype(np.float32)


def transcribe(pcm, language):
    # Microphone audio is already mono, signed 16-bit, 16 kHz.
    samples = np.frombuffer(pcm, "<i2").astype(np.float32) / 32768
    if not 3200 <= len(samples) <= 320000 or np.max(np.abs(samples)) < 0.008:
        return ""
    length = min(480000, (len(samples) // 320 + 50) * 320)
    samples = np.pad(samples, (0, length - len(samples)))
    frames = np.lib.stride_tricks.sliding_window_view(
        np.pad(samples, 200, mode="reflect"), 400
    )[::160][:-1]
    power = np.abs(np.fft.rfft(frames * window)) ** 2
    energy = np.log10(np.maximum(mel @ power.T, 1e-10))
    features = np.ascontiguousarray(
        (np.maximum(energy, energy.max() - 8) + 4) / 4, dtype=np.float32
    )
    prompt = prompts[language]
    result = model.generate(
        ct.StorageView.from_array(features[None]),
        [prompt],
        beam_size=1,
        max_length=96,
        return_no_speech_prob=True,
    )[0]
    if result.no_speech_prob > 0.75:
        return ""
    return (
        b"".join(tokens[i] for i in result.sequences_ids[0] if 0 <= i < len(tokens))
        .decode("utf-8", "replace")
        .strip()
    )


if __name__ == "__main__":
    pcm = sys.stdin.buffer.read(640001)
    print(json.dumps({"text": transcribe(pcm, sys.argv[1])}), flush=True)
