/**
 * Dangling Dice Studios — homepage behavior.
 * Everything on the page works without this script; it only adds polish:
 * icons, the shell's menus, and a muted demo video that plays while it is on screen.
 */
import { initStaffCommandPalette, initPwaServiceWorker, initStudioShell, hydrateIcons } from '@dangling-dice/shared';

hydrateIcons();
initPwaServiceWorker();
initStudioShell();
initStaffCommandPalette();

// Demo videos: no bytes load until near the viewport (preload="none"). Visitors who prefer
// reduced motion or have Data Saver on keep the native controls and press play themselves.
const videos = document.querySelectorAll('.hero-video');
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const saveData = navigator.connection?.saveData;

if (videos.length > 0 && !reduceMotion && !saveData && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target;
        if (entry.isIntersecting) {
          video.play().catch(() => video.setAttribute('controls', ''));
        } else {
          video.pause();
        }
      }
    },
    { threshold: 0.4 }
  );
  for (const video of videos) {
    video.removeAttribute('controls');
    observer.observe(video);
  }
}
