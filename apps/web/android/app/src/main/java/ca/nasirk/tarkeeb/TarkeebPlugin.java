package ca.nasirk.tarkeeb;

import static java.nio.charset.StandardCharsets.UTF_8;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import okhttp3.Cookie;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

@CapacitorPlugin(name = "Tarkeeb")
public class TarkeebPlugin extends Plugin {
    private static final String ORIGIN = "https://tarkeeb.nasirk.ca";
    private static final String COOKIE = "tarkeeb_session";
    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");
    private static final String SIGN_IN = "/api/auth/(login|signup)";
    // Reject encoded dots, path separators, double encoding and control characters.
    private static final Pattern UNSAFE_ESCAPE = Pattern.compile("%(?:2e|2f|5c|25|[01][0-9a-f]|7f)", Pattern.CASE_INSENSITIVE);
    private static final ExecutorService REQUESTS = Executors.newFixedThreadPool(4);
    static OkHttpClient client = new OkHttpClient.Builder()
        .followRedirects(false).callTimeout(30, TimeUnit.SECONDS).build();

    @PluginMethod
    public void request(PluginCall call) {
        try {
            String path = call.getString("path", "");
            String method = call.getString("method", "");
            if (!method.matches("GET|POST|PUT|DELETE") || !path.startsWith("/api/")
                || !path.equals(URI.create(path).normalize().getRawPath()) || UNSAFE_ESCAPE.matcher(path).find()) {
                call.reject("Invalid request");
                return;
            }
            String body = (String) call.getData().opt("body");
            if (body == null && method.matches("POST|PUT")) body = "";
            Request.Builder builder = new Request.Builder().url(ORIGIN + path)
                .method(method, body == null ? null : RequestBody.create(body, JSON));
            SharedPreferences session = getContext().getSharedPreferences("session", Context.MODE_PRIVATE);
            long started = attachSession(session, builder, path);
            var request = client.newCall(builder.build());
            REQUESTS.execute(() -> {
                try (Response response = request.execute()) {
                    String text = new String(response.body().bytes(), UTF_8);
                    updateSession(session, started, response);
                    call.resolve(new JSObject().put("status", response.code()).put("body", text));
                } catch (IOException | RuntimeException ignored) {
                    call.reject("Network request failed");
                }
            });
        } catch (RuntimeException ignored) {
            call.reject("Invalid request");
        }
    }

    // Shared across activity recreation. An auth boundary invalidates responses still in flight.
    private static long generation;

    private static synchronized long attachSession(SharedPreferences session, Request.Builder builder, String path) {
        if (session.getLong("expires", 0) > System.currentTimeMillis()) {
            builder.header("Cookie", COOKIE + "=" + session.getString("token", ""));
        }
        if (path.equals("/api/auth/logout")) {
            // Send the old token to revoke it, but forget it locally even if the request fails.
            session.edit().clear().commit();
            return generation++;
        }
        if (path.matches(SIGN_IN)) generation++;
        return generation;
    }

    private static synchronized void updateSession(SharedPreferences session, long started, Response response) {
        if (generation != started) return;
        var url = response.request().url();
        for (Cookie cookie : Cookie.parseAll(url, response.headers())) {
            if (!cookie.name().equals(COOKIE)) continue;
            if (cookie.expiresAt() <= System.currentTimeMillis()) {
                session.edit().clear().apply();
            } else if (cookie.secure() && cookie.httpOnly() && cookie.persistent()
                && cookie.path().equals("/") && "Lax".equalsIgnoreCase(cookie.sameSite())) {
                // Only sign-in can switch accounts. Renewals must match the current session.
                if (url.encodedPath().matches(SIGN_IN)) generation++;
                else if (!cookie.value().equals(session.getString("token", null))) continue;
                session.edit().putString("token", cookie.value()).putLong("expires", cookie.expiresAt()).apply();
            }
        }
    }

    @PluginMethod
    public void prepareExport(PluginCall call) {
        String name = call.getString("name", "");
        String text = call.getString("text");
        if (!name.matches("[A-Za-z0-9_-][A-Za-z0-9_.-]*\\.(json|svg|txt)") || text == null) {
            call.reject("Invalid export");
            return;
        }
        try {
            Path directory = Files.createDirectories(getContext().getCacheDir().toPath().resolve("exports"));
            Path file = Files.write(directory.resolve(name), text.getBytes(UTF_8));
            call.resolve(new JSObject().put("uri", Uri.fromFile(file.toFile()).toString()));
        } catch (IOException | RuntimeException ignored) {
            call.reject("Export failed");
        }
    }
}
