# SparkLovo Android ProGuard / R8 keep rules
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
-keep class com.spark.dating.data.** { *; }
-keep class io.livekit.** { *; }
-keep class livekit.** { *; }
-keep class io.socket.** { *; }
-keep class com.android.billingclient.** { *; }
