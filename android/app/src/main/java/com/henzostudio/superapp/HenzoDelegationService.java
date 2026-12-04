package com.henzostudio.superapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import com.google.androidbrowserhelper.trusted.DelegationService;

/**
 * Les notifications du site passent par l'app. On les range dans un canal
 * "Henzo Studio alertes" d'importance haute : le telephone les affiche
 * en bandeau (popup) des leur arrivee, avec son et vibration.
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
        return super.onNotifyNotificationWithChannel(platformTag, platformId, notification, CANAL);
    }
}
