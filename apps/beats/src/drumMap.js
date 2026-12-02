/**
 * General MIDI percussion notes (channel 10) for every drum sound in Beats. No browser APIs, so it
 * is tested in Node (apps/api/tests/beatsMidi.test.js).
 *
 * Within a kit each sound gets its own note, so a DAW can tell them apart. The one exception is the
 * conga slap and mute, which General MIDI doesn't distinguish. Sounds with no General MIDI
 * equivalent (tape stop, water drop...) use a spare percussion note, marked "no GM equivalent".
 */
export const GM_DRUM_NOTES = {
  // Aliases used by the step grid and the recorder
  kick: 36, kick_punchy: 36, acoustic_kick: 36, 808: 36,
  snare: 38, acoustic_snare: 38,
  hat: 42, hihat: 42,
  clap: 39,
  perc: 76, woodblock: 76,

  // Studio acoustic kit
  kick_acoustic: 36, sidestick: 37, snare_acoustic: 38, clap_acoustic: 39, snare_rim: 40,
  tom_floor: 41, tom_mid: 47, tom_high: 50,
  hat_closed: 42, hat_pedal: 44, hat_open: 46,
  crash_acoustic: 49, ride_acoustic: 51, china_acoustic: 52, ride_bell: 53, splash_acoustic: 55,
  tambourine: 54, cowbell_real: 56,

  // 808 kit
  '808_sub': 36, '808_rim': 37, '808_snare': 38, '808_clap': 39, '808_snare_hi': 40,
  '808_tom_low': 45, '808_tom_mid': 47, '808_tom_hi': 50,
  '808_hat_closed': 42, '808_hat_roll': 44, '808_hat_open': 46,
  '808_crash': 49, '808_reverse': 57, '808_cowbell': 56, '808_clave': 75, '808_shaker': 70,

  // 909 kit
  '909_kick': 36, '909_rim': 37, '909_snare': 38, '909_clap': 39,
  '909_tom_low': 45, '909_tom_mid': 47, '909_tom_hi': 50,
  '909_hat_closed': 42, '909_hat_pedal': 44, '909_hat_open': 46,
  '909_ride': 51, '909_crash': 49,
  sub_drop: 35, house_shaker: 70, club_cowbell: 56,
  synth_zap: 79, // no GM equivalent

  // Lo-fi kit
  lofi_kick: 36, lofi_snap: 39, lofi_snare: 38, lofi_rim: 37, lofi_brush: 40,
  lofi_tom_low: 45, lofi_tom_hi: 50, lofi_hat_closed: 42, lofi_hat_open: 46,
  lofi_shaker: 70, lofi_bell: 53, lofi_clave: 75,
  lofi_kalimba: 76, tape_stop: 58, water_drop: 78, vinyl_burst: 69, // no GM equivalent

  // Latin kit
  conga_low: 64, conga_high: 63, conga_slap: 62, conga_mute: 62,
  bongo_low: 61, bongo_high: 60, timbale_low: 66, timbale_high: 65, timbale_rim: 37,
  guiro_short: 73, guiro_long: 74, maracas: 70, agogo_low: 68, agogo_high: 67, latin_clave: 75,
};

/** The note for a drum sound; `fallback` is for sounds that aren't in the map. */
export function drumNote(sound, fallback = 37) {
  const key = String(sound ?? '').toLowerCase();
  return Object.hasOwn(GM_DRUM_NOTES, key) ? GM_DRUM_NOTES[key] : fallback;
}
