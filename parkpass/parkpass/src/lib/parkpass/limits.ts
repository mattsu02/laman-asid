/**
 * Upload size limit shared by the browser and the server.
 *
 * Vercel Functions reject request bodies above roughly 4.5 MB before our code
 * runs, so a higher limit here only produces a confusing generic failure.
 * Photos are shrunk in the browser (see files.ts) to stay under this.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_UPLOAD_LABEL = "4MB";
