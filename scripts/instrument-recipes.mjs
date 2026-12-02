/**
 * What goes into each instrument pack. Sources are pinned to a commit. Licences were read at the
 * source on 2026-12-02; see packages/shared/licenses/SOUNDS.md.
 */
export const SOURCES = {
  salamander: {
    repo: 'sfzinstruments/SalamanderGrandPiano', commit: '3382bf9496bba2486f5ab0de55a264d1dfc38404',
    licence: 'CC BY 3.0', licenceUrl: 'https://creativecommons.org/licenses/by/3.0/',
    credit: 'Salamander Grand Piano V3 by Alexander Holm',
    note: 'Adapted: five of the sixteen velocity layers, trimmed, level-matched and converted to Opus and AAC.',
  },
  vcsl: {
    repo: 'sgossner/VCSL', commit: 'c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e',
    licence: 'CC0 1.0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    credit: 'Versilian Community Sample Library by Versilian Studios and contributors',
    note: 'Adapted: trimmed, level-matched, some looped, converted to Opus and AAC.',
  },
  vsco: {
    repo: 'sgossner/VSCO-2-CE', commit: '440300901dfe9275fd84e0b7763af1f8443ae62e',
    licence: 'CC0 1.0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    credit: 'VS Chamber Orchestra: Community Edition by Versilian Studios / Sam Gossner and Ivy Audio / Simon Dalzell',
    note: 'Adapted: trimmed, level-matched, looped, converted to Opus and AAC.',
  },
};

const NOTE = '([A-G]#?-?\\d)';
const re = (s) => new RegExp('^' + s.replace('NOTE', NOTE) + '\\.(wav|flac)$');

const SOFT_LOUD = (soft, loud) => [{ test: soft, vlo: 1, vhi: 75 }, { test: loud, vlo: 76, vhi: 127 }];
const THREE = (a, b, c) => [{ test: a, vlo: 1, vhi: 50 }, { test: b, vlo: 51, vhi: 95 }, { test: c, vlo: 96, vhi: 127 }];
const ONE = [{ test: /./, vlo: 1, vhi: 127 }];
const Z = 'Chordophones/Zithers/';

/**
 * Melodic recipes: dir, match (group 1 = note name), layers [{ test, vlo, vhi }] quietest first,
 * octave: what to add to the note name's octave so that C4 = 60 (checked against detected pitch),
 * every: keep every nth recorded note, max: [seconds at the lowest note, at the highest],
 * gain: a correction at playback, note: replaces the source's note,
 * loop: sustaining sounds, starter: which layer loads first, starterEvery: thin the starter tier.
 */
