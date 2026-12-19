import NextAuth, { CredentialsSignin } from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import Credentials from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { authConfig } from "@/auth.config"
import { findUserByLoginIdentifier } from "@/lib/phone-auth"

class EmailNotVerifiedError extends CredentialsSignin {
  code = "EMAIL_NOT_VERIFIED"
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    ...authConfig.providers,
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      async authorize(credentials) {
        const parsed = z
          .object({
            email: z.string().trim().min(3),
            password: z.string().min(8),
          })
          .safeParse(credentials)
        if (!parsed.success) return null

        const identifier = parsed.data.email
        const { password } = parsed.data
        const { user } = await findUserByLoginIdentifier(identifier)
        if (!user || !user.password) return null
        if (!user.isActive) return null // suspended users can't log in

        const valid = await bcrypt.compare(password, user.password)
        if (!valid) return null

        if (!user.emailVerified && user.role !== "ADMIN") {
          throw new EmailNotVerifiedError()
        }

        return { id: user.id, email: user.email, role: user.role }
      },
    }),
  ],
})
