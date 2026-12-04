package com.henzostudio.superapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.widget.RemoteViews;

import com.google.androidbrowserhelper.trusted.DelegationService;

/**
 * Les notifications du site passent par l'app.
 * 1) Canal "Henzo Studio alertes" d'importance haute : bandeau, son, vibration.
 * 2) Habillage maison : carte sombre aux couleurs de l'app (icone coloree, titre, texte,
 *    barre de couleur), visible des l'arrivee du bandeau. Si quoi que ce soit echoue,
 *    la notification d'origine est envoyee telle quelle.
 */
public class HenzoDelegationService extends DelegationService {
    private static final String CANAL = "Henzo Studio alertes";

    @Override
    public boolean onNotifyNotificationWithChannel(String platformTag, int platformId,
                                                   Notification notification, String channelName) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            String id = CANAL.toLowerCase(java.util.Locale.ROOT).replace(' ', '_') + "_channel_id";
            if (nm.getNotificationChannel(id) == null) {
                NotificationChannel c = new NotificationChannel(id, CANAL, NotificationManager.IMPORTANCE_HIGH);
                c.enableVibration(true);
                c.setVibrationPattern(new long[]{0, 250, 150, 250});
                c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                c.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
                nm.createNotificationChannel(c);
            }
        }
        Notification finale = notification;
        try {
            Notification habillee = habiller(notification);
            if (habillee != null) finale = habillee;
        } catch (Throwable t) {
            finale = notification;
        }
        return super.onNotifyNotificationWithChannel(platformTag, platformId, finale, CANAL);
    }

    private Notification habiller(Notification n) {
        if (Build.VERSION.SDK_INT < 24 || n.extras == null) return null;
        CharSequence titre = n.extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence texte = n.extras.getCharSequence(Notification.EXTRA_TEXT);
        if (titre == null && texte == null) return null;

        Bitmap icone = null;
        try {
            Icon ic = n.getLargeIcon();
            if (ic != null) icone = versBitmap(ic.loadDrawable(this));
        } catch (Throwable ignore) { }
        Bitmap banniere = null;
        try {
            Object p = n.extras.getParcelable(Notification.EXTRA_PICTURE);
            if (p instanceof Bitmap) banniere = (Bitmap) p;
        } catch (Throwable ignore) { }

        if (icone != null && icone.getWidth() > 160) icone = Bitmap.createScaledBitmap(icone, 160, 160, true);
        if (banniere != null && banniere.getWidth() > 640) {
            banniere = Bitmap.createScaledBitmap(banniere, 640, Math.max(1, banniere.getHeight() * 640 / banniere.getWidth()), true);
        }
        int accent = 0xFF8A9A5B;
        if (icone != null) accent = icone.getPixel(4, 4) | 0xFF000000;
        int fondTeinte = melanger(accent, 0xFF0D0F0C, 0.22f);
        Bitmap arrondie = icone == null ? null : arrondir(icone, 0.22f);

        RemoteViews petite = new RemoteViews(getPackageName(), R.layout.notif_compact);
        RemoteViews grande = new RemoteViews(getPackageName(), R.layout.notif_grande);
        for (RemoteViews rv : new RemoteViews[]{petite, grande}) {
            rv.setTextViewText(R.id.titre, titre == null ? "" : titre);
            rv.setTextViewText(R.id.texte, texte == null ? "" : texte);
            rv.setInt(R.id.barre, "setBackgroundColor", accent);
            rv.setInt(R.id.cadre, "setBackgroundColor", accent);
            rv.setInt(R.id.carte, "setBackgroundColor", fondTeinte);
            rv.setTextColor(R.id.marque, accent);
            if (arrondie != null) rv.setImageViewBitmap(R.id.icone, arrondie);
        }
        if (banniere != null) grande.setImageViewBitmap(R.id.banniere, banniere);
        else grande.setViewVisibility(R.id.banniere, android.view.View.GONE);

        return Notification.Builder.recoverBuilder(this, n)
                .setStyle(new Notification.DecoratedCustomViewStyle())
                .setCustomContentView(petite)
                .setCustomHeadsUpContentView(petite)
                .setCustomBigContentView(grande)
                .build();
    }

    private static int melanger(int a, int b, float part) {
        int r = (int) (((a >> 16) & 255) * part + ((b >> 16) & 255) * (1 - part));
        int g = (int) (((a >> 8) & 255) * part + ((b >> 8) & 255) * (1 - part));
        int bl = (int) ((a & 255) * part + (b & 255) * (1 - part));
        return 0xFF000000 | (r << 16) | (g << 8) | bl;
    }

    private static Bitmap versBitmap(Drawable d) {
        if (d == null) return null;
        int w = Math.max(1, d.getIntrinsicWidth()), h = Math.max(1, d.getIntrinsicHeight());
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        d.setBounds(0, 0, w, h);
        d.draw(c);
        return b;
    }

    private static Bitmap arrondir(Bitmap src, float rayon) {
        Bitmap out = Bitmap.createBitmap(src.getWidth(), src.getHeight(), Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(out);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float r = src.getWidth() * rayon;
        c.drawRoundRect(new RectF(0, 0, src.getWidth(), src.getHeight()), r, r, p);
        p.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        c.drawBitmap(src, 0, 0, p);
        return out;
    }
}
