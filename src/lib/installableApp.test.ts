import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildManageItems } from '../components/manageNav';

const root = path.resolve(__dirname, '../..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.json'), 'utf8'));

// Chrome and Edge offer "Install Teajia" from this manifest; the installed
// app's right-click menu opens these Manage rooms directly.
describe('the installed app', () => {
  it('opens in its own window with the icons Chrome needs', () => {
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    for (const icon of manifest.icons) expect(fs.existsSync(path.join(root, 'public', icon.src))).toBe(true);
  });

  it('every shortcut goes to a Manage room that exists, under the same word', () => {
    const rooms = buildManageItems({ hasCatalog: true, hasSell: true, hasPublish: true, hasStock: true, isAdmin: true, isOwnerTier: true, platformRole: null });
    expect(manifest.shortcuts.map((s: { name: string }) => s.name)).toContain('Stock');
    for (const shortcut of manifest.shortcuts) {
      const room = rooms.find((r: { path: string }) => r.path === shortcut.url);
      expect(room, shortcut.url).toBeTruthy();
      expect(room?.label).toBe(shortcut.name);
    }
  });
});
