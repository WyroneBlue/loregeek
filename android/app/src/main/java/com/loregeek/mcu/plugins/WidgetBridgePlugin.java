package com.loregeek.mcu.plugins;

import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.loregeek.mcu.MainActivity;
import com.loregeek.mcu.widget.WidgetData;
import com.loregeek.mcu.widget.WidgetRenderer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Widget bridge: stores the payload, keeps the poster in sync and refreshes the widgets.
 * Also hands widget-tap routes to the web app (cold start: consumeLaunchRoute; running: the
 * routeOpen event).
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private String launchRoute;

    @Override
    public void load() {
        if (getActivity() != null) launchRoute = takeRoute(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String route = takeRoute(intent);
        if (route == null) return;
        JSObject event = new JSObject();
        event.put("route", route);
        notifyListeners("routeOpen", event, true);
    }

    @PluginMethod
    public void update(PluginCall call) {
        JSObject payload = call.getData();
        Context context = getContext().getApplicationContext();
        WidgetData.savePayload(context, payload);
        WidgetRenderer.updateAll(context);
        JSONObject next = payload.optJSONObject("next");
        String posterUrl = next == null || next.isNull("posterUrl") ? null : next.optString("posterUrl", null);
        executor.execute(() -> {
            WidgetData.syncPoster(context, posterUrl);
            WidgetRenderer.updateAll(context);
        });
        call.resolve();
    }

    @PluginMethod
    public void consumeLaunchRoute(PluginCall call) {
        JSObject result = new JSObject();
        result.put("route", launchRoute == null ? JSObject.NULL : launchRoute);
        launchRoute = null;
        call.resolve(result);
    }

    /** Reads and clears the route extra, so a recreated activity does not navigate twice. */
    private static String takeRoute(Intent intent) {
        if (intent == null) return null;
        String route = intent.getStringExtra(MainActivity.EXTRA_ROUTE);
        if (route == null || !route.startsWith("/")) return null;
        intent.removeExtra(MainActivity.EXTRA_ROUTE);
        return route;
    }
}
