/** WAV files from audio channels: 16-bit (with triangular dither) or 24-bit. Tested in Node. */
export function encodeWav(channels, sampleRate, bits = 24) {
  const frames = channels[0].length;
  const bytes = bits / 8;
  const size = frames * channels.length * bytes;
  const view = new DataView(new ArrayBuffer(44 + size));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels.length * bytes, true);
  view.setUint16(32, channels.length * bytes, true);
  view.setUint16(34, bits, true);
  text(36, 'data');
  view.setUint32(40, size, true);
  const max = 2 ** (bits - 1) - 1;
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (const ch of channels) {
      const dither = bits === 16 && ch[i] !== 0 ? Math.random() - Math.random() : 0;
      const v = Math.max(-max - 1, Math.min(max, Math.round(ch[i] * max + dither)));
      if (bits === 16) view.setInt16(at, v, true);
      else {
        view.setUint8(at, v & 255);
        view.setInt16(at + 1, v >> 8, true);
      }
      at += bytes;
    }
  }
  return view.buffer;
}
