import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import type { BrowserCommand } from 'vitest/node'
import { playwright } from '@vitest/browser-playwright'
import { sveltekit } from '@sveltejs/kit/vite'

const browsers = (process.env.TEST_BROWSERS ?? 'chromium')
    .split(',')
    .filter((name) => name === 'chromium' || name === 'firefox' || name === 'webkit')

const emulateMedia: BrowserCommand<[media: 'print' | null]> = ({ page }, media) =>
    page.emulateMedia({ media })

export default defineConfig({
    plugins: [tailwindcss(), sveltekit()],
    test: {
        expect: { requireAssertions: true },
        projects: [
            {
                extends: './vite.config.ts',
                test: {
                    name: 'client',
                    fileParallelism: !browsers.includes('firefox'),
                    browser: {
                        enabled: true,
                        provider: playwright(),
                        api: { host: '127.0.0.1' },
                        screenshotFailures: false,
                        commands: { emulateMedia },
                        instances: browsers.map((browser) => ({
                            browser,
                            headless: true,
                            viewport: { width: 1280, height: 900 }
                        }))
                    },
                    include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
                    exclude: ['src/lib/server/**'],
                    setupFiles: ['src/tests/setup.browser.ts'],
                    provide: { performanceScale: process.env.CI ? 2 : 1 }
                }
            },

            {
                extends: './vite.config.ts',
                test: {
                    name: 'server',
                    environment: 'node',
                    include: ['src/**/*.{test,spec}.{js,ts}'],
                    exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
                }
            }
        ]
    }
})
