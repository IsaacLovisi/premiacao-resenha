import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { currentParticipant, isAdmin } from "@/lib/auth";

const LOCAL_MEDIA_DIR = path.join(process.cwd(), ".uploads");

// Dev-only stand-in for Vercel Blob: stores the raw body in ./.uploads.
export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  if (!(await currentParticipant()) && !(await isAdmin())) return new NextResponse("Não autorizado", { status: 401 });
  const type = req.headers.get("content-type") ?? "";
  const ext = type.split("/")[1]?.split(/[;+]/)[0]?.replace(/[^a-z0-9]/g, "") || "bin";
  const name = `${randomUUID()}.${ext}`;
  await mkdir(LOCAL_MEDIA_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_MEDIA_DIR, name), Buffer.from(await req.arrayBuffer()));
  return NextResponse.json({ url: `/api/media/${name}` });
}
