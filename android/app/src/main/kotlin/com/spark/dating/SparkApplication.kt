package com.spark.dating

import android.app.Activity
import android.app.Application
import android.os.Bundle
import com.spark.dating.push.PushNotificationHelper
import io.livekit.android.LiveKit

class SparkApplication : Application() {
  lateinit var container: AppContainer
    private set

  private var resumedActivities = 0

  override fun onCreate() {
    super.onCreate()
    LiveKit.init(applicationContext)
    PushNotificationHelper.ensureNotificationChannels(applicationContext)
    container = AppContainer(applicationContext)

    registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
      override fun onActivityResumed(activity: Activity) {
        resumedActivities++
        container.socketManager.setAppInForeground(true)
      }

      override fun onActivityPaused(activity: Activity) {
        resumedActivities = (resumedActivities - 1).coerceAtLeast(0)
        container.socketManager.setAppInForeground(resumedActivities > 0)
      }

      override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
      override fun onActivityStarted(activity: Activity) = Unit
      override fun onActivityStopped(activity: Activity) = Unit
      override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
      override fun onActivityDestroyed(activity: Activity) = Unit
    })
  }
}
