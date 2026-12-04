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
        Bitmap carte = dessinerCarte(icone, titre == null ? "" : titre.toString(),
                texte == null ? "" : texte.toString(), accent);

        RemoteViews petite = new RemoteViews(getPackageName(), R.layout.notif_compact);
        RemoteViews grande = new RemoteViews(getPackageName(), R.layout.notif_grande);
        petite.setImageViewBitmap(R.id.carte, carte);
        grande.setImageViewBitmap(R.id.carte, carte);
        if (banniere != null) grande.setImageViewBitmap(R.id.banniere, banniere);
        else grande.setViewVisibility(R.id.banniere, android.view.View.GONE);

        return Notification.Builder.recoverBuilder(this, n)
                .setLargeIcon((Bitmap) null)
                .setStyle(new Notification.DecoratedCustomViewStyle())
                .setCustomContentView(petite)
                .setCustomHeadsUpContentView(petite)
                .setCustomBigContentView(grande)
                .build();
    }

    private static int secondaire(int accent) {
        int r = (accent >> 16) & 255, g = (accent >> 8) & 255;
        if (r > 200 && g > 150 && g < 215 && r > g) return 0xFFB6F23A;      // jaune/or -> vert vif
        if (g > r && g > 190) return 0xFFF5C542;                            // vert vif -> jaune
        return 0xFFC9B37E;                                                  // autres -> dore
    }

    /** Carte "neon" : fond noir, lueurs de couleur, capsule au bord degrade, icone, titre, texte. */
    private static Bitmap dessinerCarte(Bitmap icone, String titre, String texte, int accent) {
        final int W = 720, H = 192;
        int sec = secondaire(accent);
        Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        android.graphics.Path clip = new android.graphics.Path();
        clip.addRoundRect(new RectF(0, 0, W, H), 34, 34, android.graphics.Path.Direction.CW);
        c.save();
        c.clipPath(clip);
        c.drawColor(0xFF050605);
        p.setShader(new android.graphics.RadialGradient(120, 96, 300, (accent & 0xFFFFFF) | 0x77000000, 0x00000000, android.graphics.Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(new android.graphics.RadialGradient(620, 110, 300, (sec & 0xFFFFFF) | 0x66000000, 0x00000000, android.graphics.Shader.TileMode.CLAMP));
        c.drawRect(0, 0, W, H, p);
        p.setShader(null);
        c.restore();

        RectF cap = new RectF(16, 16, W - 16, H - 16);
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xF2090A08);
        c.drawRoundRect(cap, 28, 28, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(3.5f);
        p.setShader(new android.graphics.LinearGradient(0, 0, W, 0, accent, sec, android.graphics.Shader.TileMode.CLAMP));
        c.drawRoundRect(cap, 28, 28, p);
        p.setShader(null);
        p.setStyle(Paint.Style.FILL);

        int tuile = 108, tx = 38, ty = (H - tuile) / 2;
        if (icone != null) {
            Bitmap r = Bitmap.createScaledBitmap(icone, tuile, tuile, true);
            Bitmap ar = Bitmap.createBitmap(tuile, tuile, Bitmap.Config.ARGB_8888);
            Canvas cr = new Canvas(ar);
            Paint pr = new Paint(Paint.ANTI_ALIAS_FLAG);
            cr.drawRoundRect(new RectF(0, 0, tuile, tuile), 24, 24, pr);
            pr.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
            cr.drawBitmap(r, 0, 0, pr);
            c.drawBitmap(ar, tx, ty, null);
        } else {
            p.setColor(accent);
            c.drawRoundRect(new RectF(tx, ty, tx + tuile, ty + tuile), 24, 24, p);
        }

        int x = tx + tuile + 26, largeur = W - x - 40;
        android.text.TextPaint tp = new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
        tp.setColor(accent);
        tp.setTextSize(17);
        tp.setFakeBoldText(true);
        tp.setLetterSpacing(0.25f);
        c.drawText("HENZO STUDIO", x, 52, tp);

        tp = new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
        tp.setColor(0xFFF4F2EC);
        tp.setTextSize(36);
        tp.setFakeBoldText(true);
        c.drawText(android.text.TextUtils.ellipsize(titre, tp, largeur, android.text.TextUtils.TruncateAt.END).toString(), x, 94, tp);

        tp = new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
        tp.setColor(0xFFC9CCBF);
        tp.setTextSize(25);
        android.text.StaticLayout sl = android.text.StaticLayout.Builder.obtain(texte, 0, texte.length(), tp, largeur)
                .setMaxLines(2).setEllipsize(android.text.TextUtils.TruncateAt.END).build();
        c.save();
        c.translate(x, 106);
        sl.draw(c);
        c.restore();
        return bmp;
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
