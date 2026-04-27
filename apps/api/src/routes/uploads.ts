import { writeFile } from "node:fs/promises";
import { Hono } from "hono";
import { config } from "../config.ts";
import { extensionFromName, uploadPath } from "../services/uploads-store.ts";

const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

export const uploadsRouter = new Hono().post("/", async (c) => {
  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return c.json({ error: "missing file" }, 400);
  }
  const ext = extensionFromName(file.name);
  if (!ext || !SAFE_NAME.test(file.name)) {
    return c.json(
      {
        error:
          "file must be a .tar.gz / .tgz / .zip with a safe filename",
      },
      400,
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return c.json({ error: `file exceeds ${MAX_UPLOAD_BYTES} bytes` }, 413);
  }
  const uploadId = crypto.randomUUID();
  const dest = uploadPath(config.uploadsDir, uploadId, ext);
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(dest, buf);
  return c.json({ uploadId, size: buf.byteLength });
});
