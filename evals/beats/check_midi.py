#!/usr/bin/env python3
"""
Checks Beats' exported .MID files with mido, an independent MIDI library (standing in for opening
them in MuseScore or a DAW). Trust plan, Phase 2B.

    pip install mido
    node e2e/tools/capture-midi-exports.mjs http://127.0.0.1:3002 out/
    python evals/beats/check_midi.py out/

Prints each file's format, tempo and notes (bar.beat.tick, length, pitch, channel), and fails if
the project export isn't 100 BPM with drums on channel 10 and piano notes at their real lengths.
"""
import sys
from pathlib import Path

import mido

NAMES = {36: "kick", 38: "snare", 39: "clap", 42: "closed hat", 56: "cowbell", 76: "woodblock"}


def notes_of(mid):
    out = []
    for i, track in enumerate(mid.tracks):
        tick, opened = 0, {}
        for msg in track:
            tick += msg.time
            if msg.type == "note_on" and msg.velocity > 0:
                opened[(msg.channel, msg.note)] = tick
            elif msg.type in ("note_off", "note_on"):
                start = opened.pop((msg.channel, msg.note))
                out.append({"track": i, "tick": start, "len": tick - start, "pitch": msg.note, "ch": msg.channel + 1})
        assert not opened, f"track {i}: notes never switched off: {opened}"
    return sorted(out, key=lambda n: (n["tick"], n["track"], n["pitch"]))


def tempo_of(mid):
    for track in mid.tracks:
        for msg in track:
            if msg.type == "set_tempo":
                return mido.tempo2bpm(msg.tempo)
    return None


def where(tick, tpb):
    bar, rem = divmod(tick, tpb * 4)
    beat, t = divmod(rem, tpb)
    return f"{bar + 1}.{beat + 1}.{t:03d}"


def describe(path):
    mid = mido.MidiFile(path)
    notes = notes_of(mid)
    print(f"\n{path.name}: format {mid.type}, {len(mid.tracks)} track(s), {mid.ticks_per_beat} ticks/beat, "
          f"{tempo_of(mid):.1f} BPM, {mid.length:.2f} s")
    for t in mid.tracks:
        print(f"  track '{t.name}'")
    for n in notes[:24]:
        label = NAMES.get(n["pitch"], "") if n["ch"] == 10 else ""
        print(f"  {where(n['tick'], mid.ticks_per_beat)}  len {n['len']:4d}  pitch {n['pitch']:3d}  ch {n['ch']:2d}  {label}")
    if len(notes) > 24:
        print(f"  … {len(notes) - 24} more")
    return mid, notes


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    problems = []

    mid, notes = describe(out / "project.mid")
    if round(tempo_of(mid)) != 100:
        problems.append("project: tempo is not 100 BPM")
    if mid.type != 1 or len(mid.tracks) != 2:
        problems.append("project: expected format 1 with a piano track and a drum track")
    drums = [n for n in notes if n["pitch"] in (36, 38)]
    piano = [n for n in notes if n["pitch"] in (60, 64)]
    if not drums or any(n["ch"] != 10 for n in drums):
        problems.append("project: drums are not on channel 10")
    if [(n["tick"], n["len"], n["pitch"]) for n in piano] != [(0, 480, 60), (960, 240, 64)]:
        problems.append(f"project: piano notes wrong: {piano}")
    if mid.length < 4.79 or mid.length > 4.81:
        problems.append(f"project: 2 bars at 100 BPM should last 4.80 s, not {mid.length:.2f}")

    mid, notes = describe(out / "euclidean.mid")
    if any(n["ch"] != 10 for n in notes):
        problems.append("euclidean: drums are not on channel 10")

    describe(out / "progression.mid")

    print()
    if problems:
        print("PROBLEMS:\n- " + "\n- ".join(problems))
        sys.exit(1)
    print("All MIDI checks passed.")


if __name__ == "__main__":
    main()
