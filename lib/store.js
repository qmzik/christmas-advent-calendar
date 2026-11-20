import { get, put } from "@vercel/blob";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

function localFile(key) {
  if (
    process.env.VERCEL ||
    (process.env.NODE_ENV === "production" && process.env.ADVENT_LOCAL !== "1")
  )
    throw new Error("Private Blob storage is required");
  return path.join(process.cwd(), ".advent-data", key);
}
export async function read(key) {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const item = await get(key, { access: "private", useCache: false });
    return item
      ? Buffer.from(await new Response(item.stream).arrayBuffer())
      : null;
  }
  try {
    return await readFile(localFile(key));
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}
export async function save(key, data, type = "application/json") {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(key, data, {
      access: "private",
      allowOverwrite: true,
      contentType: type,
    });
    return;
  }
  const file = localFile(key);
  await mkdir(path.dirname(file), { recursive: true });
  const temp = file + randomUUID();
  await writeFile(temp, data);
  await rename(temp, file);
}
export async function record(key) {
  const data = await read(key);
  return data ? JSON.parse(data.toString()) : null;
}
