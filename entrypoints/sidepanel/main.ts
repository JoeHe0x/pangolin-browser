import { mount } from 'svelte';
import App from './App.svelte';
import { initAppearance } from '../../lib/appearance.svelte';
import '../../lib/theme/theme.css';

await initAppearance();

mount(App, { target: document.getElementById('app')! });
