package com.spark.dating

import com.spark.dating.data.ChatMessageDto
import com.spark.dating.data.GooglePlayProductsResponse
import com.spark.dating.data.MatchesResponse
import com.spark.dating.data.MeResponse
import com.spark.dating.data.resolveMediaUrl
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiModelsTest {
  private val json = Json {
    ignoreUnknownKeys = true
    isLenient = true
    coerceInputValues = true
    explicitNulls = false
  }

  @Test
  fun resolveMediaUrl_handlesRelativeAndAbsoluteUrls() {
    assertNull(resolveMediaUrl(null))
    assertNull(resolveMediaUrl("  "))
    assertEquals(
      "https://cdn.example.com/a.jpg",
      resolveMediaUrl("https://cdn.example.com/a.jpg"),
    )
    assertEquals(
      "${BuildConfig.API_BASE_URL.trimEnd('/')}/api/uploads/test.jpg",
      resolveMediaUrl("/api/uploads/test.jpg"),
    )
  }

  @Test
  fun decodesMeResponseWithWalletAndPricing() {
    val payload = """
      {
        "user": { "id": "u1", "email": "alice@example.com", "role": "MEMBER" },
        "profile": {
          "id": "p1",
          "userId": "u1",
          "displayName": "Alice",
          "birthDate": "1998-04-12T00:00:00.000Z",
          "gender": "female",
          "city": "Nairobi",
          "interests": ["Coffee", "Travel"],
          "isVerified": true,
          "photos": [{ "id": "ph1", "url": "/api/uploads/a.jpg", "isPrimary": true, "status": "APPROVED" }]
        },
        "wallet": {
          "coinBalance": 25,
          "freeMessagesUsed": 2,
          "freeMessageLimit": 6,
          "freeMessagesRemaining": 4,
          "isPremium": false,
          "isBoosted": false,
          "pricing": {
            "messageCoinCost": 1,
            "superLikeCoinCost": 3,
            "boostCoinCost": 10,
            "boostDurationMinutes": 30,
            "premiumMonthlyPriceUsd": 9.99,
            "usdToKesRate": 130.0
          }
        }
      }
    """.trimIndent()

    val decoded = json.decodeFromString(MeResponse.serializer(), payload)
    assertEquals("u1", decoded.user.id)
    assertEquals("Alice", decoded.profile?.displayName)
    assertTrue(decoded.profile?.isVerified == true)
    assertEquals(25, decoded.wallet.coinBalance)
    assertEquals(4, decoded.wallet.freeMessagesRemaining)
    assertEquals(3, decoded.wallet.pricing.superLikeCoinCost)
  }

  @Test
  fun decodesGooglePlayProductsCatalog() {
    val payload = """
      {
        "products": [
          {
            "productId": "spark_coins_10",
            "productType": "inapp",
            "kind": "COIN_TOPUP",
            "title": "10 Spark Coins",
            "amountUsd": 1.5,
            "coins": 10,
            "premiumDays": 0
          },
          {
            "productId": "spark_premium_monthly",
            "productType": "subs",
            "kind": "PREMIUM_MONTHLY",
            "title": "Monthly Premium",
            "amountUsd": 9.99,
            "coins": 0,
            "premiumDays": 30
          }
        ],
        "googlePlayConfigured": false,
        "sandboxEnabled": true
      }
    """.trimIndent()

    val decoded = json.decodeFromString(GooglePlayProductsResponse.serializer(), payload)
    assertEquals(2, decoded.products.size)
    assertTrue(decoded.sandboxEnabled)
    assertEquals("spark_coins_10", decoded.products[0].productId)
    assertEquals("subs", decoded.products[1].productType)
  }

  @Test
  fun decodesMatchesAndRedactedMessage() {
    val matchPayload = """
      {
        "matches": [
          {
            "matchId": "m1",
            "conversationId": "c1",
            "otherUser": {
              "id": "u2",
              "displayName": "Brian",
              "city": "Mombasa",
              "isVerified": false,
              "photo": "/api/uploads/b.jpg"
            },
            "unreadCount": 2,
            "lastMessage": {
              "id": "msg1",
              "senderId": "u2",
              "type": "TEXT",
              "content": "Call me at [contact hidden]",
              "hasRedactedContact": true,
              "createdAt": "2026-12-06T08:00:00.000Z"
            },
            "lastActivityAt": "2026-12-06T08:00:00.000Z"
          }
        ]
      }
    """.trimIndent()

    val matches = json.decodeFromString(MatchesResponse.serializer(), matchPayload)
    assertEquals(1, matches.matches.size)
    assertTrue(matches.matches[0].lastMessage?.hasRedactedContact == true)

    val msgJson = """
      {
        "id": "msg1",
        "conversationId": "c1",
        "senderId": "u2",
        "content": "Call me at [contact hidden]",
        "type": "TEXT",
        "status": "SENT",
        "createdAt": "2026-12-06T08:00:00.000Z",
        "hasRedactedContact": true
      }
    """.trimIndent()
    val msg = json.decodeFromString(ChatMessageDto.serializer(), msgJson)
    assertTrue(msg.hasRedactedContact)
  }
}
