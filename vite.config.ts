import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const content = (file: string) => readFileSync(`client/src/content/${file}`, 'utf8');

/** Writes the rules into regras.html and rules.html, so those pages need no JavaScript (ADR 06.04). */
const rulesInPage: Plugin = {
  name: 'rules-in-page',
  transformIndexHtml: (html) =>
    html.replace(/<!-- rules:(pt|en) -->/, (_, lang: string) => {
      const panels = JSON.parse(content(`rules.${lang}.json`)) as string[];
      return [content('dice.svg.html'), ...panels].join('\n');
    }),
};

export default defineConfig({
  root: 'client',
  plugins: [rulesInPage],
  build: {
    outDir: '../dist/client',
    emptyOutDir: true,
    rolldownOptions: { input: ['client/index.html', 'client/regras.html', 'client/rules.html'] },
  },
  server: {
    port: 5173,
    // only inside the dev container (docker-compose.yml): listen on all interfaces so the published port reaches Vite
    host: process.env.DEV_HOST,
    proxy: {
      '/api': 'http://localhost:3000',
      '/ws': { target: 'ws://localhost:3000', ws: true },
    },
  },
});
