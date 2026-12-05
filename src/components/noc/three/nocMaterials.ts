import * as THREE from 'three';

export interface NocMaterialLibrary {
  studioFloorTex: THREE.CanvasTexture;
  concretePadTex: THREE.CanvasTexture;
  rackFrontTex: THREE.CanvasTexture;
  ventGrilleTex: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

export function createNocMaterialLibrary(maxAnisotropy: number): NocMaterialLibrary {
  const studioFloorTex = buildStudioFloorTexture(maxAnisotropy);
  const concretePadTex = buildConcretePadTexture(maxAnisotropy);
  const rackFrontTex = buildRackFrontTexture(maxAnisotropy);
  const ventGrilleTex = buildVentGrilleTexture(maxAnisotropy);
  const contactShadowTex = buildContactShadowTexture();

  return {
    studioFloorTex,
    concretePadTex,
    rackFrontTex,
    ventGrilleTex,
    contactShadowTex,
    dispose: () => {
      studioFloorTex.dispose();
      concretePadTex.dispose();
      rackFrontTex.dispose();
      ventGrilleTex.dispose();
      contactShadowTex.dispose();
    },
  };
}

function buildStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm stone studio backdrop fading to #252525 at outer horizon
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.48, size * 0.05, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, '#8A837C');
  grad.addColorStop(0.36, '#756F69');
  grad.addColorStop(0.68, '#4E4A47');
  grad.addColorStop(0.92, '#2B2A29');
  grad.addColorStop(1, '#252525');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Ultra-subtle architectural slab grid lines in central studio area
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let i = step; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function buildConcretePadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#97918A';
  ctx.fillRect(0, 0, size, size);

  // Subtle concrete grain
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const shade = (i % 2 === 0 ? 255 : 40);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.035)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid
  ctx.strokeStyle = 'rgba(35, 35, 35, 0.16)';
  ctx.lineWidth = 2;
  const step = 128;
  for (let i = step; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function buildRackFrontTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2B2E33';
  ctx.fillRect(0, 0, w, h);

  // Outer metallic cabinet border
  ctx.strokeStyle = '#6A6E75';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Server blade bays
  for (let y = 24; y < h - 32; y += 30) {
    ctx.fillStyle = '#1D2024';
    ctx.fillRect(20, y, w - 40, 22);
    ctx.strokeStyle = '#3E434A';
    ctx.lineWidth = 1;
    ctx.strokeRect(20, y, w - 40, 22);

    // Ventilation perforations
    ctx.fillStyle = '#101215';
    for (let x = 28; x < w - 76; x += 10) {
      ctx.fillRect(x, y + 6, 5, 10);
    }

    // Status LEDs (amber/green/cyan)
    ctx.fillStyle = y % 60 === 24 ? '#65D6A0' : '#F4B65D';
    ctx.fillRect(w - 58, y + 8, 6, 6);
    ctx.fillStyle = '#6FB9E8';
    ctx.fillRect(w - 44, y + 8, 6, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function buildVentGrilleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#8C8882';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#2A2C30';
  for (let y = 18; y < size - 18; y += 14) {
    ctx.fillRect(22, y, size - 44, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(18, 16, 14, 0.56)');
  grad.addColorStop(0.55, 'rgba(18, 16, 14, 0.24)');
  grad.addColorStop(1, 'rgba(18, 16, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}
