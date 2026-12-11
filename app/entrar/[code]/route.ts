import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_OPTS, VOTER_COOKIE } from "@/lib/auth";
import { findParticipantByCode } from "@/lib/data";

// Personal magic link: /entrar/CODE logs the participant in and sends them to /votar.
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const p = await findParticipantByCode((await params).code);
  // An unknown code lands on the home page flagged, so a stale saved code is forgotten (no redirect loop).
  const res = NextResponse.redirect(new URL(p ? "/votar" : "/?codigo=invalido", req.url));
  if (p) res.cookies.set(VOTER_COOKIE, p.code, COOKIE_OPTS);
  return res;
}
