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
    // Floating mode embeds the side panel page in an iframe on web pages.
    web_accessible_resources: [{ resources: ['sidepanel.html', 'icon/48.png'], matches: ['<all_urls>'] }],
    action: { default_title: 'Open Pangolin' },
    // Same as clicking the toolbar icon, in every window mode; users can change it at chrome://extensions/shortcuts.
    commands: { _execute_action: { suggested_key: { default: 'Alt+P' } } },
  },
});
