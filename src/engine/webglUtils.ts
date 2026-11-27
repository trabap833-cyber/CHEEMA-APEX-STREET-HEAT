import * as THREE from 'three';

let cachedSoftwareGl: boolean | null = null;

export function isSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

export function afterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void
): void {
  const gl = renderer.getContext() as WebGL2RenderingContext | null;
  if (!gl || typeof gl.fenceSync !== 'function') {
    registerTimer(window.setTimeout(cb, 80));
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
    if (state === gl.UNSIGNALED) {
      registerTimer(window.setTimeout(poll, 5));
    } else {
      if (sync) gl.deleteSync(sync);
      registerTimer(window.setTimeout(cb, 80));
    }
  };
  registerTimer(window.setTimeout(poll, 5));
}

export function createAsphaltTexture(
  roadColor: string,
  wet: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = roadColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  // Wet tire-track sheen bands
  if (wet) {
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0.15, 'rgba(255,255,255,0.0)');
    grad.addColorStop(0.28, 'rgba(180,215,255,0.06)');
    grad.addColorStop(0.42, 'rgba(255,255,255,0.0)');
    grad.addColorStop(0.58, 'rgba(255,255,255,0.0)');
    grad.addColorStop(0.72, 'rgba(180,215,255,0.06)');
    grad.addColorStop(0.85, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Outer solid white edge lines
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.fillRect(16, 0, 8, 512);
  ctx.fillRect(488, 0, 8, 512);

  // Dashed center lane divider
  ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.fillRect(253, 28, 6, 180);
  ctx.fillRect(253, 284, 6, 180);

  // Subtle shoulder lane dashes
  ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
  ctx.fillRect(136, 40, 4, 140);
  ctx.fillRect(136, 300, 4, 140);
  ctx.fillRect(372, 40, 4, 140);
  ctx.fillRect(372, 300, 4, 140);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 8, 64, 128, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createCarbonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? '#1d222b' : '#14171f';
      ctx.fillRect(x, y, 7, 4);
      ctx.fillStyle = '#0c0e12';
      ctx.fillRect(x + 2, y + 4, 6, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the high-contrast 100m trackside billboard texture for ABDULLAH CHEEMA.
 * Loads /images/abdullah-cheema.jpg asynchronously (easily swappable in public/images/)
 * and renders a crisp typographic fallback portrait immediately so there is zero frame hitch.
 */
export function createAbdullahBillboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const drawBillboard = (portraitImg?: HTMLImageElement) => {
    // Deep carbon backdrop
    const bg = ctx.createLinearGradient(0, 0, 1024, 512);
    bg.addColorStop(0, '#090b10');
    bg.addColorStop(0.65, '#131823');
    bg.addColorStop(1, '#1e1b18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle diagonal motorsport stripe
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(370, 0);
    ctx.lineTo(410, 0);
    ctx.lineTo(330, 512);
    ctx.lineTo(290, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(418, 0);
    ctx.lineTo(436, 0);
    ctx.lineTo(356, 512);
    ctx.lineTo(338, 512);
    ctx.closePath();
    ctx.fill();

    // Portrait frame on left side
    ctx.save();
    ctx.fillStyle = '#181c24';
    ctx.fillRect(28, 28, 300, 456);
    if (portraitImg && portraitImg.complete && portraitImg.naturalWidth > 0) {
      // Cover crop portrait inside 300x456 frame
      const targetW = 300;
      const targetH = 456;
      const imgAspect = portraitImg.naturalWidth / portraitImg.naturalHeight;
      const boxAspect = targetW / targetH;
      let sx = 0, sy = 0, sw = portraitImg.naturalWidth, sh = portraitImg.naturalHeight;
      if (imgAspect > boxAspect) {
        sw = sh * boxAspect;
        sx = (portraitImg.naturalWidth - sw) * 0.5;
      } else {
        sh = sw / boxAspect;
        sy = 0; // Keep head/face framed at top
      }
      ctx.drawImage(portraitImg, sx, sy, sw, sh, 28, 28, targetW, targetH);
    } else {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(178, 190, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 74px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('AC', 178, 215);
    }
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, 300, 456);
    ctx.restore();

    // Right side bold branding typography
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f59e0b';
    ctx.font = '700 28px "Chakra Petch", sans-serif';
    ctx.fillText('CHEEMA APEX · STREET HEAT', 450, 118);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 76px "Chakra Petch", sans-serif';
    ctx.fillText('ABDULLAH', 450, 224);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 84px "Chakra Petch", sans-serif';
    ctx.fillText('CHEEMA', 450, 316);

    // Subtle footer rule
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(450, 352, 520, 3);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('STREET & TOUGE CHAMPIONSHIP · 100M SECTOR', 450, 405);

    // Outer frame border
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 1014, 502);
  };

  drawBillboard();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy, 8);
  texture.needsUpdate = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    drawBillboard(img);
    texture.needsUpdate = true;
  };
  img.src = '/assets/aistudio/file_00000000086882089177811289b678e4_dbb0fcd3.png';

  return texture;
}
