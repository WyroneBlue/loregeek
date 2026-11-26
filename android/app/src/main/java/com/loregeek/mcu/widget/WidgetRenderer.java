package com.loregeek.mcu.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import com.loregeek.mcu.MainActivity;
import com.loregeek.mcu.R;
import java.util.Calendar;
import org.json.JSONObject;

/**
 * Builds the RemoteViews of both widgets from the stored payload (CPlGQ). Shows only what the
 * payload holds: the next title, progress and the next release. The day count to the release is
 * computed here, so the daily update keeps it right without the app running.
 */
public final class WidgetRenderer {

    /** Widgets at least this wide (dp) use the 4x2 layout; narrower ones the 2x2 poster card. */
    private static final int WIDE_MIN_WIDTH_DP = 250;
    private static final long DAY_MS = 86_400_000L;
    /** CPlGQ: 8 dp corners on a 96 dp wide poster. */
    private static final float POSTER_RADIUS_RATIO = 8f / 96f;

    private WidgetRenderer() {}

    /** Re-renders every Loregeek widget on the home screen. */
    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (int id : manager.getAppWidgetIds(new ComponentName(context, NextTitleWidgetProvider.class))) {
            manager.updateAppWidget(id, nextTitle(context, manager.getAppWidgetOptions(id)));
        }
        for (int id : manager.getAppWidgetIds(new ComponentName(context, CountdownWidgetProvider.class))) {
            manager.updateAppWidget(id, countdown(context));
        }
    }

    static RemoteViews nextTitle(Context context, Bundle options) {
        int minWidth = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        boolean wide = minWidth == 0 || minWidth >= WIDE_MIN_WIDTH_DP;
        RemoteViews views = new RemoteViews(context.getPackageName(), wide ? R.layout.widget_next_wide : R.layout.widget_next_small);

        JSONObject payload = WidgetData.payload(context);
        JSONObject labels = payload == null ? null : payload.optJSONObject("labels");
        JSONObject next = payload == null ? null : payload.optJSONObject("next");
        JSONObject progress = payload == null ? null : payload.optJSONObject("progress");

        String label = labels == null ? "" : labels.optString("next", "");
        views.setTextViewText(R.id.widget_label, label);

        String route = "/";
        if (next != null) {
            views.setTextViewText(R.id.widget_title, next.optString("title", ""));
            route = next.optString("route", "/");
            Bitmap poster = WidgetData.poster(context);
            if (poster != null) {
                // 8 dp corners on a 96 dp wide poster, in bitmap pixels.
                views.setImageViewBitmap(R.id.widget_poster, wide ? rounded(poster, poster.getWidth() * POSTER_RADIUS_RATIO) : poster);
                views.setViewVisibility(R.id.widget_poster, View.VISIBLE);
            } else {
                views.setViewVisibility(R.id.widget_poster, wide ? View.GONE : View.INVISIBLE);
            }
        } else {
            String empty = payload == null
                ? context.getString(R.string.widget_empty)
                : (labels == null ? "" : labels.optString("allDone", ""));
            views.setTextViewText(R.id.widget_title, empty);
            views.setViewVisibility(R.id.widget_poster, wide ? View.GONE : View.INVISIBLE);
        }

        if (wide) {
            String position = next == null ? "" : next.optString("position", "");
            views.setTextViewText(R.id.widget_position, position);
            views.setViewVisibility(R.id.widget_position, position.isEmpty() ? View.GONE : View.VISIBLE);
            if (progress != null) {
                views.setTextViewText(R.id.widget_progress_label, progress.optString("label", ""));
                views.setProgressBar(R.id.widget_progress, 100, progress.optInt("percent", 0), false);
                views.setViewVisibility(R.id.widget_progress, View.VISIBLE);
            } else {
                views.setTextViewText(R.id.widget_progress_label, "");
                views.setViewVisibility(R.id.widget_progress, View.GONE);
            }
        }

        String description = labels == null ? context.getString(R.string.app_name) : labels.optString("open", context.getString(R.string.app_name));
        views.setContentDescription(R.id.widget_root, description);
        views.setOnClickPendingIntent(R.id.widget_root, openRoute(context, route, 1));
        return views;
    }

    static RemoteViews countdown(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_countdown);
        JSONObject payload = WidgetData.payload(context);
        JSONObject labels = payload == null ? null : payload.optJSONObject("labels");
        JSONObject release = payload == null ? null : payload.optJSONObject("release");

        String route = "/";
        if (release != null && labels != null) {
            long days = daysUntil(release.optString("date", ""));
            route = release.optString("route", "/");
            if (days <= 0) {
                views.setTextViewText(R.id.widget_days, labels.optString("today", ""));
                views.setTextViewText(R.id.widget_days_label, "");
                views.setViewVisibility(R.id.widget_days_label, View.GONE);
            } else {
                views.setTextViewText(R.id.widget_days, String.valueOf(days));
                views.setTextViewText(R.id.widget_days_label, days == 1 ? labels.optString("daysOne", "") : labels.optString("daysOther", ""));
                views.setViewVisibility(R.id.widget_days_label, View.VISIBLE);
            }
            views.setTextViewText(R.id.widget_release_title, release.optString("title", ""));
        } else {
            views.setTextViewText(R.id.widget_days, "");
            views.setTextViewText(R.id.widget_days_label, "");
            views.setTextViewText(R.id.widget_release_title, payload == null ? context.getString(R.string.widget_empty) : "");
        }
        String description = labels == null ? context.getString(R.string.app_name) : labels.optString("open", context.getString(R.string.app_name));
        views.setContentDescription(R.id.widget_root, description);
        views.setOnClickPendingIntent(R.id.widget_root, openRoute(context, route, 2));
        return views;
    }

    /** Whole calendar days from today until {@code isoDate} (YYYY-MM-DD, local); -1 when unparsable. */
    static long daysUntil(String isoDate) {
        String[] parts = isoDate.split("-");
        if (parts.length != 3) return -1;
        try {
            Calendar target = Calendar.getInstance();
            target.clear();
            target.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]));
            Calendar today = Calendar.getInstance();
            int year = today.get(Calendar.YEAR);
            int month = today.get(Calendar.MONTH);
            int day = today.get(Calendar.DAY_OF_MONTH);
            today.clear();
            today.set(year, month, day);
            return Math.round((target.getTimeInMillis() - today.getTimeInMillis()) / (double) DAY_MS);
        } catch (NumberFormatException error) {
            return -1;
        }
    }

    /** Opens the app on a route; MainActivity hands it to WidgetBridgePlugin. */
    private static PendingIntent openRoute(Context context, String route, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.putExtra(MainActivity.EXTRA_ROUTE, route);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static Bitmap rounded(Bitmap source, float radius) {
        Bitmap output = Bitmap.createBitmap(source.getWidth(), source.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setShader(new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        canvas.drawRoundRect(new RectF(0, 0, source.getWidth(), source.getHeight()), radius, radius, paint);
        return output;
    }
}
