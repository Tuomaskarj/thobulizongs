import sharp from 'sharp';
import { HttpError } from './http.js';

// Kuvapaikkojen koot (leveys, korkeus) vastaavat sivun CSS:n kuvasuhteita.
export const KUVAKOKO = { image: [1600, 900], bandi_kuva: [1200, 900], keikka_kuva: [900, 1200] };
export const KOHDEKOKO = { bandi: [1200, 900] }; // muut jäsenkuvat ovat neliöitä
export const kohteenKoko = (kohde) => KOHDEKOKO[kohde] || [800, 800];

// Muuntaa ladatun JPEG-kuvan paikkaansa rajatuksi WebP-kuvaksi.
export async function rajaaWebp(base64, [w, h]) {
  try {
    return await sharp(Buffer.from(base64, 'base64'), { failOn: 'error', limitInputPixels: 50_000_000 })
      .rotate()
      .resize(w, h, { fit: 'cover', position: sharp.strategy.attention })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new HttpError(400, 'Kuva ei kelpaa. Kokeile toista kuvaa.');
  }
}
