package com.loregeek.mcu.plugins;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.loregeek.mcu.BuildConfig;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Bridge to the SpoilerGuard app (docs/spoilerguard-contract.md).
 *
 * Transport: ContentResolver.call() on SpoilerGuard's integration provider. Every
 * method resolves: a missing or too old SpoilerGuard gives "not installed" /
 * "unsupported", never a rejection or a crash.
 *
 * Pin: the provider is only called when the installed com.spoilerguard is signed
 * with a certificate whose SHA-256 digest is in BuildConfig.SPOILERGUARD_CERT_SHA256
 * (app/build.gradle, -PspoilerGuardCertSha256). A look-alike app that reuses the
 * package name with another key never receives titles; it shows as "unsupported".
 */
@CapacitorPlugin(name = "SpoilerGuard")
public class SpoilerGuardPlugin extends Plugin {

    static final String PACKAGE = "com.spoilerguard";
    static final String AUTHORITY = "com.spoilerguard.integration";
    static final String VERSION_META = "com.spoilerguard.integration.PROTOCOL_VERSION";
    static final int PROTOCOL_VERSION = 1;
    static final int MAX_BATCH = 100;

    static final String METHOD_QUERY_STATUS = "com.spoilerguard.integration.QUERY_STATUS";
    static final String METHOD_UPSERT_TITLE = "com.spoilerguard.integration.UPSERT_TITLE";
    static final String METHOD_SET_WATCHED = "com.spoilerguard.integration.SET_WATCHED";
    static final String METHOD_REMOVE_TITLE = "com.spoilerguard.integration.REMOVE_TITLE";

    private static final Uri PROVIDER_URI = Uri.parse("content://" + AUTHORITY);

