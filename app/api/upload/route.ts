import { type HandleUploadBody, handleUpload, handleUploadPresigned } from "@vercel/blob/client";
import { issueSignedToken } from "@vercel/blob";
import { NextResponse } from "next/server";
import { currentParticipant, isAdmin } from "@/lib/auth";
import { cachedBlobUsage } from "@/lib/blob";
import { BLOB_SAFE_BYTES, MAX_VIDEO_MB } from "@/lib/constants";

const allowedContentTypes = ["image/*", "video/*"];
const maximumSizeInBytes = MAX_VIDEO_MB * 1024 * 1024;

async function authorize() {
  if (!(await currentParticipant()) && !(await isAdmin())) throw new Error("Não autorizado");
  // Stop before the free 1 GB fills up: past it, Vercel locks the whole store for 30 days.
  const usage = await cachedBlobUsage();
  if (usage && usage.bytes + maximumSizeInBytes > BLOB_SAFE_BYTES)
    throw new Error("O espaço para fotos e vídeos acabou. Avise o organizador.");
}

// Lets the browser upload straight to Vercel Blob (videos wouldn't fit through a serverless function body).
// Classic stores sign a client token with BLOB_READ_WRITE_TOKEN; newer ones presign the upload via OIDC.
export async function POST(request: Request) {
  const body = await request.json();
  try {
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const json = await handleUpload({
        body: body as HandleUploadBody,
        request,
        onBeforeGenerateToken: async () => {
          await authorize();
          return { allowedContentTypes, maximumSizeInBytes, addRandomSuffix: true };
        },
        onUploadCompleted: async () => {},
      });
      return NextResponse.json(json);
    }
    const json = await handleUploadPresigned({
      body,
      request,
      getSignedToken: async (pathname) => {
        await authorize();
        const token = await issueSignedToken({ pathname, operations: ["put"], allowedContentTypes, maximumSizeInBytes });
        return { token, urlOptions: { allowedContentTypes, maximumSizeInBytes, addRandomSuffix: true } };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
