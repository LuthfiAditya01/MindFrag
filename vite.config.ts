/// <reference types="vite/client" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import tailwindcss from '@tailwindcss/vite'
import icon from './src/assets/img/logo.png'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'MindFrag',
        short_name: 'MindFrag',
        description: 'Collect your mind fragments',
        theme_color: '#0f172a',
        icons: [
          {
            src: icon,
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: icon,
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      }
    })
  ]
})