    // ---- Status --------------------------------------------------------------------------

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(readStatus());
    }

    private JSObject readStatus() {
        Context context = getContext();
        JSObject status = new JSObject();
        status.put("installed", false);
        status.put("supported", false);
        status.put("serviceEnabled", false);
        status.put("authorized", false);
        status.put("version", JSObject.NULL);
        status.put("protocolVersion", JSObject.NULL);

        PackageInfo info = packageInfo(context);
        if (info == null) return status;
        status.put("installed", true);
        status.put("version", info.versionName == null ? JSObject.NULL : info.versionName);
        status.put("serviceEnabled", accessibilityServiceEnabled(context));

        // Unknown signer: never talk to it, report it like a SpoilerGuard without support.
        if (!isTrustedSigner(context)) return status;
        int version = providerVersion(context);
        if (version < PROTOCOL_VERSION) return status;
        try {
            Bundle result = callProvider(METHOD_QUERY_STATUS, new Bundle());
            if (result == null) return status;
            int reported = result.getInt("protocol_version", 0);
            // Any answer except "unsupported_version" means SpoilerGuard speaks our protocol.
            boolean unsupported = "unsupported_version".equals(result.getString("error"));
            status.put("protocolVersion", reported > 0 ? reported : version);
            status.put("supported", !unsupported);
            if (result.containsKey("service_enabled")) {
                status.put("serviceEnabled", result.getBoolean("service_enabled", false));
            }
            status.put("authorized", result.getBoolean("authorized", false) && !result.getBoolean("access_revoked", false));
        } catch (Exception error) {
            // SpoilerGuard crashed, was killed or answered nonsense: treat as unsupported.
            status.put("supported", false);
        }
        return status;
    }

    private static PackageInfo packageInfo(Context context) {
        try {
            return context.getPackageManager().getPackageInfo(PACKAGE, 0);
        } catch (PackageManager.NameNotFoundException error) {
            return null;
        }
    }

    /** Pinned SHA-256 digests (lower-case hex, no separators) from the build config. */
    static List<String> pinnedDigests() {
        List<String> digests = new ArrayList<>();
        for (String digest : BuildConfig.SPOILERGUARD_CERT_SHA256.split(",")) {
            String clean = digest.replace(":", "").trim().toLowerCase(Locale.ROOT);
            if (clean.matches("[0-9a-f]{64}")) digests.add(clean);
        }
        return digests;
    }

    /**
     * True when the installed SpoilerGuard is signed with a pinned certificate. API 28+
     * asks the package manager (also covers key rotation); API 23-27 hashes every
     * signer and requires all of them to be pinned. Any error counts as untrusted.
     */
    static boolean isTrustedSigner(Context context) {
        List<String> pinned = pinnedDigests();
        if (pinned.isEmpty()) return false;
        try {
            PackageManager manager = context.getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                for (String digest : pinned) {
                    if (manager.hasSigningCertificate(PACKAGE, hexToBytes(digest), PackageManager.CERT_INPUT_SHA256)) return true;
                }
                return false;
            }
            @SuppressWarnings("deprecation")
            PackageInfo info = manager.getPackageInfo(PACKAGE, PackageManager.GET_SIGNATURES);
            @SuppressWarnings("deprecation")
            Signature[] signatures = info.signatures;
            if (signatures == null || signatures.length == 0) return false;
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            for (Signature signature : signatures) {
                if (!pinned.contains(toHex(sha256.digest(signature.toByteArray())))) return false;
            }
            return true;
        } catch (Exception error) {
            return false;
        }
    }

    private static byte[] hexToBytes(String hex) {
        byte[] bytes = new byte[hex.length() / 2];
        for (int i = 0; i < bytes.length; i++) {
            bytes[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
        }
        return bytes;
    }

    private static String toHex(byte[] bytes) {
        StringBuilder builder = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) builder.append(String.format(Locale.ROOT, "%02x", value));
        return builder.toString();
    }

    /** Protocol version from the provider's meta-data; 0 when there is no provider (older SpoilerGuard). */
    private static int providerVersion(Context context) {
        try {
            ProviderInfo provider = context.getPackageManager().resolveContentProvider(AUTHORITY, PackageManager.GET_META_DATA);
            if (provider == null || !PACKAGE.equals(provider.packageName)) return 0;
            if (provider.metaData == null) return 0;
            return provider.metaData.getInt(VERSION_META, 0);
        } catch (Exception error) {
            return 0;
        }
    }

    /** Any app may read this setting; used before SpoilerGuard supports QUERY_STATUS. */
    static boolean accessibilityServiceEnabled(Context context) {
        try {
            String enabled = Settings.Secure.getString(context.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (enabled == null) return false;
            for (String service : enabled.split(":")) {
                if (service.startsWith(PACKAGE + "/")) return true;
            }
            return false;
        } catch (Exception error) {
            return false;
        }
    }

    private Bundle callProvider(String method, Bundle extras) {
        extras.putInt("protocol_version", PROTOCOL_VERSION);
        ContentResolver resolver = getContext().getContentResolver();
        return resolver.call(PROVIDER_URI, method, null, extras);
    }

    // ---- Writes ---------------------------------------------------------------------------

    @PluginMethod
    public void upsertTitle(PluginCall call) {
        JSONArray titles = arrayOrEmpty(call.getArray("titles"));
        ArrayList<Bundle> bundles = new ArrayList<>();
        try {
            for (int i = 0; i < titles.length() && i < MAX_BATCH; i++) {
                bundles.add(titleBundle(titles.getJSONObject(i)));
            }
        } catch (JSONException error) {
            call.resolve(failure("invalid_argument"));
            return;
        }
        Bundle extras = new Bundle();
        extras.putParcelableArrayList("titles", bundles);
        call.resolve(write(METHOD_UPSERT_TITLE, extras));
    }

    @PluginMethod
    public void setWatched(PluginCall call) {
        JSONArray items = arrayOrEmpty(call.getArray("items"));
        ArrayList<Bundle> bundles = new ArrayList<>();
        try {
            for (int i = 0; i < items.length() && i < MAX_BATCH; i++) {
                JSONObject item = items.getJSONObject(i);
                Bundle bundle = new Bundle();
                bundle.putString("id", item.getString("id"));
                bundle.putBoolean("watched", item.optBoolean("watched", false));
                if (!item.isNull("watchedAt") && item.has("watchedAt")) bundle.putLong("watched_at", item.getLong("watchedAt"));
                bundles.add(bundle);
            }
        } catch (JSONException error) {
            call.resolve(failure("invalid_argument"));
            return;
        }
        Bundle extras = new Bundle();
        extras.putParcelableArrayList("items", bundles);
        call.resolve(write(METHOD_SET_WATCHED, extras));
    }

    @PluginMethod
    public void removeTitle(PluginCall call) {
        JSONArray ids = arrayOrEmpty(call.getArray("ids"));
        List<String> list = new ArrayList<>();
        for (int i = 0; i < ids.length() && i < MAX_BATCH; i++) {
            String id = ids.optString(i, null);
            if (id != null) list.add(id);
        }
        Bundle extras = new Bundle();
        extras.putStringArray("ids", list.toArray(new String[0]));
        call.resolve(write(METHOD_REMOVE_TITLE, extras));
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        JSObject result = new JSObject();
        try {
            Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(PACKAGE);
            if (launch == null) {
                result.put("opened", false);
            } else {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(launch);
                result.put("opened", true);
            }
        } catch (Exception error) {
            result.put("opened", false);
        }
        call.resolve(result);
    }

    private JSObject write(String method, Bundle extras) {
        Context context = getContext();
        if (packageInfo(context) == null || !isTrustedSigner(context) || providerVersion(context) < PROTOCOL_VERSION) {
            return failure("unsupported");
        }
        try {
            Bundle response = callProvider(method, extras);
            if (response == null) return failure("unsupported");
            JSObject result = new JSObject();
            boolean ok = response.getBoolean("ok", false);
            result.put("ok", ok);
            String error = response.getString("error");
            if (error != null) result.put("error", error);
            ArrayList<Bundle> items = response.getParcelableArrayList("results");
            if (items != null) {
                JSArray results = new JSArray();
                for (Bundle item : items) {
                    JSObject entry = new JSObject();
                    entry.put("id", item.getString("id"));
                    entry.put("ok", item.getBoolean("ok", false));
                    String itemError = item.getString("error");
                    if (itemError != null) entry.put("error", itemError);
                    results.put(entry);
                }
                result.put("results", results);
            }
            return result;
        } catch (Exception error) {
            return failure("unsupported");
        }
    }

    private static Bundle titleBundle(JSONObject title) throws JSONException {
        Bundle bundle = new Bundle();
        bundle.putString("id", title.getString("id"));
        bundle.putString("name", title.getString("name"));
        bundle.putString("type", title.optString("type", "other"));
        bundle.putStringArray("keywords", strings(title.optJSONArray("keywords")));
        bundle.putStringArray("disabled_keywords", strings(title.optJSONArray("disabledKeywords")));
        if (title.has("releaseAt") && !title.isNull("releaseAt")) bundle.putLong("release_at", title.getLong("releaseAt"));
        if (title.has("expiresAt") && !title.isNull("expiresAt")) bundle.putLong("expires_at", title.getLong("expiresAt"));
        bundle.putBoolean("watched", title.optBoolean("watched", false));
        if (title.has("watchedAt") && !title.isNull("watchedAt")) bundle.putLong("watched_at", title.getLong("watchedAt"));
        String deepLink = title.optString("deepLink", "");
        if (!deepLink.isEmpty()) bundle.putString("deep_link", deepLink);
        return bundle;
    }

    private static String[] strings(JSONArray array) {
        if (array == null) return new String[0];
        List<String> list = new ArrayList<>();
        for (int i = 0; i < array.length(); i++) {
            String value = array.optString(i, null);
            if (value != null) list.add(value);
        }
        return list.toArray(new String[0]);
    }

    private static JSONArray arrayOrEmpty(JSArray array) {
        return array == null ? new JSONArray() : array;
    }

    private static JSObject failure(String error) {
        JSObject result = new JSObject();
        result.put("ok", false);
        result.put("error", error);
        return result;
    }
}
