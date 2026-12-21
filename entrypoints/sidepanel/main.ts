import { mount } from 'svelte';
import App from './App.svelte';
import { initAppearance } from '../../lib/appearance.svelte';
import '../../lib/theme/theme.css';
import { FLOATING_FRAME } from '../../lib/ui-mode';

await initAppearance();

// Any web page can embed this page. In a frame it only runs as the floating window that Pangolin's own script made;
// anywhere else it stays blank rather than hold a chat that page could overlay and trick clicks onto.
const allowed =
  window.top === window ||
  (await chrome.runtime.sendMessage({ type: FLOATING_FRAME, frameId: location.hash.slice(1) }).catch(() => false)) === true;
if (allowed) mount(App, { target: document.getElementById('app')! });
