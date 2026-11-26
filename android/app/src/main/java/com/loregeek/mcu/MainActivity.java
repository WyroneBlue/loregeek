package com.loregeek.mcu;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.loregeek.mcu.plugins.SpoilerGuardPlugin;
import com.loregeek.mcu.plugins.WidgetBridgePlugin;

public class MainActivity extends BridgeActivity {

    /** Route a widget tap opens (read by WidgetBridgePlugin). */
    public static final String EXTRA_ROUTE = "loregeek_route";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugins (app/plugins/native/*.ts) must be registered before the bridge starts.
        registerPlugin(SpoilerGuardPlugin.class);
        registerPlugin(WidgetBridgePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
