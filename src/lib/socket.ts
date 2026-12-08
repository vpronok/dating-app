"use client"

import { io, type Socket } from "socket.io-client"

let socket: Socket | null = null
let pendingPromise: Promise<Socket> | null = null

export async function getSocket(): Promise<Socket> {
  if (socket) {
    if (!socket.connected) socket.connect()
    return socket
  }

  if (pendingPromise) return pendingPromise

  pendingPromise = (async () => {
    const res = await fetch("/api/socket-token")
    if (!res.ok) {
      throw new Error("Could not get socket token (are you logged in?)")
    }
    const { token } = await res.json()

    const instance = io(
      process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000",
      {
        auth: { token },
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
      }
    )

    socket = instance
    return instance
  })().finally(() => {
    pendingPromise = null
  })

  return pendingPromise
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect()
    socket = null
  }
  pendingPromise = null
}
