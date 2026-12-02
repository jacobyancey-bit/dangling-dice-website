/**
 * What plays when, in loop mode (the pattern over and over) and song mode (the pattern wherever a track
 * has a clip). Used by live playback, the offline render and the MIDI export, so they agree. No browser
 * APIs; tested in Node.
 */

export const loopSteps = (project) => project.loopBars * 16;
export const playSteps = (project) => (project.song.enabled ? project.song.bars * 16 : loopSteps(project));

/** The clip a track plays at a bar, or null. A later-starting clip covers an earlier one. */
export function clipAt(track, bar) {
  let best = null;
  for (const c of track.clips) if (bar >= c.start && bar < c.start + c.bars && (!best || c.start >= best.start)) best = c;
  return best;
}

/** The step of the pattern heard at a step of playback, or -1 when the track is silent there. */
export function patternStep(project, track, step) {
  if (!project.song.enabled) return step < loopSteps(project) ? step : -1;
  const clip = clipAt(track, Math.floor(step / 16));
  return clip ? (step - clip.start * 16) % loopSteps(project) : -1;
}

/** Every track's notes at their absolute steps. A clip's end cuts its notes short. */
export function flatten(project) {
  const steps = playSteps(project);
  return project.tracks.map((track) => {
    if (!project.song.enabled) return { ...track, notes: track.notes.filter((n) => n.step >= 0 && n.step < steps) };
    const notes = [];
    const byStep = new Map();
    for (const n of track.notes) {
      const s = Math.floor(n.step);
      if (!byStep.has(s)) byStep.set(s, []);
      byStep.get(s).push(n);
    }
    for (let bar = 0; bar < project.song.bars; bar++) {
      const clip = clipAt(track, bar);
      if (!clip) continue;
      for (let i = 0; i < 16; i++) {
        const step = bar * 16 + i;
        for (const n of byStep.get((step - clip.start * 16) % loopSteps(project)) || []) {
          const at = step + (n.step - Math.floor(n.step));
          const copy = { ...n, step: at };
          if (n.durationSteps) copy.durationSteps = Math.min(n.durationSteps, (clip.start + clip.bars) * 16 - at);
          notes.push(copy);
        }
      }
    }
    return { ...track, notes };
  });
}

/** An automation lane's value at a step: straight lines between its points, held at the ends. */
export function automationValue(points, step) {
  if (!points.length) return null;
  if (step <= points[0].step) return points[0].value;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    if (step <= b.step) return b.step === a.step ? b.value : a.value + ((b.value - a.value) * (step - a.step)) / (b.step - a.step);
  }
  return points[points.length - 1].value;
}
