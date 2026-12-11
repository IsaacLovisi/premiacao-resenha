export const MAX_PEOPLE_PER_NOMINATION = 6;
export const MAX_STORY = 4000; // a full page; text costs ~nothing, but one giant blob could exceed a Redis request
export const MAX_NAME = 40;
export const MAX_MEDIA = 4;
export const MAX_VIDEO_MB = 40;
export const MAX_VIDEO_SECONDS = 90;
// Vercel Blob on the Hobby plan: 1 GB stored. Past it the store locks for 30 days, so we stop earlier.
export const BLOB_LIMIT_BYTES = 1024 ** 3;
export const BLOB_SAFE_BYTES = BLOB_LIMIT_BYTES * 0.92;
