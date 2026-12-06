import { defineConfig } from 'vite';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { config } from './src/config.js';

const publicRoot = fileURLToPath(new URL('./public/', import.meta.url));
const musicPath = resolve(publicRoot, config.music.path.replace(/^\/+/, ''));
const relativeMusic = relative(publicRoot, musicPath);
const musicAvailable = config.music.enabled && Boolean(relativeMusic) && !isAbsolute(relativeMusic) &&
  relativeMusic !== '..' && !relativeMusic.startsWith('..' + sep) && Boolean(statSync(musicPath, { throwIfNoEntry: false })?.isFile());

export default defineConfig({
  base: './',
  define: { __ETERNAL_BLOOM_MUSIC__: JSON.stringify(musicAvailable) },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true }
});