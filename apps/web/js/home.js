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

// Demo video: no bytes load until it is near the viewport (preload="none"). Visitors who prefer
// reduced motion or have Data Saver on keep the native controls and press play themselves.
const video = document.querySelector('.hero-video');
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const saveData = navigator.connection?.saveData;

if (video && !reduceMotion && !saveData && 'IntersectionObserver' in window) {
  video.removeAttribute('controls');
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          video.play().catch(() => video.setAttribute('controls', ''));
        } else {
          video.pause();
        }
      }
    },
    { threshold: 0.4 }
  );
  observer.observe(video);
}
