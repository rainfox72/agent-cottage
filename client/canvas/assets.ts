// PNG asset preloader for imported furniture sprites
// Assets are loaded asynchronously; bg cache is invalidated when all are ready.

import bookshelfUrl from '../assets/furniture/DOUBLE_BOOKSHELF.png';
import paintingUrl from '../assets/furniture/SMALL_PAINTING.png';
import clockUrl from '../assets/furniture/CLOCK.png';
import binUrl from '../assets/furniture/BIN.png';
import largePlantUrl from '../assets/furniture/LARGE_PLANT.png';
import coffeeTableUrl from '../assets/furniture/COFFEE_TABLE.png';
import hangingPlantUrl from '../assets/furniture/HANGING_PLANT.png';
import smallPlantUrl from '../assets/furniture/SMALL_PLANT.png';
import mediumPlantUrl from '../assets/furniture/MEDIUM_PLANT.png';
import tallPlantUrl from '../assets/furniture/TALL_PLANT.png';
import deskPlantUrl from '../assets/furniture/DESK_PLANT.png';
import waterCoolerUrl from '../assets/furniture/WATER_COOLER.png';
import corkboardUrl from '../assets/furniture/CORKBOARD.png';
import photoFramesUrl from '../assets/furniture/PHOTO_FRAMES.png';
import shoesUrl from '../assets/furniture/SHOES.png';
import openBookUrl from '../assets/furniture/OPEN_BOOK.png';
import papersUrl from '../assets/furniture/PAPERS.png';
import mugUrl from '../assets/furniture/MUG.png';
import fernUrl from '../assets/furniture/FERN.png';
import succulentUrl from '../assets/furniture/SUCCULENT.png';
import trailingPlantUrl from '../assets/furniture/TRAILING_PLANT.png';
import cactusUrl from '../assets/furniture/CACTUS.png';
import leafyBushUrl from '../assets/furniture/LEAFY_BUSH.png';
import monsteraUrl from '../assets/furniture/MONSTERA.png';

const ASSET_URLS: Record<string, string> = {
  bookshelf: bookshelfUrl,
  painting: paintingUrl,
  clock: clockUrl,
  bin: binUrl,
  largePlant: largePlantUrl,
  coffeeTable: coffeeTableUrl,
  hangingPlant: hangingPlantUrl,
  smallPlant: smallPlantUrl,
  mediumPlant: mediumPlantUrl,
  tallPlant: tallPlantUrl,
  deskPlant: deskPlantUrl,
  waterCooler: waterCoolerUrl,
  corkboard: corkboardUrl,
  photoFrames: photoFramesUrl,
  shoes: shoesUrl,
  openBook: openBookUrl,
  papers: papersUrl,
  mug: mugUrl,
  fern: fernUrl,
  succulent: succulentUrl,
  trailingPlant: trailingPlantUrl,
  cactus: cactusUrl,
  leafyBush: leafyBushUrl,
  monstera: monsteraUrl,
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
