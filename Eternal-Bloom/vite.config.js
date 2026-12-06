import { defineConfig, loadEnv } from 'vite';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { config } from './src/config.js';

const publicRoot = fileURLToPath(new URL('./public/', import.meta.url));
const musicPath = resolve(publicRoot, config.music.path.replace(/^\/+/, ''));
const relativeMusic = relative(publicRoot, musicPath);
const musicAvailable = config.music.enabled && Boolean(relativeMusic) && !isAbsolute(relativeMusic) &&
  relativeMusic !== '..' && !relativeMusic.startsWith('..' + sep) && Boolean(statSync(musicPath, { throwIfNoEntry: false })?.isFile());

export default defineConfig(({ command, mode }) => ({
  base: './',
  define: {
    __ETERNAL_BLOOM_LOCAL_MUSIC__: JSON.stringify(command === 'serve' && musicAvailable),
    __ETERNAL_BLOOM_MUSIC_URL__: JSON.stringify(loadEnv(mode, process.cwd(), 'Music_url').Music_url ?? '')
  },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true }
}));
