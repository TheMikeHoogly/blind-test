package ch.blindtest.app;

import android.app.*;
import android.content.*;
import android.net.wifi.WifiManager;
import android.os.*;
import java.io.*;
import java.net.*;
import java.util.*;

/**
 * Fait tourner le serveur du jeu (le même programme que sur PC et Mac, livré comme bibliothèque native) tant que l'app
 * est ouverte.
 */
public class ServerService extends Service {
    static final int PORT = 8777;
    static volatile String log = "";
    static volatile boolean ended;
    private java.lang.Process proc;
    private volatile boolean stop;
    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ended = false;
        log = "";
        startForeground(1, notification());
        wake = ((PowerManager) getSystemService(POWER_SERVICE))
                   .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "blindtest:jeu");
        wake.acquire(8 * 3600 * 1000L);
        wifi = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE))
                   .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "blindtest:jeu");
        wifi.acquire();
        final File addrs = new File(getFilesDir(), "adresses.txt");
        writeAddrs(addrs);
        new Thread("adresses") {
            @Override
            public void run() {
                while (!stop) {
                    SystemClock.sleep(3000);
                    writeAddrs(addrs);
                }
            }
        }.start();
        new Thread("serveur") {
            @Override
            public void run() {
                runServer(addrs);
            }
        }.start();
    }

    private void runServer(File addrs) {
        try {
            ProcessBuilder b = new ProcessBuilder(
                getApplicationInfo().nativeLibraryDir + "/libblindtest.so", "-no-open", "-with-parent");
            b.environment().put("BLINDTEST_ADDRS", addrs.getPath());
            b.environment().put("BLINDTEST_STATS", new File(getFilesDir(), "BlindTest/parties.json").getPath());
            b.environment().put("BLINDTEST_APK", ApkProvider.apk(this).getPath());
            b.environment().put("HOME", getFilesDir().getPath());
            b.environment().put("TMPDIR", getCacheDir().getPath());
            b.directory(getFilesDir()).redirectErrorStream(true);
            synchronized (this) {
                if (stop)
                    return;
                proc = b.start();
            }
            BufferedReader r = new BufferedReader(new InputStreamReader(proc.getInputStream(), "UTF-8"));
            for (String l; (l = r.readLine()) != null;)
                if (log.length() < 6000)
                    log += l + "\n";
            log += "(fin du serveur, code " + proc.waitFor() + ")\n";
        } catch (Exception e) {
            log += e + "\n";
        }
        ended = true;
        stopSelf();
    }

    /** Wi-Fi, ou point d'accès si ce téléphone partage sa connexion ; jamais le réseau mobile. */
    private static void writeAddrs(File f) {
        List<String> first = new ArrayList<String>(), rest = new ArrayList<String>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                String name = n.getName() == null ? "" : n.getName().toLowerCase(Locale.ROOT);
                if (!n.isUp() || n.isLoopback()
                    || name.matches("(rmnet|r_rmnet|ccmni|pdp|ppp|tun|dummy|clat|v4-|ipsec|p2p).*"))
                    continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLinkLocalAddress())
                        continue;
                    boolean w = name.startsWith("wlan0"), ap = name.matches("(ap|swlan|softap|wlan[1-9]|wifi_br|br).*");
                    String line = a.getHostAddress() + " " + (w ? "Wi-Fi" : ap ? "Hotspot" : name);
                    if (w || ap)
                        first.add(ap ? 0 : first.size(), line);
                    else
                        rest.add(line);
                }
            }
        } catch (Exception e) {
            return;
        }
        first.addAll(rest);
        StringBuilder s = new StringBuilder();
        for (String l : first) s.append(l).append('\n');
        try {
            File t = new File(f.getPath() + ".tmp");
            FileOutputStream o = new FileOutputStream(t);
            try {
                o.write(s.toString().getBytes("UTF-8"));
            } finally {
                o.close();
            }
            t.renameTo(f);
        } catch (IOException e) {
        }
    }

    /** Canal de notification (Android 8 et plus) créé par réflexion : l'app est compilée avec l'API 23. */
    private Notification notification() {
        Notification.Builder b = new Notification.Builder(this);
        if (Build.VERSION.SDK_INT >= 26)
            try {
                Class<?> c = Class.forName("android.app.NotificationChannel");
                Object ch =
                    c.getConstructor(String.class, CharSequence.class, int.class).newInstance("jeu", "Blind Test", 2);
                NotificationManager.class.getMethod("createNotificationChannel", c)
                    .invoke(getSystemService(NOTIFICATION_SERVICE), ch);
                b = (Notification.Builder) Notification.Builder.class.getConstructor(Context.class, String.class)
                        .newInstance(this, "jeu");
            } catch (Exception e) {
            }
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return b.setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("Blind Test")
            .setContentText(getString(R.string.running))
            .setContentIntent(PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_IMMUTABLE))
            .setOngoing(true)
            .build();
    }

    @Override
    public int onStartCommand(Intent i, int f, int id) {
        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent i) {
        stopSelf();
    } // app balayée de la liste des apps ouvertes : on arrête tout

    @Override
    public void onDestroy() {
        stop = true;
        synchronized (this) {
            if (proc != null)
                proc.destroy();
        }
        if (wake.isHeld())
            wake.release();
        if (wifi.isHeld())
            wifi.release();
        super.onDestroy();
    }
}
