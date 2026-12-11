import { createHash } from "crypto";
import { cookies } from "next/headers";
import { findParticipantByCode } from "./data";

export const VOTER_COOKIE = "awards_voter";
export const ADMIN_COOKIE = "awards_admin";
export const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365, // stay logged in for the whole season
};

export async function currentParticipant() {
  const code = (await cookies()).get(VOTER_COOKIE)?.value;
  return code ? findParticipantByCode(code) : null;
}

function adminPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  return process.env.NODE_ENV === "production" ? null : "admin";
}

export function adminToken(password = adminPassword()) {
  return password ? createHash("sha256").update(`awards:${password}`).digest("hex") : null;
}

export function checkAdminPassword(password: string) {
  const real = adminPassword();
  return !!real && password === real;
}

export async function isAdmin() {
  const t = adminToken();
  return !!t && (await cookies()).get(ADMIN_COOKIE)?.value === t;
}
