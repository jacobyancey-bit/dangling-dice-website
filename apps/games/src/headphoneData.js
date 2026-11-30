/**
 * Per-headphone correction EQ (trust plan, Phase 2C / Phase 4). One entry per headphone; each becomes a static
 * page at /headphones/<id> via `node scripts/build-headphone-pages.js`.
 *
 * Corrections are copied unchanged from AutoEQ (https://github.com/jaakkopasanen/AutoEq, MIT licence) at a
 * pinned commit, so anyone can check them. We publish only the resulting EQ settings, not the measurement data.
 *
 * evidence.status:
 *   'measurement-based'  AutoEQ's correction from a published measurement; not yet checked by ear
 *   'listened'           also checked by ear on our own unit; fill in listenedOn and notes
 */

const AUTOEQ_REPO = 'https://github.com/jaakkopasanen/AutoEq';

export const HEADPHONES = [
  {
    id: 'razer-blackshark-v2-hyperspeed',
    name: 'Razer BlackShark V2 HyperSpeed',
    shortName: 'BlackShark V2 HyperSpeed',
    kind: 'Over-ear wireless gaming headset',
    pageUrl: 'https://games.dangling-dice-studios.com/headphones/razer-blackshark-v2-hyperspeed',
    source: {
      measuredBy: 'RTINGS.com',
      rig: 'Brüel & Kjær 5128',
      autoeqCommit: '38fdd9fea708d53c367cddb4042aeabb00c0702b',
      autoeqCommitDate: '2025-05-14',
      autoeqUrl: `${AUTOEQ_REPO}/tree/38fdd9fea708d53c367cddb4042aeabb00c0702b/results/Rtings/Bruel%20%26%20Kjaer%205128%20over-ear/Razer%20BlackShark%20V2%20HyperSpeed`,
      retrieved: '2026-11-30',
    },
    // AutoEQ "Razer BlackShark V2 HyperSpeed ParametricEQ.txt", unchanged
    correction: {
      preamp: -6.4,
      filters: [
        { type: 'LSC', fc: 105, gain: 6.3, q: 0.7 },
        { type: 'PK', fc: 396, gain: 4.8, q: 1.3 },
        { type: 'PK', fc: 111, gain: -4.5, q: 1.07 },
        { type: 'PK', fc: 2074, gain: -4.1, q: 1.89 },
        { type: 'PK', fc: 71, gain: 3.3, q: 2.71 },
        { type: 'HSC', fc: 10000, gain: 5.5, q: 0.7 },
        { type: 'PK', fc: 6028, gain: -5.7, q: 5.26 },
        { type: 'PK', fc: 9210, gain: -3.9, q: 2.6 },
        { type: 'PK', fc: 4550, gain: 4.0, q: 3.71 },
        { type: 'PK', fc: 1040, gain: -0.6, q: 2.85 },
      ],
    },
    // AutoEQ "Razer BlackShark V2 HyperSpeed FixedBandEQ.txt": 10 octave bands (Q 1.41), for 10-band graphic EQs
    fixedBand: {
      preamp: -10.2,
      bands: [
        { hz: 31, gain: 6.0 }, { hz: 62, gain: 6.1 }, { hz: 125, gain: -3.6 }, { hz: 250, gain: 1.7 },
        { hz: 500, gain: 3.8 }, { hz: 1000, gain: 0.0 }, { hz: 2000, gain: -4.5 }, { hz: 4000, gain: 2.0 },
        { hz: 8000, gain: -3.1 }, { hz: 16000, gain: 10.5 },
      ],
    },
    evidence: { status: 'listened', listenedOn: '2026-11-30', notes: null },
    setupNotes: [
      'Equalizer APO works on the headset when it is connected with its 2.4 GHz USB dongle or a USB cable. In the Equalizer APO Configurator, the device is called "Razer BlackShark V2 HS USB Speakers": tick it, then restart.',
      'On our unit the EQ had no effect until we changed Equalizer APO’s install mode for this device to SFX/MFX. In the Configurator, tick "Troubleshooting options" next to Razer BlackShark V2 HS USB Speakers, choose SFX/MFX as the install mode, then restart. Try this first if the correction doesn’t change the sound.',
      'Turn off any EQ, THX Spatial Audio or other enhancement in Razer Synapse while you use this correction, or the two will stack.',
      'The 16 kHz band in the 10-band version is a large boost that mostly affects very high treble. If it sounds harsh or hissy, lower it first.',
    ],
  },
];

export const headphoneById = (id) => HEADPHONES.find((h) => h.id === id);
