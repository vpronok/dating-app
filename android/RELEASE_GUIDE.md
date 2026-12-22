# SparkLovo Android — Production & Google Play Release Guide

The SparkLovo Android app (`com.sparklovo.app`) is configured by default to connect to your live production backend:
- **API:** `https://sparklovo.com`
- **Real-time Socket.io:** `https://ws.sparklovo.com`

---

## 1. Enable Firebase Cloud Messaging (Killed-App Push Notifications)
Everything in Kotlin (`SparkFirebaseMessagingService.kt`) and the backend (`src/lib/push/fcm.ts` + `socket-server/push.js`) is already wired. To activate background/killed-app pushes:

1. Create a free Firebase project at [console.firebase.google.com](https://console.firebase.google.com).
2. Add an Android app with package name **`com.sparklovo.app`**.
3. Download **`google-services.json`** and place it at:
   ```
   android/app/google-services.json
   ```
   *(Gradle automatically detects this file and applies `com.google.gms.google-services` — no code edits needed!)*
4. In Firebase **Project Settings → Service Accounts**, click **Generate new private key** (JSON), then add these 3 values to **both** `/var/www/spark/.env` and `/var/www/spark/socket-server/.env` on your server:
   ```env
   FCM_PROJECT_ID="<project_id>"
   FCM_CLIENT_EMAIL="<client_email>"
   FCM_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   ```
5. Restart PM2 on the server:
   ```bash
   pm2 restart spark-web spark-socket --update-env
   ```

---

## 2. Create a Release Signing Keystore & Build `.aab`
Generate your upload keystore **once** (back it up securely — Google Play requires the same key for future updates):

```bash
cd /root/projects/dating-app/android
keytool -genkeypair -v -keystore sparklovo-release.jks -alias sparklovo \
  -keyalg RSA -keysize 2048 -validity 10000
```

Create `android/keystore.properties` (gitignored):
```properties
storeFile=sparklovo-release.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=sparklovo
keyPassword=YOUR_KEY_PASSWORD
```

Build the Play Store–safe signed App Bundle (`.aab`, Google Play Billing only):
```bash
cd /root/projects/dating-app/android
./gradlew bundlePlayStoreRelease
```
Output: `android/app/build/outputs/bundle/playStoreRelease/app-playStore-release.aab`

For direct APK distribution outside Google Play (includes M-Pesa + Google Play):
```bash
./gradlew assembleDirectRelease
```
Output: `android/app/build/outputs/apk/direct/release/app-direct-release.apk`

---

## 3. Configure Google Play Billing (5 Products)
In **Google Play Console → Monetize → Products**, create these exact Product IDs:

| Product ID | Type | Price (USD) | Grants |
| --- | --- | --- | --- |
| `spark_coins_10` | In-app (Consumable) | \$1.50 | 10 Coins |
| `spark_coins_33` | In-app (Consumable) | \$5.00 | 33 Coins |
| `spark_coins_100` | In-app (Consumable) | \$10.00 | 100 Coins |
| `spark_coins_150` | In-app (Consumable) | \$15.00 | 150 Coins |
| `spark_premium_monthly` | Subscription (Monthly) | \$19.99 | 30 Days Premium |

Then in Google Cloud / Play Console (**Users & permissions**), grant a Service Account **View financial data** / **Manage orders** permissions and add to `/var/www/spark/.env`:
```env
GOOGLE_PLAY_PACKAGE_NAME="com.sparklovo.app"
GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL="<service-account>@<project>.iam.gserviceaccount.com"
GOOGLE_PLAY_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```
Restart `pm2 restart spark-web --update-env`.

---

## 4. Play Store Store Listing & Policy URLs (Already Live!)
Paste these live HTTPS URLs into Google Play Console:
- **Privacy Policy:** `https://sparklovo.com/privacy`
- **Account Deletion URL:** `https://sparklovo.com/delete-account`
- **Child Safety Standards (CSAE):** `https://sparklovo.com/safety`
- **Terms of Service:** `https://sparklovo.com/terms`
