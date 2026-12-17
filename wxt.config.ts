import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import extensionKey from './extension-key.json' with { type: 'json' };

export default defineConfig({
  modules: ['@wxt-dev/module-svelte'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Pangolin Browser',
    description: 'A thin browser skin for your local coding agent.',
    key: extensionKey.key,
    permissions: ['sidePanel', 'nativeMessaging', 'activeTab', 'scripting', 'tabGroups', 'storage', 'debugger', 'bookmarks', 'history'],
    // captureVisibleTab only accepts '<all_urls>' (or a user-gesture activeTab), not http(s) patterns.
    host_permissions: ['<all_urls>'],
    action: { default_title: 'Open Pangolin' },
  },
});
