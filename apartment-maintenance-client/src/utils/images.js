// Phone photos are often larger than the upload limit, so big ones are scaled down.
const LIMIT = 1.5 * 1024 * 1024;
const EDGE = 2000; // pixels: a photographed bill stays readable

const shrink = async (file) => {
  if (!(file instanceof File) || !/^image\/(jpeg|png|webp)$/.test(file.type) || file.size <= LIMIT) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; // JPEG has no transparency
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // the server still checks the size
  }
};

export const shrinkImages = async (form) => {
  const out = new FormData();
  for (const [key, value] of form.entries()) out.append(key, await shrink(value));
  return out;
};
