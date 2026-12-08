import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { sqlite } from "@/db";

export const ROLES = ["risk_manager", "risk_staff", "finance", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const auth = betterAuth({
  database: sqlite,
  secret: process.env.BETTER_AUTH_SECRET ?? "dev-only-secret-change-me-claimrunner-console",
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "risk_staff", input: false },
      title: { type: "string", required: false, defaultValue: "", input: false },
    },
  },
  session: { expiresIn: 60 * 60 * 12 },
  plugins: [nextCookies()],
});
