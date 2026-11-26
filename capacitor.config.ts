import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'com.loregeek.mcu',
    appName: 'Loregeek',
    // CAP_WEB_DIR lets a native build use its own `nuxi generate` output (e.g.
    // .output-cap/public) without touching dist/ or a running dev server.
    webDir: process.env.CAP_WEB_DIR || 'dist',
    server: {
        androidScheme: 'https'
    },
    plugins: {
        PushNotifications: {
            presentationOptions: ["badge", "sound", "alert"]
        },
        // Watch plan reminders (phase 13); icon from scripts/generate-android-assets.mjs.
        LocalNotifications: {
            smallIcon: 'ic_stat_loregeek',
            iconColor: '#F5A623'
        }
    }
};

export default config;