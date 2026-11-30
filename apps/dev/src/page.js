/**
 * Secondary pages (/pii-benchmark): static content, so this only loads the styles, the icons and the
 * shell's menu behavior. Every page works without it.
 */
import './style.css';
import { initStudioShell, hydrateIcons } from '@dangling-dice/shared';

hydrateIcons();
initStudioShell();
