package com.loregeek.mcu.widget;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/**
 * Widget storage: the spoiler-safe payload from the web app (app/utils/widgetPayload.ts) in
 * SharedPreferences, and the next title's poster as a small JPEG in app storage.
 */
public final class WidgetData {

    private static final String PREFS = "loregeek_widget";
    private static final String KEY_PAYLOAD = "payload";
    private static final String KEY_POSTER_URL = "poster_url";
    private static final String POSTER_FILE = "widget_poster.jpg";
    private static final int MAX_POSTER_BYTES = 4 * 1024 * 1024;
    private static final int POSTER_TARGET_HEIGHT = 360;

    private WidgetData() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static void savePayload(Context context, JSONObject payload) {
        prefs(context).edit().putString(KEY_PAYLOAD, payload.toString()).apply();
    }

    /** The last payload, or null before the app has sent one. */
    public static JSONObject payload(Context context) {
        String raw = prefs(context).getString(KEY_PAYLOAD, null);
        if (raw == null) return null;
        try {
            return new JSONObject(raw);
        } catch (Exception error) {
            return null;
        }
    }

    public static File posterFile(Context context) {
        return new File(context.getFilesDir(), POSTER_FILE);
    }

    /** The stored poster, scaled for a widget, or null. */
    public static Bitmap poster(Context context) {
        File file = posterFile(context);
        if (!file.exists()) return null;
        return BitmapFactory.decodeFile(file.getAbsolutePath());
    }

    /**
     * Makes the stored poster match {@code url}: downloads it when it changed (https only, size
     * capped, scaled down), deletes it when there is none. Blocking: call off the main thread.
     */
    public static void syncPoster(Context context, String url) {
        SharedPreferences prefs = prefs(context);
        File file = posterFile(context);
        if (url == null || url.isEmpty() || !url.startsWith("https://")) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            prefs.edit().remove(KEY_POSTER_URL).apply();
            return;
        }
        if (url.equals(prefs.getString(KEY_POSTER_URL, null)) && file.exists()) return;
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(10_000);
            connection.setReadTimeout(10_000);
            connection.setInstanceFollowRedirects(true);
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return;
            byte[] bytes = readCapped(connection.getInputStream());
            if (bytes == null) return;

            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = Math.max(1, bounds.outHeight / POSTER_TARGET_HEIGHT);
            Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            if (bitmap == null) return;
            try (FileOutputStream out = new FileOutputStream(file)) {
                bitmap.compress(Bitmap.CompressFormat.JPEG, 85, out);
            }
            prefs.edit().putString(KEY_POSTER_URL, url).apply();
        } catch (Exception error) {
            // Offline or a broken image: the widget keeps the previous poster (or none).
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static byte[] readCapped(InputStream input) throws Exception {
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16 * 1024];
            int total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > MAX_POSTER_BYTES) return null;
                out.write(buffer, 0, read);
            }
            return out.toByteArray();
        }
    }
}
