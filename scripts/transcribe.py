#!/usr/bin/env python3
"""Turn a call recording (mp4, mov, m4a, mp3, wav) into a transcript .txt for Verbatim.

    python scripts/transcribe.py call.mp4                # local model, no API key
    python scripts/transcribe.py call.mp4 --engine openai # hosted, needs OPENAI_API_KEY

Needs ffmpeg on PATH. Output: <name>.transcript.txt next to the recording.
Speakers are not labelled. Verbatim still verifies every quote against the text.
"""
import argparse, os, subprocess, sys, tempfile
from pathlib import Path


def stamp(sec: float) -> str:
    sec = int(sec)
    return f"[{sec // 3600:02d}:{sec % 3600 // 60:02d}:{sec % 60:02d}]"


def extract_audio(src: Path, out_dir: Path, chunk_seconds: int) -> list[Path]:
    """Mono 16 kHz mp3, split into chunks small enough for hosted APIs."""
    pattern = out_dir / "part_%03d.mp3"
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-vn", "-ac", "1", "-ar", "16000",
         "-b:a", "48k", "-f", "segment", "-segment_time", str(chunk_seconds), str(pattern)],
        check=True,
    )
    return sorted(out_dir.glob("part_*.mp3"))


def run_local(parts: list[Path], chunk_seconds: int, model_size: str, language: str | None) -> list[str]:
    from faster_whisper import WhisperModel  # pip install faster-whisper

    model = WhisperModel(model_size, compute_type="int8")
    lines = []
    for i, part in enumerate(parts):
        segments, _ = model.transcribe(str(part), language=language, vad_filter=True)
        lines += [f"{stamp(i * chunk_seconds + s.start)} {s.text.strip()}" for s in segments]
    return lines


def run_openai(parts: list[Path], chunk_seconds: int, language: str | None) -> list[str]:
    from openai import OpenAI  # pip install openai

    client = OpenAI()
    model = os.environ.get("TRANSCRIBE_MODEL", "whisper-1")
    lines = []
    for i, part in enumerate(parts):
        with part.open("rb") as f:
            kwargs = {"model": model, "file": f}
            if language:
                kwargs["language"] = language
            text = client.audio.transcriptions.create(**kwargs).text
        lines.append(f"{stamp(i * chunk_seconds)} {text.strip()}")
    return lines


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("recording", type=Path)
    ap.add_argument("--engine", choices=["local", "openai"], default="local")
    ap.add_argument("--model", default="small", help="local model size: tiny, base, small, medium, large-v3")
    ap.add_argument("--language", default=None, help="de or en. Leave empty to detect.")
    ap.add_argument("--chunk-seconds", type=int, default=600)
    args = ap.parse_args()
    if not args.recording.exists():
        print(f"No such file: {args.recording}", file=sys.stderr)
        return 1
    with tempfile.TemporaryDirectory() as tmp:
        parts = extract_audio(args.recording, Path(tmp), args.chunk_seconds)
        if not parts:
            print("ffmpeg produced no audio. Does the file have an audio track?", file=sys.stderr)
            return 1
        lines = (run_openai(parts, args.chunk_seconds, args.language) if args.engine == "openai"
                 else run_local(parts, args.chunk_seconds, args.model, args.language))
    out = args.recording.with_suffix(".transcript.txt")
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {out} ({len(lines)} lines). Upload it in Verbatim under Calls.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