export const MELODIC = {
  salamander: {
    version: 1, source: 'salamander', name: 'Grand Piano', dir: 'Samples', match: re('NOTEv(?:3|6|9|12|15)'), octave: 0,
    layers: [
      { test: /v3\./, vlo: 1, vhi: 36 }, { test: /v6\./, vlo: 37, vhi: 56 }, { test: /v9\./, vlo: 57, vhi: 80 },
      { test: /v12\./, vlo: 81, vhi: 104 }, { test: /v15\./, vlo: 105, vhi: 127 },
    ],
    xfade: 12, dynamics: 0.5, max: [11, 3], starter: 2, starterEvery: 2, every: 1, release: 0.25,
    rel: { dir: 'Samples', match: /^rel(\d+)\.flac$/, midiOf: (n) => Number(n) + 20, every: 3, gainDb: -32 },
  },
  // For phones and Save-Data (packs.js LITE): about 70 MiB decoded, under their 128 MiB cap
  'salamander-lite': {
    version: 1, source: 'salamander', name: 'Grand Piano', dir: 'Samples', match: re('NOTEv(?:3|9|15)'), octave: 0,
    note: 'Adapted: three of the sixteen velocity layers and every other recorded note, trimmed, level-matched and converted to Opus and AAC.',
    layers: [{ test: /v3\./, vlo: 1, vhi: 46 }, { test: /v9\./, vlo: 47, vhi: 92 }, { test: /v15\./, vlo: 93, vhi: 127 }],
    xfade: 16, dynamics: 0.5, max: [6, 2.5], starter: 1, every: 2, release: 0.25, gain: 0.715, // the full pack's level
  },
  'knight-upright': {
    version: 1, source: 'vcsl', name: 'Upright Piano', dir: Z + 'Upright Piano, Knight/Sustains', octave: 1,
    match: re('Player_vl[12]_rr1_NOTE'), layers: SOFT_LOUD(/_vl1_/, /_vl2_/),
    xfade: 24, dynamics: 0.7, max: [9, 3], starter: 0, starterEvery: 2, every: 2, release: 0.22,
    rel: { dir: Z + 'Upright Piano, Knight/Releases', match: re('Player_rel_rr1_NOTE'), every: 2, gainDb: -6 },
  },
  'fm-piano': {
    version: 1, source: 'vcsl', name: 'FM Piano (sampled)', dir: 'Electrophones/TX81Z/FM Piano', octave: 0,
    match: re('FMPiano_NOTE_vl[123]'), layers: THREE(/_vl1/, /_vl2/, /_vl3/),
    xfade: 20, dynamics: 0.5, max: [6, 3], starter: 1, every: 1, release: 0.3,
  },
  harpsichord: {
    version: 1, source: 'vcsl', name: 'Harpsichord', dir: Z + 'Harpsichord, English/Sustains/Normal', octave: 1,
    match: re('ZuckermannKitHarpsi_Normal_Sus_NOTE_rr1'), layers: ONE,
    dynamics: 0.15, max: [6, 2.5], every: 1, release: 0.12,
    rel: { dir: Z + 'Harpsichord, English/Releases/Normal', match: re('ZuckermannKitHarpsi_Normal_Rel_NOTE_rr1'), every: 1, gainDb: -3 },
  },
  'pipe-organ': {
    version: 1, source: 'vcsl', name: 'Pipe Organ', dir: 'Aerophones/Edge-blown Aerophones/Pipe Organ/Loud', octave: 1,
    match: re('Rode_Man3Open_NOTE'), layers: ONE, dynamics: 0.1, loop: true, every: 1, release: 0.35,
  },
  'concert-harp': {
    version: 1, source: 'vcsl', name: 'Concert Harp', dir: 'Chordophones/Composite Chordophones/Concert Harp', octave: 0,
    match: re('KSHarp_NOTE_m?f\\d'), layers: SOFT_LOUD(/_mf\d/, /_f\d/),
    xfade: 20, dynamics: 0.7, max: [6, 2.5], every: 1, release: 0.6,
  },
  vibraphone: {
    version: 1, source: 'vcsl', name: 'Vibraphone', dir: 'Idiophones/Struck Idiophones/Vibraphone/Soft Mallets', octave: 1,
    match: re('Vibes_soft_NOTE_v[12]_rr\\d_Main'), layers: SOFT_LOUD(/_v1_/, /_v2_/),
    xfade: 24, dynamics: 0.7, max: [6, 3], every: 1, release: 0.4,
  },
  marimba: {
    version: 1, source: 'vcsl', name: 'Marimba', dir: 'Idiophones/Struck Idiophones/Marimba', octave: 1,
    match: re('Marimba_hit_Outrigger_NOTE_(?:soft|med|loud)_01'), layers: THREE(/_soft_/, /_med_/, /_loud_/),
    xfade: 20, dynamics: 0.6, max: [2.5, 1], starter: 1, every: 1, release: 0.5,
  },
  glockenspiel: {
    version: 1, source: 'vcsl', name: 'Glockenspiel', dir: 'Idiophones/Struck Idiophones/Glockenspiel', octave: 1,
    match: re('glock_(?:soft|medium|loud)_NOTE_0\\d'), layers: THREE(/_soft_/, /_medium_/, /_loud_/),
    xfade: 20, dynamics: 0.6, max: [4, 3], starter: 1, every: 1, release: 0.6,
  },
  'thumb-piano': {
    version: 1, source: 'vcsl', name: 'Thumb Piano', dir: 'Idiophones/Plucked Idiophones/Kalimba, Kenya', octave: 1,
    match: re('Mbira6_Normal_MainSpirit_NOTE_k\\d+_vl3_rr2'), layers: ONE, dynamics: 0.8, max: [4, 3], every: 1, release: 0.3,
  },
  'tenor-sax': {
    version: 1, source: 'vcsl', name: 'Tenor Sax', dir: 'Aerophones/Reed Aerophones/Tenor Saxophone/Vibrato', octave: 1,
    match: re('BrettTenor_Vib_Main_NOTE_var\\d'), layers: ONE, dynamics: 0.7, loop: true, every: 1, release: 0.18,
  },
  violins: {
    version: 1, source: 'vsco', name: 'Violin Section', dir: 'Strings/Violin Section/susVib', octave: 1,
    match: re('VlnEns_susVib_NOTE_v[12]'), layers: SOFT_LOUD(/_v1/, /_v2/),
    xfade: 24, dynamics: 0.6, loop: true, every: 1, release: 0.35,
  },
  violas: {
    version: 1, source: 'vsco', name: 'Viola Section', dir: 'Strings/Viola Section/susvib', octave: 1,
    match: re('ViolaEns_susvib_NOTE_v[12]_1'), layers: SOFT_LOUD(/_v1_/, /_v2_/),
    xfade: 24, dynamics: 0.6, loop: true, every: 1, release: 0.35,
  },
  cellos: {
    version: 1, source: 'vsco', name: 'Cello Section', dir: 'Strings/Cello Section/susvib', octave: 1,
    match: re('susvib_NOTE_v[13]_1'), layers: SOFT_LOUD(/_v1_/, /_v3_/),
    xfade: 24, dynamics: 0.6, loop: true, every: 1, release: 0.35,
  },
  contrabass: {
    version: 1, source: 'vsco', name: 'Double Bass (bowed)', dir: 'Strings/Solo Contrabass/SusVib', octave: 1,
    match: re('BKCtbss_SusVib_NOTE_v[13]_rr1'), layers: SOFT_LOUD(/_v1_/, /_v3_/),
    xfade: 24, dynamics: 0.6, loop: true, every: 1, release: 0.3,
  },
  flute: {
    version: 1, source: 'vsco', name: 'Flute', dir: 'Woodwinds/Flute/susvib', octave: 1,
    match: re('LDFlute_susvib_NOTE_v1_1'), layers: ONE, dynamics: 0.7, loop: true, every: 1, release: 0.18,
  },
  clarinet: {
    version: 1, source: 'vsco', name: 'Clarinet', dir: 'Woodwinds/Clarinet/susLong', octave: 1,
    match: re('DCClar_susLong_NOTE_v[123]_rr1_sum'), layers: THREE(/_v1_/, /_v2_/, /_v3_/),
    xfade: 20, dynamics: 0.5, loop: true, starter: 1, every: 1, release: 0.18,
  },
  oboe: {
    version: 1, source: 'vsco', name: 'Oboe', dir: 'Woodwinds/Oboe/Vib', octave: 1,
    match: re('Oboe_Vib_NOTE_v[13]_Main'), layers: SOFT_LOUD(/_v1_/, /_v3_/),
    xfade: 24, dynamics: 0.6, loop: true, every: 1, release: 0.18,
  },
  bassoon: {
    version: 1, source: 'vsco', name: 'Bassoon', dir: 'Woodwinds/Bassoon/sus', octave: 1,
    match: re('PSBassoon_NOTE_v[12]_1'), layers: SOFT_LOUD(/_v1_/, /_v2_/),
    xfade: 24, dynamics: 0.6, loop: true, every: 1, release: 0.18,
  },
  'french-horn': {
    version: 1, source: 'vsco', name: 'French Horn', dir: 'Brass/F Horn/sus', octave: 1,
    match: re('MOHorn_sus_NOTE_v[123]_1'), layers: THREE(/_v1_/, /_v2_/, /_v3_/),
    xfade: 20, dynamics: 0.5, loop: true, starter: 0, every: 1, release: 0.25,
  },
  trumpet: {
    version: 1, source: 'vsco', name: 'Trumpet', dir: 'Brass/Trumpet/sus', octave: 1,
    match: re('Sum_SHTrumpet_sus_NOTE_v[13]_rr1'), layers: SOFT_LOUD(/_v1_/, /_v3_/),
    xfade: 24, dynamics: 0.6, loop: true, every: 1, release: 0.2,
  },
  trombone: {
    version: 1, source: 'vsco', name: 'Trombone', dir: 'Brass/Tenor Trombone/sus', octave: 1,
    match: re('tenortbn_sus_NOTE_v[123]_1'), layers: THREE(/_v1_/, /_v2_/, /_v3_/),
    xfade: 20, dynamics: 0.5, loop: true, starter: 1, every: 1, release: 0.22,
  },
  tuba: {
    version: 1, source: 'vsco', name: 'Tuba', dir: 'Brass/Tuba/sus', octave: 1,
    match: re('Tuba3_sus_NOTE_v[123]_rr1_Mid'), layers: THREE(/_v1_/, /_v2_/, /_v3_/),
    xfade: 20, dynamics: 0.5, loop: true, starter: 0, every: 1, release: 0.22,
  },
};

