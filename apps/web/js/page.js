/**
 * Secondary pages (/tools, /privacy, /terms): static content, so this only adds icons and the
 * shell's menu behavior. Every page works without it.
 */
import { initStudioShell, hydrateIcons } from '@dangling-dice/shared';

hydrateIcons();
initStudioShell();
