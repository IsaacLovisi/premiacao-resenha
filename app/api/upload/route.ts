import { type HandleUploadBody, handleUpload } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { currentParticipant, isAdmin } from "@/lib/auth";
import { blobUsage } from "@/lib/blob";
import { BLOB_SAFE_BYTES, MAX_VIDEO_MB } from "@/lib/constants";

// Issues short-lived tokens so the browser uploads straight to Vercel Blob
// (videos would not fit through a serverless function body).
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        if (!(await currentParticipant()) && !(await isAdmin())) throw new Error("Não autorizado");
        // Stop before the free 1 GB fills up: past it, Vercel locks the whole store for 30 days.
        const usage = await blobUsage();
        if (usage && usage.bytes + MAX_VIDEO_MB * 1024 * 1024 > BLOB_SAFE_BYTES)
          throw new Error("O espaço para fotos e vídeos acabou. Avise o organizador.");
        return {
          allowedContentTypes: ["image/*", "video/*"],
          maximumSizeInBytes: MAX_VIDEO_MB * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
