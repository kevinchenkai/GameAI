package mobi.ismayday.starfighter2;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.savedstate.SavedStateRegistry;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** The only native code that knows about the game. The web side of the contract is assets/shell.js. */
@CapacitorPlugin(name = "Sf2Shell")
public class Sf2Shell extends Plugin {

    private static final String ORIGIN = "https://localhost";
    private static final int MAX_REPLAY_BYTES = 4 * 1024 * 1024;
    private static final long BACK_TIMEOUT_MS = 1000;

    private static final String EXPORT = "sf2-export";
    /** One writer for the whole process, so an Activity never races the one it replaced. */
    private static final ExecutorService FILES = Executors.newSingleThreadExecutor();

    // Everything below is only touched on the main thread.
    private final Handler main = new Handler(Looper.getMainLooper());
    private Context app;
    private OnBackPressedCallback back;
    private ActivityResultLauncher<String> picker;
    private WebViewListener pageListener;
    private AlertDialog lostDialog;
    private Toast toast;
    private boolean scripted;
    private boolean playing;
    /** Chinese until the page reports, the same default as shell.js. */
    private boolean english;
    /** When the page that last reported was opened. Reports from older pages are dropped. */
    private double page;
    /** Changes whenever a back press is settled, so a late answer finds nothing to act on. */
    private int press;
    private boolean asking;
    private final Runnable leave = () -> {
        settleBack();
        getActivity().moveTaskToBack(true);
    };
    /** Private file waiting for the save window. It is saved with the Activity that will get the answer. */
    private String export;

    @Override
    public void load() {
        app = getContext().getApplicationContext();
        WebView web = bridge.getWebView();
        web.getSettings().setTextZoom(100);
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> excludeGestures());
        web.getViewTreeObserver().addOnWindowFocusChangeListener((focused) -> {
            if (!focused) web.evaluateJavascript("window.__sf2Blur && window.__sf2Blur()", null);
        });

