export async function prepare(file) {
  if (!file.type.startsWith("image/")) throw new Error("Выберите изображение.");
  if (file.size <= 4 * 1024 * 1024) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob || blob.size > 4 * 1024 * 1024)
    throw new Error("Выберите фотографию меньшего размера.");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}
