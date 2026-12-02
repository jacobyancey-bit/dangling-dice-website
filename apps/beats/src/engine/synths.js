/** The modelled instruments (syn:<preset>). Their code loads with the first one used. */
import { PRESETS } from './worklets/synthDsp.js';
import workletUrl from './worklets/synth.worklet.js?worker&url';

const modules = new WeakMap(); // context -> Promise

export const list = () => Object.entries(PRESETS).map(([id, [name]]) => ({ id: `syn:${id}`, name }));
export const info = (id) => ({ name: PRESETS[id.slice(4)]?.[0] });

export async function load(id, ctx) {
  const preset = id.slice(4);
  if (!Object.hasOwn(PRESETS, preset)) throw new Error('unknown instrument');
  if (!modules.has(ctx)) modules.set(ctx, ctx.audioWorklet.addModule(workletUrl));
  await modules.get(ctx);
  return { processor: 'dds-synth', options: { preset } };
}
