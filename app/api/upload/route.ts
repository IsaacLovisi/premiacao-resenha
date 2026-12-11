import { type HandleUploadBody, handleUpload } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { currentParticipant, isAdmin } from "@/lib/auth";
import { MAX_VIDEO_MB } from "@/lib/constants";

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
