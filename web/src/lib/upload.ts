import type { MediaType } from "./types";

// Cloudinary: unsigned upload preset (как в Android). Значения можно переопределить через env
const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "dcwp4nm3e";
const PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || "ProfilePIC";

/** Загрузка файла в Cloudinary с прогрессом. Аудио и видео Cloudinary хранит как «video» */
export function uploadToCloudinary(file: File, type: MediaType, onProgress?: (p: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const resource = type === "VIDEO" || type === "AUDIO" ? "video" : "image";
    const fd = new FormData();
    fd.append("file", file); fd.append("upload_preset", PRESET);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${CLOUD}/${resource}/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText || "{}");
        xhr.status >= 200 && xhr.status < 300 && j.secure_url ? resolve(j.secure_url) : reject(new Error(j?.error?.message || "Не удалось загрузить файл"));
      } catch { reject(new Error("Не удалось загрузить файл")); }
    };
    xhr.onerror = () => reject(new Error("Ошибка сети"));
    xhr.send(fd);
  });
}
