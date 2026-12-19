package ca.nasirk.tarkeeb;

import static java.nio.charset.StandardCharsets.UTF_8;
import static java.util.concurrent.TimeUnit.SECONDS;
import static org.junit.Assert.*;

import android.content.Context;
import android.net.Uri;
import androidx.core.content.FileProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.CountDownLatch;
import okhttp3.Interceptor;
import okhttp3.OkHttpClient;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;
import okio.Buffer;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class TarkeebPluginTest {
    private static final OkHttpClient CLIENT = TarkeebPlugin.client;
    private static final String LOGIN = "/api/auth/login";
    private static final String LOGOUT = "/api/auth/logout";
    private static final String SESSION = "tarkeeb_session=abc-123_";
    private static final String ATTRIBUTES = "; HttpOnly; Secure; SameSite=Lax; Path=/";
    private static final String COOKIE = SESSION + ATTRIBUTES + "; Expires="
        + DateTimeFormatter.RFC_1123_DATE_TIME.format(ZonedDateTime.now(ZoneOffset.UTC).plusDays(30));
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private Request sent;
    private Interceptor server = chain -> reply(chain.request(), 204, "");

    // Never restore a live transport in this process: the WebView can queue calls during teardown.
    static void offline(Interceptor responder) {
        Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertTrue("Run bash verify.sh for an isolated install", target.getPackageName().endsWith(".coverage"));
        TarkeebPlugin.client = CLIENT.newBuilder().addInterceptor(responder).build();
    }

    @Before public void setUp() {
        offline(chain -> {
            sent = chain.request();
            return server.intercept(chain);
        });
        context.getSharedPreferences("session", Context.MODE_PRIVATE).edit().clear().commit();
    }

    static Response reply(Request request, int status, String body, String... cookies) {
        Response.Builder builder = new Response.Builder().request(request).protocol(Protocol.HTTP_1_1)
            .code(status).message("test").body(ResponseBody.create(body, null));
        for (String cookie : cookies) builder.addHeader("Set-Cookie", cookie);
        return builder.build();
    }

    private TarkeebPlugin plugin() {
        return new TarkeebPlugin() {
            @Override public Context getContext() { return context; }
        };
    }

    private static class Call extends PluginCall {
        private final CountDownLatch done = new CountDownLatch(1);
        private JSObject result;
        private String error;

        Call(String method, JSObject data) { super(null, "Tarkeeb", "1", method, data); }
        @Override public void resolve(JSObject data) { result = data; done.countDown(); }
        @Override public void reject(String message) { error = message; done.countDown(); }

        JSObject success() throws Exception {
            assertTrue(done.await(10, SECONDS));
            assertNull(error);
            assertNotNull(result);
            return result;
        }

        void rejected(String reason) throws Exception {
            assertTrue(done.await(10, SECONDS));
            assertEquals(reason, error);
            assertNull(result);
        }
    }

    private Call request(String method, String path, Object body) {
        JSObject data = new JSObject().put("path", path).put("method", method).put("body", body);
        Call call = new Call("request", data);
        plugin().request(call);
        return call;
    }

    @Test public void rejectsUnsafePathsMethodsAndPayloadsBeforeDispatch() throws Exception {
        for (String path : new String[] {null, "/api", "https://example.com/api/", "//host/api/", "/api/./x",
                "/api/../x", "/api/a/..", "/api/%2e%2E/", "/api/x%2ey", "/api/..%2fx", "/api/%5C",
                "/api/%252e", "/api/\\x", "/api/x?y", "/api/x#z", "/api/a b", "/api/%", "/api/\n"}) {
            request("GET", path, null).rejected("Invalid request");
        }
        for (String method : new String[] {null, "get", "PATCH", "HEAD", "TRACE"}) {
            request(method, "/api/books", null).rejected("Invalid request");
        }
        request("GET", "/api/books", "{}").rejected("Invalid request");
        request("POST", LOGIN, 1).rejected("Invalid request");
        assertNull(sent);
    }

    @Test public void fixedOriginUtf8AndOnlyStatusAndTextEvenOnErrors() throws Exception {
        assertFalse(CLIENT.followRedirects());
        assertTrue(CLIENT.callTimeoutMillis() > 0 && CLIENT.callTimeoutMillis() <= 30000);
        server = chain -> reply(chain.request(), 422, "خطأ\n", COOKIE);
        String json = "{\"text\":\"نَصّ\"}";
        JSObject result = request("PUT", "/api/notes/a%3Ab", json).success();
        assertEquals("https://tarkeeb.nasirk.ca/api/notes/a%3Ab", sent.url().toString());
        assertEquals("PUT", sent.method());
        assertEquals("application/json; charset=utf-8", sent.body().contentType().toString());
        Buffer bytes = new Buffer();
        sent.body().writeTo(bytes);
        assertArrayEquals(json.getBytes(UTF_8), bytes.readByteArray());
        assertEquals(2, result.length());
        assertEquals(422, result.getInt("status"));
        assertEquals("خطأ\n", result.getString("body"));
        server = chain -> reply(chain.request(), 302, "");
        result = request("DELETE", "/api/terms/1", null).success();
        assertEquals(302, result.getInt("status"));
        assertEquals("", result.getString("body"));
        assertNull(sent.header("Cookie")); // Non-auth endpoints can only renew the current token.
    }

    @Test public void persistsAndRenewsOnlyTheSecureExpiringSession() throws Exception {
        server = chain -> reply(chain.request(), 200, "{}", "other=not-for-js", COOKIE);
        request("POST", "/api/auth/signup", "{}").success();
        assertNull(sent.header("Cookie"));
        server = chain -> reply(chain.request(), 200, "{}", SESSION + ATTRIBUTES + "; Max-Age=3600");
        request("GET", "/api/books", null).success();
        assertEquals(SESSION, sent.header("Cookie"));
        long expires = context.getSharedPreferences("session", Context.MODE_PRIVATE).getLong("expires", 0);
        assertTrue(Math.abs(expires - System.currentTimeMillis() - 3600000) < 10000);
        server = chain -> reply(chain.request(), 401, "", "tarkeeb_session=; Max-Age=0; Path=/");
        request("GET", "/api/auth/me", null).success();
        assertEquals(SESSION, sent.header("Cookie"));
        request("GET", "/api/books", null).success();
        assertNull(sent.header("Cookie"));
    }

    @Test public void renewalCannotSwitchAccounts() throws Exception {
        server = chain -> reply(chain.request(), 200, "{}", COOKIE);
        request("POST", LOGIN, "{}").success();
        server = chain -> reply(chain.request(), 200, "{}", COOKIE.replace("abc-123_", "other"));
        request("GET", "/api/books", null).success();
        request("GET", "/api/auth/me", null).success();
        assertEquals(SESSION, sent.header("Cookie"));
    }

    @Test public void ignoresWrongScopeInsecureAndExpiredCookies() throws Exception {
        server = chain -> reply(chain.request(), 200, "{}", SESSION + ATTRIBUTES,
            COOKIE.replace("Secure;", ""), COOKIE.replace("HttpOnly;", ""),
            COOKIE.replace("Path=/", "Path=/api"), COOKIE.replace("Lax", "None"));
        request("POST", LOGIN, "{}").success();
        request("GET", "/api/books", null).success();
        assertNull(sent.header("Cookie"));
        context.getSharedPreferences("session", Context.MODE_PRIVATE).edit()
            .putString("token", "old").putLong("expires", 1).commit();
        request("GET", "/api/books", null).success();
        assertNull(sent.header("Cookie"));
    }

    @Test public void offlineLogoutDiscardsPendingSignInAndRenewal() throws Exception {
        CountDownLatch started = new CountDownLatch(2);
        CountDownLatch release = new CountDownLatch(1);
        server = chain -> {
            String path = chain.request().url().encodedPath();
            if (path.equals(LOGOUT)) throw new IOException("private details");
            if (path.equals("/api/books") || path.equals("/api/auth/signup")) {
                started.countDown();
                try { assertTrue(release.await(10, SECONDS)); }
                catch (InterruptedException e) { throw new IOException(e); }
            }
            return reply(chain.request(), 200, "{}", COOKIE);
        };
        request("POST", LOGIN, "{}").success();
        Call signUp = request("POST", "/api/auth/signup", "{}");
        Call renewal = request("GET", "/api/books", null);
        assertTrue(started.await(10, SECONDS));
        request("POST", LOGOUT, null).rejected("Network request failed");
        assertEquals(SESSION, sent.header("Cookie"));
        release.countDown();
        signUp.success();
        renewal.success();
        request("GET", "/api/auth/me", null).success();
        assertNull(sent.header("Cookie"));
    }

    @Test public void logoutCannotSetANewSession() throws Exception {
        server = chain -> reply(chain.request(), 200, "{}", COOKIE);
        request("POST", LOGIN, "{}").success();
        request("POST", LOGOUT, null).success();
        assertEquals(SESSION, sent.header("Cookie"));
        request("GET", "/api/auth/me", null).success();
        assertNull(sent.header("Cookie"));
    }

    private Call export(String name, String text) {
        Call call = new Call("prepareExport", new JSObject().put("name", name).put("text", text));
        plugin().prepareExport(call);
        return call;
    }

    @Test public void onlyExportFilesAreShareable() throws Exception {
        File cache = context.getCacheDir();
        String authority = context.getPackageName() + ".fileprovider";
        for (String name : new String[] {"a-b_1.svg", "note.1.txt", "data.json"}) {
            JSObject result = export(name, "حَرْف\n").success();
            assertEquals(1, result.length());
            File file = new File(cache, "exports/" + name);
            assertEquals(Uri.fromFile(file).toString(), result.getString("uri"));
            assertArrayEquals("حَرْف\n".getBytes(UTF_8), Files.readAllBytes(file.toPath()));
            assertEquals("content", FileProvider.getUriForFile(context, authority, file).getScheme());
        }
        assertThrows(IllegalArgumentException.class,
            () -> FileProvider.getUriForFile(context, authority, new File(cache, "other.txt")));
    }

    @Test public void rejectsUnsafeExportsAndHandlesWriteFailure() throws Exception {
        for (String name : new String[] {null, "../a.txt", "/a.json", "a\\b.txt", "a%2Fb.svg", "a b.txt", "a.html"}) {
            export(name, "x").rejected("Invalid export");
        }
        export("a.txt", null).rejected("Invalid export");
        File directory = new File(context.getCacheDir(), "exports/directory.txt");
        directory.mkdirs();
        export("directory.txt", "x").rejected("Export failed");
    }
}
