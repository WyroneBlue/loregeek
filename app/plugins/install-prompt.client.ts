/** Captures the browser's install event as early as possible (see useInstallPrompt). */
export default defineNuxtPlugin(() => {
    startInstallPromptCapture()
})
