import "server-only";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { readOtpTicket } from "@/lib/otp.server";
import type { Role } from "@/generated/prisma/enums";

/** NextAuth error code returned to the client when a customer hasn't verified their email. */
export const EMAIL_NOT_VERIFIED = "EMAIL_NOT_VERIFIED";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user?.passwordHash) return null;

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) return null;
        // Customers must confirm their email with a one-time code before the account is active.
        if (user.role === "CUSTOMER" && !user.emailVerified) throw new Error(EMAIL_NOT_VERIFIED);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
        };
      },
    }),
    // Passwordless: a ticket from /api/auth/otp/verify (customers only).
    CredentialsProvider({
      id: "email-otp",
      name: "Email code",
      credentials: { ticket: { label: "Ticket", type: "text" } },
      async authorize(credentials) {
        const t = readOtpTicket(credentials?.ticket);
        if (!t) return null;
        const user = await prisma.user.findUnique({ where: { email: t.email } });
        if (!user || user.role === "ADMIN") return null;
        if (!user.emailVerified) {
          // A successful code proves the mailbox, whichever flow it came from.
          await prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
        }
        return { id: user.id, email: user.email, name: user.name, image: user.image, role: user.role };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // `user` is only present on sign-in; persist id + role into the JWT.
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },
};

/** Current session (or null). Reads request cookies, so it is dynamic. */
export async function getSession() {
  // next-auth reads the clock before touching cookies; mark the request boundary first
  // so prerendering stops here instead of tripping Next's "new Date() while prerendering" check.
  await connection();
  return getServerSession(authOptions);
}

/** Current signed-in user from the session, or null. */
export async function getCurrentUser() {
  const session = await getSession();
  return session?.user ?? null;
}

/** Require a signed-in user; redirects to /login otherwise. */
export async function requireUser(callbackUrl?: string) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(
      callbackUrl
        ? `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
        : "/login",
    );
  }
  return user;
}

export const ADMIN_LOGIN_URL = "/login?callbackUrl=%2Fadmin&reason=admin";

/** Require an ADMIN; anyone else (signed out or a customer) is sent to /login. */
export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") redirect(ADMIN_LOGIN_URL);
  return user;
}

/** Route-handler guard: the admin user, or null (respond 401/403). */
export async function adminFromRequest() {
  const user = await getCurrentUser();
  return user?.role === "ADMIN" ? user : null;
}

export function isAdmin(role: Role | undefined | null): boolean {
  return role === "ADMIN";
}
