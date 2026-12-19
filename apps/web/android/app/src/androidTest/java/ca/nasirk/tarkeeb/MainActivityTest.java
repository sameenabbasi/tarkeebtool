package ca.nasirk.tarkeeb;

import static java.util.concurrent.TimeUnit.SECONDS;
import static org.junit.Assert.*;

import android.os.SystemClock;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import com.getcapacitor.Bridge;
import java.util.concurrent.ArrayBlockingQueue;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class MainActivityTest {
    @Test public void launchesBundledWebViewAndCallsRegisteredPlugin() throws Exception {
        TarkeebPluginTest.offline(chain -> TarkeebPluginTest.reply(chain.request(), 200, "{\"user\":null}"));
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            scenario.onActivity(activity -> {
                Bridge bridge = activity.getBridge();
                assertTrue(bridge.getPlugin("Tarkeeb").getInstance() instanceof TarkeebPlugin);
                assertNotNull(bridge.getPlugin("Share"));
                assertNull(bridge.getPlugin("CapacitorHttp"));
                assertNull(bridge.getPlugin("CapacitorCookies"));
            });
            // Wait for the local document, then send a real promise through Capacitor in both directions.
            String probe = """
                (() => {
                    if (!document.querySelector('#root form[aria-label="Sign in"]')) return false;
                    if (!window.probing) {
                        window.probing = true;
                        Capacitor.Plugins.Tarkeeb.request({path:'/api/auth/me',method:'GET'})
                            .then(r => window.probed = r.status === 200 && JSON.parse(r.body).user === null);
                    }
                    return !!window.probed;
                })()
                """;
            long deadline = SystemClock.elapsedRealtime() + 30000;
            while (SystemClock.elapsedRealtime() < deadline) {
                ArrayBlockingQueue<String> result = new ArrayBlockingQueue<>(1);
                scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(probe, result::offer));
                if ("true".equals(result.poll(2, SECONDS))) return;
                SystemClock.sleep(100);
            }
            fail("Bundled app did not render sign-in and complete the Tarkeeb bridge request");
        }
    }
}
