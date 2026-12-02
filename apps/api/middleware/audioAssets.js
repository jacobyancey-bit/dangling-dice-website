import express from 'express';

/**
 * Audio files under /samples/ and /packs/ either exist or are a real 404. They must never get the
 * Beats page instead: a player that asks for a missing MP3 and receives 200 HTML can't tell that it
 * should try its next source.
 */
export const isAudioAssetPath = (path) => /^\/(samples|packs)(\/|$)/.test(path);

export function serveAudioAssets(distPath, staticOptions) {
  const files = express.static(distPath, { ...staticOptions, extensions: false, index: false, redirect: false });
  return (req, res, next) => {
    if (!isAudioAssetPath(req.path)) return next();
    return files(req, res, () => {
      // Not cached, so a file added by the next deploy is picked up at once
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).type('text/plain').send('Not found');
    });
  };
}