        // Runs on every page load, before the page and before Capacitor's own bridge script.
        scripted = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT);
        if (scripted) {
            String script = "window.__sf2Apk = " + JSONObject.quote(installedVersion()) + ";\n" + readAsset("shell.js");
            WebViewCompat.addDocumentStartJavaScript(web, script, Collections.singleton(ORIGIN));
        } else {
            Logger.error("This WebView cannot run document start scripts");
        }

        SavedStateRegistry saved = getActivity().getSavedStateRegistry();
        Bundle restored = saved.consumeRestoredStateForKey(EXPORT);
        export = restored == null ? null : restored.getString(EXPORT);
        saved.registerSavedStateProvider(EXPORT, () -> {
            Bundle state = new Bundle();
            state.putString(EXPORT, export);
            return state;
        });
        // Listed now, before the page can add one. Deleted after any write that is still running.
        File[] orphans = exports().listFiles((dir, name) -> !name.equals(export));
        if (orphans != null) for (File file : orphans) FILES.execute(file::delete);

        // Registered here, during onCreate, so a result still arrives after the process was recreated.
        picker = bridge.registerForActivityResult(
            new ActivityResultContracts.CreateDocument("application/json"),
            this::onDocumentPicked
        );
        back = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                onBack();
            }
        };
        getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), back);
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        // Capacitor replaces its listener list after load(), so this cannot be registered there.
        if (pageListener != null) return;
        pageListener = new WebViewListener() {
            @Override
            public void onPageStarted(WebView view) {
                page = 0;
                settleBack();
                applyScreen("", false, false);
            }
        };
        bridge.addWebViewListener(pageListener);
        // Without the script there is no back key and no export. Say so instead of starting half a game.
        if (!scripted) bridge.getWebView().loadUrl(bridge.getErrorUrl());
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        // The save window answers before its caller resumes. An export still open here has lost its window.
        if (export != null) FILES.execute(takeExport()::delete);
    }

    @Override
    protected void handleOnDestroy() {
        settleBack();
        if (lostDialog != null) lostDialog.dismiss();
        super.handleOnDestroy();
    }

    // Screen state

    @PluginMethod
    public void screen(PluginCall call) {
        String state = call.getString("state", "");
        boolean ready = Boolean.TRUE.equals(call.getBoolean("ready", false));
        boolean lost = Boolean.TRUE.equals(call.getBoolean("lost", false));
        boolean en = "en".equals(call.getString("lang"));
        double opened = call.getData().optDouble("page", 0);
        main.post(() -> {
            if (opened < page || gone()) return;
            page = opened;
            if (ready) english = en;
            applyScreen(state, ready, lost);
        });
        call.resolve();
    }

    private void applyScreen(String state, boolean ready, boolean lost) {
        playing = ready && "playing".equals(state);
        // Predictive back asks in advance. The hangar and any page that did not start belong to the system,
        // unless the graphics are lost: then back is the only way to reload.
        back.setEnabled(ready && (lost || (!state.isEmpty() && !"title".equals(state))));
        if (!lost && lostDialog != null) {
            lostDialog.dismiss();
            lostDialog = null;
        }
        if (playing) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        excludeGestures();
    }

    private void excludeGestures() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
        WebView web = bridge.getWebView();
        web.setSystemGestureExclusionRects(
            playing ? Collections.singletonList(new Rect(0, 0, web.getWidth(), web.getHeight())) : Collections.emptyList()
        );
    }

    // Back

    private void onBack() {
        if (asking) return;
        asking = true;
        int id = press;
        main.postDelayed(leave, BACK_TIMEOUT_MS);
        // Past the deadline the shell has already left the app, so the page must not click anything either.
        long deadline = System.currentTimeMillis() + BACK_TIMEOUT_MS;
        bridge
            .getWebView()
            .evaluateJavascript("window.__sf2Back ? window.__sf2Back(" + deadline + ") : 'none'", (result) -> {
                if (id != press) return;
                if ("\"done\"".equals(result)) {
                    settleBack();
                } else if ("\"again\"".equals(result)) {
                    settleBack();
                    say("再按一次返回主界面", "Press back again to return to the hangar");
                } else if ("\"lost\"".equals(result) || "\"lost-run\"".equals(result)) {
                    settleBack();
                    askReload("\"lost-run\"".equals(result));
                } else {
                    leave.run();
                }
            });
    }

    private void settleBack() {
        press++;
        asking = false;
        main.removeCallbacks(leave);
    }

    private void askReload(boolean run) {
        if (gone() || (lostDialog != null && lostDialog.isShowing())) return;
        lostDialog = new AlertDialog.Builder(getActivity(), android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setMessage(
                run
                    ? text(
                          "画面正在恢复。可以继续等待，或重新加载游戏（本局作废）。",
                          "Restoring graphics. Keep waiting, or reload the game and lose this run."
                      )
                    : text("画面正在恢复。可以继续等待，或重新加载游戏。", "Restoring graphics. Keep waiting, or reload the game.")
            )
            .setPositiveButton(text("继续等待", "Keep waiting"), null)
            .setNegativeButton(text("重新加载", "Reload"), (d, w) -> bridge.getWebView().reload())
            .show();
    }

    // Replay export. Each one has its own private file, and only the file name goes into saved state.

    @PluginMethod
    public void saveReplay(PluginCall call) {
        String json = call.getString("json", "");
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        if (!json.startsWith("{") || bytes.length > MAX_REPLAY_BYTES) {
            say("回放内容无效", "This replay cannot be saved");
            call.reject("invalid");
            return;
        }
        String name = call.getString("name", "").replaceAll("[^A-Za-z0-9._-]", "_");
        String suggested = name.matches("[A-Za-z0-9_-][A-Za-z0-9._-]{0,95}\\.json") ? name : "sf2-replay.json";
        File file = new File(exports(), UUID.randomUUID() + ".json");
        try (OutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        } catch (IOException e) {
            file.delete();
            sayNotSaved();
            call.reject("cache");
            return;
        }
        main.post(() -> {
            if (export != null || gone()) {
                file.delete();
                call.reject("busy");
                return;
            }
            export = file.getName();
            try {
                picker.launch(suggested);
                call.resolve();
            } catch (ActivityNotFoundException | IllegalStateException e) {
                takeExport().delete();
                sayNotSaved();
                call.reject("picker");
            }
        });
    }

    private void onDocumentPicked(Uri uri) {
        File file = export == null ? null : takeExport();
        FILES.execute(() -> {
            if (uri != null) {
                if (file != null && write(file, uri)) say("回放已保存", "Replay saved");
                else sayNotSaved();
            }
            if (file != null) file.delete();
        });
    }

    /** Never deletes the target: the player may have picked a file that was already there. */
    private boolean write(File file, Uri uri) {
        ByteArrayOutputStream json = new ByteArrayOutputStream();
        // Read all of it first. The system may have cleared the cache, and opening the target empties it.
        try (InputStream in = new FileInputStream(file)) {
            copy(in, json);
        } catch (IOException e) {
            return false;
        }
        if (json.size() == 0) return false;
        try (OutputStream out = app.getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) return false;
            json.writeTo(out);
        } catch (IOException | RuntimeException e) {
            return false;
        }
        return true;
    }

    private File takeExport() {
        File file = new File(exports(), export);
        export = null;
        return file;
    }

    private File exports() {
        File dir = new File(app.getCacheDir(), "replay-exports");
        dir.mkdirs();
        return dir;
    }

    private void sayNotSaved() {
        say("保存失败，所选文件可能不完整，请重新导出", "Could not save. The chosen file may be incomplete, please export again");
    }

    // Helpers

    private boolean gone() {
        Activity activity = getActivity();
        return activity == null || activity.isFinishing() || activity.isDestroyed();
    }

    private String text(String zh, String en) {
        return english ? en : zh;
    }

    private void say(String zh, String en) {
        main.post(() -> {
            if (toast != null) toast.cancel();
            toast = Toast.makeText(app, text(zh, en), Toast.LENGTH_SHORT);
            toast.show();
        });
    }

    /** Asked from Android rather than built in, so the hangar always shows the package that is really installed. */
    private String installedVersion() {
        try {
            PackageInfo info = app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
            return "v" + info.versionName + " (" + PackageInfoCompat.getLongVersionCode(info) + ")";
        } catch (PackageManager.NameNotFoundException e) {
            throw new IllegalStateException(e);
        }
    }

    private String readAsset(String name) {
        try (InputStream in = app.getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            copy(in, out);
            return out.toString("UTF-8");
        } catch (IOException e) {
            throw new IllegalStateException("Missing asset " + name, e);
        }
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[16384];
        for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
    }
}
