declare module 'vitest' {
    export interface ProvidedContext {
        performanceScale: number
    }
}

declare module 'vitest/browser' {
    interface BrowserCommands {
        emulateMedia: (media: 'print' | null) => Promise<void>
    }
}

export {}
