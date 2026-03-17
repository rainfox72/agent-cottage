// PNG asset preloader for imported furniture sprites
// Assets are loaded asynchronously; bg cache is invalidated when all are ready.

import bookshelfUrl from '../assets/furniture/DOUBLE_BOOKSHELF.png';
import paintingUrl from '../assets/furniture/SMALL_PAINTING.png';
import clockUrl from '../assets/furniture/CLOCK.png';
import binUrl from '../assets/furniture/BIN.png';
import largePlantUrl from '../assets/furniture/LARGE_PLANT.png';
import coffeeTableUrl from '../assets/furniture/COFFEE_TABLE.png';
import hangingPlantUrl from '../assets/furniture/HANGING_PLANT.png';
import plantUrl from '../assets/furniture/PLANT.png';
import plant2Url from '../assets/furniture/PLANT_2.png';
import cactusUrl from '../assets/furniture/CACTUS.png';
import potUrl from '../assets/furniture/POT.png';
import waterCoolerUrl from '../assets/furniture/WATER_COOLER.png';
import corkboardUrl from '../assets/furniture/CORKBOARD.png';
import photoFramesUrl from '../assets/furniture/PHOTO_FRAMES.png';
import shoesUrl from '../assets/furniture/SHOES.png';
import openBookUrl from '../assets/furniture/OPEN_BOOK.png';
import papersUrl from '../assets/furniture/PAPERS.png';
import mugUrl from '../assets/furniture/MUG.png';

const ASSET_URLS: Record<string, string> = {
  bookshelf: bookshelfUrl,
  painting: paintingUrl,
  clock: clockUrl,
  bin: binUrl,
  largePlant: largePlantUrl,
  coffeeTable: coffeeTableUrl,
  hangingPlant: hangingPlantUrl,
  plant: plantUrl,
  plant2: plant2Url,
  cactus: cactusUrl,
  pot: potUrl,
  waterCooler: waterCoolerUrl,
  corkboard: corkboardUrl,
  photoFrames: photoFramesUrl,
  shoes: shoesUrl,
  openBook: openBookUrl,
  papers: papersUrl,
  mug: mugUrl,
};

const images: Record<string, HTMLImageElement> = {};
let loaded = false;
let loading = false;

/**
 * Preload all furniture PNG assets.
 * Calls onReady when all images have finished loading (or failed).
 * Safe for multiple calls (React StrictMode dev remounts).
 */
export function preloadAssets(onReady: () => void) {
  if (loaded) {
    onReady();
    return;
  }
  if (loading) return; // already in progress from a prior mount
  loading = true;

  const keys = Object.keys(ASSET_URLS);
  if (keys.length === 0) {
    loaded = true;
    onReady();
    return;
  }

  let count = 0;
  for (const [key, url] of Object.entries(ASSET_URLS)) {
    const img = new Image();
    img.onload = img.onerror = () => {
      count++;
      if (count >= keys.length) {
        loaded = true;
        onReady();
      }
    };
    img.src = url;
    images[key] = img;
  }
}

/**
 * Get a loaded asset image. Returns null if not yet loaded.
 */
export function getAsset(key: string): HTMLImageElement | null {
  const img = images[key];
  return img?.complete && img.naturalWidth > 0 ? img : null;
}
