import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db";

const devTrustedOrigins =
  process.env.NODE_ENV !== "production" ? ["http://localhost:*", "http://127.0.0.1:*"] : [];

const configuredOrigins = [
  process.env.BETTER_AUTH_URL,
  ...(process.env.TRUSTED_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean) ?? []),
].filter((origin): origin is string => Boolean(origin));

function isPrivateOrTailscaleOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      hostname.endsWith(".ts.net")
    ) {
      return true;
    }

    const parts = hostname.split(".").map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      const [a, b] = parts;
      if (a === 10 || (a === 100 && b >= 64 && b <= 127) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  trustedOrigins: (request) => {
    const origins = [...devTrustedOrigins, ...configuredOrigins];
    if (process.env.NODE_ENV !== "production" && request) {
      const origin = request.headers.get("origin");
      if (origin && isPrivateOrTailscaleOrigin(origin)) {
        origins.push(origin);
      }
    }
    return origins;
  },
  user: {
    additionalFields: {
      role: {
        type: ["user", "admin"] as ("user" | "admin")[],
        required: true,
        defaultValue: "user",
        input: false,
      },
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": {
        window: 60,
        max: 10,
      },
      "/sign-up/email": {
        window: 60,
        max: 10,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: process.env.NODE_ENV === "production",
    async sendResetPassword({ user, url }) {
      if (process.env.NODE_ENV !== "production") {
        console.log(`[Auth] Reset password link for ${user.email}: ${url}`);
      }
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      if (process.env.NODE_ENV !== "production") {
        console.log(`[Auth] Verification link for ${user.email}: ${url}`);
      }
    },
  },
});
