package ch.blindtest.app;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Prête l'APK du jeu, en lecture seule, à l'app choisie dans le menu de partage (WhatsApp, Bluetooth, mail…). */
public class ApkProvider extends ContentProvider {
    static final String AUTHORITY = "ch.blindtest.app.apk";
    static final String NAME = "BlindTest_Android.apk";
    static final String TYPE = "application/vnd.android.package-archive";

    /**
     * L'APK à partager : celui de cette app. Une version personnelle contient à la place la version publique
     * (assets/share.apk), pour ne jamais donner la sienne.
     */
    static synchronized File apk(Context c) {
        InputStream in;
        try {
            in = c.getAssets().open("share.apk");
        } catch (IOException e) {
            return new File(c.getApplicationInfo().sourceDir);
        }
        File f = new File(c.getFilesDir(), NAME);
        long installed = new File(c.getApplicationInfo().sourceDir).lastModified();
        try {
            if (!f.exists() || f.lastModified() < installed) {
                File tmp = new File(f.getPath() + ".tmp");
                OutputStream out = new FileOutputStream(tmp);
                try {
                    byte[] b = new byte[65536];
                    for (int n; (n = in.read(b)) > 0;) out.write(b, 0, n);
                } finally {
                    out.close();
                }
                tmp.renameTo(f);
            }
            in.close();
        } catch (IOException e) {
            return new File(c.getFilesDir(), "absent"); // surtout pas la version personnelle
        }
        return f;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(apk(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] columns, String where, String[] args, String order) {
        if (columns == null)
            columns = new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(columns, 1);
        Object[] row = new Object[columns.length];
        for (int i = 0; i < columns.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(columns[i]))
                row[i] = NAME;
            if (OpenableColumns.SIZE.equals(columns[i]))
                row[i] = apk(getContext()).length();
        }
        c.addRow(row);
        return c;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public String getType(Uri uri) {
        return TYPE;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int update(Uri uri, ContentValues values, String where, String[] args) {
        return 0;
    }

    @Override
    public int delete(Uri uri, String where, String[] args) {
        return 0;
    }
}
