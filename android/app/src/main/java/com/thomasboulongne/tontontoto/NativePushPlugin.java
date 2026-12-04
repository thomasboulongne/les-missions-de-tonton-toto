package com.thomasboulongne.tontontoto;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tells the website whether this build can receive notifications.
 *
 * Android notifications go through Firebase Cloud Messaging, which needs the
 * app to be built with a google-services.json file. Without it,
 * PushNotifications.register() crashes the app, so the website asks here
 * first and hides the bell button instead.
 */
@CapacitorPlugin(name = "NativePush")
public class NativePushPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        // The google-services Gradle plugin turns google-services.json into
        // string resources; google_app_id is the one Firebase starts from.
        int appId = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        JSObject result = new JSObject();
        result.put("available", appId != 0);
        call.resolve(result);
    }
}
