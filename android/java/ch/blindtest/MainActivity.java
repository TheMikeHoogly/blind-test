package ch.blindtest.app;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.net.*;

/**
   Deux onglets : l'écran commun du jeu (musique, QR code, arbitre) et la console du joueur qui héberge la partie.
    Les deux pages restent affichées l'une sur l'autre : une page cachée serait ralentie par Android et la partie se
   figerait.
 */
public class MainActivity extends Activity {
    static final String HOST = "http://127.0.0.1:" + ServerService.PORT + "/blindtest.html",
                        PLAY = "http://localhost:" + ServerService.PORT + "/j";
    private FrameLayout stage;
    private WebView host, play;
    private Button bHost, bPlay;
    private TextView wait;
    private boolean ready;
    private final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xFF0F1116);
        root.setFitsSystemWindows(true);
        stage = new FrameLayout(this);
        root.addView(stage, new LinearLayout.LayoutParams(-1, 0, 1));
        LinearLayout bar = new LinearLayout(this);
        bar.setBackgroundColor(0xFF191C24);
        bHost = tab(R.string.tab_host);
        bPlay = tab(R.string.tab_play);
        bar.addView(bHost);
        bar.addView(bPlay);
        root.addView(bar, new LinearLayout.LayoutParams(-1, dp(52)));
        wait = new TextView(this);
        wait.setTextColor(0xFFE8EAF0);
        wait.setTextSize(17);
        wait.setGravity(Gravity.CENTER);
        wait.setPadding(dp(24), dp(24), dp(24), dp(24));
        wait.setTextIsSelectable(true);
        wait.setText(R.string.starting);
        stage.addView(wait, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        bHost.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                show(false);
            }
        });
        bPlay.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                show(true);
            }
        });
        ServerService.ended = false;
        startService(new Intent(this, ServerService.class));
        waitServer();
    }

    private int dp(int x) {
        return Math.round(x * getResources().getDisplayMetrics().density);
    }

    private Button tab(int text) {
        Button b = new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(0xFF9AA3B5);
        b.setLayoutParams(new LinearLayout.LayoutParams(0, -1, 1));
        return b;
    }

    private void waitServer() {
        new Thread() {
            @Override
            public void run() {
                boolean ok = false;
                for (int i = 0; i < 100 && !ok && !ServerService.ended; i++) {
                    try {
                        HttpURLConnection c =
                            (HttpURLConnection) new URL("http://127.0.0.1:" + ServerService.PORT + "/api/ping")
                                .openConnection(Proxy.NO_PROXY);
                        c.setConnectTimeout(800);
                        c.setReadTimeout(1500);
                        ok = c.getResponseCode() == 200;
                        c.disconnect();
                    } catch (Exception e) {
                    }
                    if (!ok)
                        SystemClock.sleep(150);
                }
                final boolean fine = ok;
                ui.post(new Runnable() {
                    public void run() {
                        if (isFinishing() || isDestroyed())
                            return;
                        if (!fine) {
                            wait.setText(getString(R.string.failed) + "\n\n" + ServerService.log);
                            return;
                        }
                        ready = true;
                        stage.removeView(wait);
                        play = web(PLAY);
                        host = web(HOST);
                        show(false);
                        watch();
                    }
                });
            }
        }.start();
    }

    /** Bouton « Arrêter Blind Test » dans la page : le serveur s'arrête, l'app se ferme. */
    private void watch() {
        ui.postDelayed(new Runnable() {
            public void run() {
                if (isDestroyed())
                    return;
                if (ServerService.ended)
                    finishAndRemoveTask();
                else
                    watch();
            }
        }, 1000);
    }

    private WebView web(String url) {
        final WebView w = new WebView(this);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " BlindTestApp");
        w.setBackgroundColor(0xFF0F1116);
        w.setWebChromeClient(new WebChromeClient());
        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String u) {
                if (u.startsWith("blindtest:")) {
                    share(u.startsWith("blindtest:apk"), Uri.decode(u.substring(u.indexOf('?') + 1)));
                    return true;
                }
                Uri x = Uri.parse(u);
                String h = x.getHost() == null ? "" : x.getHost(), sc = x.getScheme() == null ? "" : x.getScheme();
                if ((sc.equals("http") || sc.equals("https")) && (h.equals("127.0.0.1") || h.equals("localhost")))
                    return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, x).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, u, Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });
        stage.addView(w, new FrameLayout.LayoutParams(-1, -1));
        w.loadUrl(url);
        return w;
    }

    /** Menu de partage du téléphone : le lien de téléchargement, avec ou sans l'app elle-même. */
    private void share(boolean withApp, String text) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        if (withApp) {
            Uri apk = Uri.parse("content://" + ApkProvider.AUTHORITY + "/" + ApkProvider.NAME);
            i.setType(ApkProvider.TYPE).putExtra(Intent.EXTRA_STREAM, apk);
            i.setClipData(ClipData.newRawUri(ApkProvider.NAME, apk));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        }
        startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    }

    private void show(boolean me) {
        if (!ready)
            return;
        (me ? play : host).bringToFront();
        (me ? play : host).requestFocus();
        stage.invalidate();
        bHost.setTextColor(me ? 0xFF9AA3B5 : Color.WHITE);
        bPlay.setTextColor(me ? Color.WHITE : 0xFF9AA3B5);
        bHost.setBackgroundColor(me ? 0 : 0xFF2A2F3C);
        bPlay.setBackgroundColor(me ? 0xFF2A2F3C : 0);
    }

    @Override
    public void onBackPressed() {
        if (ready && host.getUrl() != null && !host.getUrl().startsWith("http://127.0.0.1") && host.canGoBack()) {
            host.goBack();
            return;
        }
        new AlertDialog.Builder(this)
            .setMessage(R.string.quit_q)
            .setNegativeButton(R.string.hide, null)
            .setPositiveButton(R.string.quit,
                new DialogInterface.OnClickListener() {
                    public void onClick(DialogInterface d, int k) {
                        finishAndRemoveTask();
                    }
                })
            .show();
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        if (host != null)
            host.destroy();
        if (play != null)
            play.destroy();
        stopService(new Intent(this, ServerService.class));
        super.onDestroy();
    }
}
