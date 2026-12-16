"""Convert the locally installed Whisper large-v3 MLX weights to a CPU-only CTranslate2 model."""

from pathlib import Path
import importlib.metadata
import json
import os
import runpy
import tempfile

import numpy as np
from ctranslate2.specs.whisper_spec import WhisperSpec

root = Path(__file__).resolve().parents[1] / ".journey-local"
source = (
    Path.home()
    / ".cache/huggingface/hub/models--mlx-community--whisper-large-v3-mlx/snapshots"
)
weights = next(source.glob("*/weights.npz"))
target = root / "whisper-ct2"
if target.exists():
    raise SystemExit("Use the existing local model at .journey-local/whisper-ct2")
os.umask(0o077)
# Read the package's vocabulary and filters without initializing its Metal runtime.
assets = importlib.metadata.distribution("mlx-whisper").locate_file("mlx_whisper")
tokenizer = runpy.run_path(str(assets / "tokenizer.py"))["get_encoding"](
    "multilingual", 100
)
config = json.loads((weights.parent / "config.json").read_text())
assert config["n_vocab"] == tokenizer.n_vocab and config["n_mels"] == 128
spec = WhisperSpec(
    config["n_audio_layer"],
    config["n_audio_head"],
    config["n_text_layer"],
    config["n_text_head"],
)
w = np.load(weights, allow_pickle=False)


def norm(layer, name):
    layer.gamma = w[name + ".weight"]
    layer.beta = w[name + ".bias"]


def linear(layer, name):
    layer.weight = w[name + ".weight"]
    layer.bias = w[name + ".bias"]


def attention(layer, name, cross):
    norm(layer.layer_norm, name + "_ln")
    query = w[name + ".query.weight"]
    bias = w[name + ".query.bias"]
    kv = [w[name + ".key.weight"], w[name + ".value.weight"]]
    biases = [np.zeros_like(bias), w[name + ".value.bias"]]
    if cross:
        layer.linear[0].weight = query
        layer.linear[0].bias = bias
    else:
        kv.insert(0, query)
        biases.insert(0, bias)
    layer.linear[-2].weight = np.concatenate(kv)
    layer.linear[-2].bias = np.concatenate(biases)
    linear(layer.linear[-1], name + ".out")


for name in ("conv1", "conv2"):
    conv = getattr(spec.encoder, name)
    conv.weight = w["encoder." + name + ".weight"].transpose(0, 2, 1).copy()
    conv.bias = w["encoder." + name + ".bias"]
half = config["n_audio_state"] // 2
angles = np.outer(
    np.arange(config["n_audio_ctx"]),
    np.exp(-np.log(10000) * np.arange(half) / (half - 1)),
)
spec.encoder.position_encodings.encodings = np.hstack(
    (np.sin(angles), np.cos(angles))
).astype(np.float32)
spec.decoder.position_encodings.encodings = w["decoder.positional_embedding"]
spec.decoder.embeddings.weight = spec.decoder.projection.weight = w[
    "decoder.token_embedding.weight"
]
norm(spec.encoder.layer_norm, "encoder.ln_post")
norm(spec.decoder.layer_norm, "decoder.ln")
for section in ("encoder", "decoder"):
    for i, layer in enumerate(getattr(spec, section).layer):
        prefix = f"{section}.blocks.{i}."
        attention(layer.self_attention, prefix + "attn", False)
        if section == "decoder":
            attention(layer.attention, prefix + "cross_attn", True)
        norm(layer.ffn.layer_norm, prefix + "mlp_ln")
        linear(layer.ffn.linear_0, prefix + "mlp1")
        linear(layer.ffn.linear_1, prefix + "mlp2")

specials = {tokenizer.encode_single_token(s): s for s in tokenizer.special_tokens_set}
vocab = [specials.get(i, str(i)) for i in range(tokenizer.n_vocab)]
spec.config.lang_ids = list(range(vocab.index("<|en|>"), vocab.index("<|translate|>")))
spec.config.suppress_ids_begin = [220, tokenizer.eot_token]
spec.config.suppress_ids = list(range(tokenizer.eot_token + 1, vocab.index("<|0.00|>")))
spec.config.alignment_heads = w["alignment_heads"].tolist()
spec.register_vocabulary(vocab)
spec.validate()
spec.optimize(quantization="int8")
with tempfile.TemporaryDirectory(dir=root) as tmp:
    path = Path(tmp) / "converted"
    path.mkdir()
    spec.save(str(path))
    np.save(
        path / "mel.npy",
        np.load(assets / "assets/mel_filters.npz", allow_pickle=False)["mel_128"],
    )
    (path / "tokens.json").write_text(
        json.dumps(
            [
                tokenizer.decode_single_token_bytes(i).hex()
                for i in range(tokenizer.eot_token)
            ]
        )
    )
    # Short domain vocabulary, identical for every request in a given language.
    hints = {
        "en": " Montréal, restaurants, sushi, pizza, ramen, tacos, falafel, pad thai, pasta, burgers, curry, poutine, sandwiches, salad, brunch.",
        "fr": " Montréal, restaurants, sushi, pizza, ramen, tacos, falafel, pad thaï, pâtes, burgers, curry, poutine, sandwichs, salade, brunch.",
    }
    prompts = {}
    for language, hint in hints.items():
        control = [
            "<|startoftranscript|>",
            f"<|{language}|>",
            "<|transcribe|>",
            "<|notimestamps|>",
        ]
        prompts[language] = [
            vocab.index("<|startofprev|>"),
            *tokenizer.encode(hint),
            *[vocab.index(t) for t in control],
        ]
    (path / "prompts.json").write_text(json.dumps(prompts))
    path.rename(target)
print("Local CPU model ready")
