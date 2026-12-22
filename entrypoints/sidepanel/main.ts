import { mount } from 'svelte';
import App from './App.svelte';
import { initAppearance } from '../../lib/appearance.svelte';
import { t } from '../../lib/i18n.svelte';
import '../../lib/theme/theme.css';
import { FLOATING_FRAME } from '../../lib/ui-mode';

const target = document.getElementById('app')!;
// Plain text only: this is all a frame that did not pass the check below (or that never got an answer) ever shows.
const showNotice = (text: string) => {
  const p = document.createElement('p');
  p.className = 'p-6 text-sm text-muted-foreground';
  p.setAttribute('role', 'status');
  p.textContent = text;
  target.replaceChildren(p);
};
// Without this a page that never mounts is a blank board, e.g. a floating window left over from before an extension reload.
const slow = setTimeout(() => showNotice(t('Pangolin is taking a while to load. If this stays, close the window and open it again, or reload the page.')), 8000);

await initAppearance();

// Any web page can embed this page. In a frame it only runs as the floating window that Pangolin's own script made;
// anywhere else it shows a notice rather than hold a chat that page could overlay and trick clicks onto.
const allowed =
  window.top === window ||
  (await chrome.runtime.sendMessage({ type: FLOATING_FRAME, frameId: location.hash.slice(1) }).catch(() => false)) === true;
clearTimeout(slow);
if (allowed) mount(App, { target });
else showNotice(t("The floating window couldn't start. Close it and open it again, or reload the page."));
