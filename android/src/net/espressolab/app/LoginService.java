package net.espressolab.app;

import android.app.*;
import android.content.Intent;
import android.os.IBinder;

// Keep the loopback callback responsive while the browser is in front.
public final class LoginService extends Service {
  @Override public void onCreate() {
    super.onCreate();
    String channel = "chatgpt-login";
    getSystemService(NotificationManager.class).createNotificationChannel(
        new NotificationChannel(channel, "Accesso a ChatGPT", NotificationManager.IMPORTANCE_LOW));
    PendingIntent back = PendingIntent.getActivity(this, 0,
        getPackageManager().getLaunchIntentForPackage(getPackageName()), PendingIntent.FLAG_IMMUTABLE);
    startForeground(1, new Notification.Builder(this, channel)
        .setSmallIcon(android.R.drawable.ic_lock_lock)
        .setContentTitle("Espresso Lab")
        .setContentText("Collegamento a ChatGPT in corso")
        .setContentIntent(back).setOngoing(true).build());
  }

  @Override public int onStartCommand(Intent intent, int flags, int id) {
    return START_NOT_STICKY;
  }

  @Override public void onTimeout(int id) { stopSelf(id); }
  @Override public void onTimeout(int id, int type) { stopSelf(id); }
  @Override public IBinder onBind(Intent intent) { return null; }
}
