import { NextResponse } from "next/server";
import { getSettings, getVersion } from "@/lib/data";

export const dynamic = "force-dynamic";

// Polled by open pages every ~30 s: two tiny reads. Reading the settings also applies any stage
// deadline that has passed, so polls are what make scheduled stage changes happen on time.
export async function GET() {
  const [{ phase }, v] = await Promise.all([getSettings(), getVersion()]);
  return NextResponse.json({ v, phase }, { headers: { "cache-control": "no-store" } });
}
