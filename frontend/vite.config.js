import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'next/link': path.resolve(__dirname, 'src/apps/public/shims/nextLink.jsx'),
      'next/navigation': path.resolve(__dirname, 'src/apps/public/shims/nextNavigation.jsx'),
      'next/image': path.resolve(__dirname, 'src/apps/public/shims/nextImage.jsx'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  define: {
    'process.env.NEXT_PUBLIC_WEBSITE_URL': JSON.stringify(
      process.env.NEXT_PUBLIC_WEBSITE_URL || process.env.VITE_PUBLIC_WEBSITE_URL || ''
    ),
  },
});
