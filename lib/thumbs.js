// Маленькие копии фотографий людей для схем: при сборке, в _site/thumbs/
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export async function thumbs(people, files, out) {
  fs.mkdirSync(out, { recursive: true });
  for (const p of people) for (const f of p.photos ?? []) {
    const src = path.join(files, f.file);
    const img = sharp(await sharp(src).rotate().toBuffer()); // поворот по данным камеры
    const { width, height } = await img.metadata();
    if (f.crop) {
      const [x, y, w, h] = f.crop.map((v, i) => Math.round((v / 100) * (i % 2 ? height : width)));
      img.extract({ left: x, top: y, width: Math.min(w, width - x), height: Math.min(h, height - y) });
    }
    await img.resize(168, 252, { fit: "cover", position: "top" }).jpeg({ quality: 80 }).toFile(path.join(out, f.thumb));
  }
}