const I = 'Idiophones/Struck Idiophones/';
const M = 'Membranophones/Struck Membranophones/';
const SNARE = 'Snare2_HitSN_v';
const TOM_LOW = ['TomL_HitS_v2', 'TomL_HitS_v3', 'TomL_HitS_v4'];

/** Drum recipes: sound -> { dir, layers: [file prefix, quietest first], choke?, semitones?, max } */
export const DRUMS = {
  'acoustic-drums': {
    version: 1, source: 'vcsl', name: 'Acoustic drums', dynamics: 0.75, xfade: 0,
    sounds: {
      snare_acoustic: { dir: M + 'Snare Drum, Modern 1', layers: [3, 5, 6, 7, 9].map((v) => SNARE + v), max: 1.5 },
      snare_rim: { dir: M + 'Snare Drum, Modern 3', layers: ['Snare4_rimshot_v2', 'Snare4_rimshot_v4'], max: 1.5 },
      sidestick: { dir: M + 'Snare Drum, Modern 2', layers: ['Snare3M_Xstick_v2'], max: 1 },
      clap_acoustic: { dir: I + 'Claps', layers: ['Clap'], max: 1 },
      hat_closed: { dir: I + 'Hi-Hat Cymbal', layers: [1, 2, 3, 4].map((v) => `HiHat_HitC_v${v}`), choke: 1, max: 1 },
      hat_pedal: { dir: I + 'Hi-Hat Cymbal', layers: ['HiHat_Close'], choke: 1, max: 1 },
      hat_open: { dir: I + 'Hi-Hat Cymbal', layers: ['HiHat_HitO'], choke: 1, max: 4 },
      tom_high: { dir: M + 'Tom 1/Stick', layers: ['TomH_HitS_v2', 'TomH_HitS_v3', 'TomH_HitS_v4'], max: 3 },
      tom_mid: { dir: M + 'Tom 2/Stick', layers: TOM_LOW, semitones: 4, max: 3 },
      tom_floor: { dir: M + 'Tom 2/Stick', layers: TOM_LOW, max: 3 },
      crash_acoustic: { dir: I + 'Suspended Cymbal 2', layers: ['pp1', 'mp1', 'mf1', 'f1'].map((v) => `susCymb2_hit_${v}`), max: 6 },
      ride_acoustic: { dir: I + 'Suspended Cymbal 1', layers: ['pp1', 'mp1', 'f1'].map((v) => `susCymb1_hit_stick_${v}`), max: 5 },
      ride_bell: { dir: I + 'Suspended Cymbal 1', layers: ['pp1', 'mf1', 'fff1'].map((v) => `susCymb1_hit_bell_${v}`), max: 5 },
      cowbell_real: { dir: I + 'Cowbells', layers: ['Cowbell1_Normal_v2', 'Cowbell1_Normal_v3'], max: 1.5 },
      tambourine: { dir: I + 'Tambourine 1', layers: ['Tamb1_Hit_v1', 'Tamb1_Hit_v2'], max: 1.5 },
    },
  },
  percussion: {
    version: 1, source: 'vcsl', name: 'Hand percussion', dynamics: 0.75, xfade: 0,
    sounds: {
      conga_low: { dir: M + 'Conga', layers: [1, 2, 3, 4].map((v) => `Tumba_HitN_v${v}`), max: 2 },
      conga_high: { dir: M + 'Conga', layers: [1, 2, 3].map((v) => `Quinto_HitN_v${v}`), max: 2 },
      conga_mute: { dir: M + 'Conga', layers: [1, 2].map((v) => `Quinto_HitFM1_v${v}`), max: 1.5 },
      bongo_low: { dir: M + 'Bongos', layers: [1, 2, 3].map((v) => `BongoL_Hit1_v${v}`), max: 1.5 },
      bongo_high: { dir: M + 'Bongos', layers: [1, 2, 3].map((v) => `BongoH_Hit1_v${v}`), max: 1.5 },
      guiro_short: { dir: I + 'Guiro', layers: ['Guiro_Hit'], max: 1 },
      guiro_long: { dir: I + 'Guiro', layers: ['Guiro_Med'], max: 1.5 },
      maracas: { dir: I + 'Shaker, Small', layers: ['Mid_ShakerHighFaster_Down'], max: 1 },
      agogo_low: { dir: I + 'Agogo Bells', layers: ['Agogo_Low_v1', 'Agogo_Low_v2'], max: 2 },
      agogo_high: { dir: I + 'Agogo Bells', layers: [1, 2, 3].map((v) => `Agogo_High_v${v}`), max: 2 },
      latin_clave: { dir: I + 'Claves', layers: [1, 2, 3].map((v) => `Claves1_Hit_v${v}`), max: 1 },
      woodblock: { dir: I + 'Woodblock', layers: ['pp', 'mp', 'f', 'ff'].map((v) => `wood_click_${v}`), max: 1 },
    },
  },
};
