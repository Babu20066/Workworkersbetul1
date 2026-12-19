/**
 * Client-side 3:4 Passport Photo Auto-Framer & Face Validator
 *
 * Uses native browser `FaceDetector` API when available, backed by a deterministic
 * multi-signal portrait analysis (resolution, lighting balance, sharpness/edge energy,
 * YCbCr skin-tone cluster in upper-center portrait ellipse, eye-band contrast, and
 * left-right facial symmetry) so blank photos, documents, walls, or non-face pictures
 * are rejected instantly on-device with zero external API keys.
 */

export interface PassportFaceValidationResult {
  valid: boolean;
  reason?: string;
  passportDataUrl?: string;
  passportFile?: File;
  width?: number;
  height?: number;
  sizeBytes?: number;
  confidenceLabel?: string;
  usedNativeFaceDetector?: boolean;
}

interface NativeDetectedFace {
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface NativeFaceDetectorCtor {
  new (options?: { fastMode?: boolean; maxDetectedFaces?: number }): {
    detect: (source: ImageBitmapSource) => Promise<NativeDetectedFace[]>;
  };
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo file.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function isLikelySkinYCbCr(r: number, g: number, b: number): boolean {
  // Broad skin-tone range across diverse South Asian & global skin tones in YCbCr space
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return y > 42 && y < 245 && cb >= 74 && cb <= 132 && cr >= 131 && cr <= 178;
}

const MAX_SHEET_SAFE_DATAURL_CHARS = 44000;

export function dataUrlToJpegFile(dataUrl: string, fileName = 'passport_dp.jpg'): File {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new File([bytes], fileName, { type: 'image/jpeg', lastModified: Date.now() });
}

function compressPassportCanvas(
  canvas: HTMLCanvasElement,
  maxBytes = 32 * 1024,
  maxChars = MAX_SHEET_SAFE_DATAURL_CHARS
): { dataUrl: string; sizeBytes: number; width: number; height: number } {
  const qualities = [0.84, 0.74, 0.64, 0.54, 0.44, 0.36];
  let curW = canvas.width;
  let curH = canvas.height;

  const workCanvas = document.createElement('canvas');
  const workCtx = workCanvas.getContext('2d');
  let bestDataUrl = '';
  let bestBytes = Infinity;
  let bestW = curW;
  let bestH = curH;

  for (let pass = 0; pass < 5; pass += 1) {
    workCanvas.width = curW;
    workCanvas.height = curH;
    if (workCtx) {
      workCtx.fillStyle = '#f8fafc';
      workCtx.fillRect(0, 0, curW, curH);
      workCtx.imageSmoothingEnabled = true;
      workCtx.imageSmoothingQuality = 'high';
      workCtx.drawImage(canvas, 0, 0, curW, curH);
    }
    const source = workCtx ? workCanvas : canvas;

    for (const q of qualities) {
      const candidate = source.toDataURL('image/jpeg', q);
      const sizeBytes = Math.round(((candidate.length - (candidate.indexOf(',') + 1)) * 3) / 4);
      if (candidate.length < bestDataUrl.length || !bestDataUrl) {
        bestDataUrl = candidate;
        bestBytes = sizeBytes;
        bestW = curW;
        bestH = curH;
      }
      if (candidate.length <= maxChars && sizeBytes <= maxBytes) {
        return { dataUrl: candidate, sizeBytes, width: curW, height: curH };
      }
    }

    const nextW = Math.max(210, Math.round(curW * 0.84));
    const nextH = Math.max(280, Math.round(curH * 0.84));
    if (nextW === curW && nextH === curH) break;
    curW = nextW;
    curH = nextH;
  }

  return { dataUrl: bestDataUrl, sizeBytes: bestBytes, width: bestW, height: bestH };
}

/**
 * Validates that the uploaded photo contains a clear human face suitable for a
 * 3:4 passport-size profile photo, crops it cleanly to 360x480 (3:4), and compresses
 * it under ~48 KB for instant Sheets/Drive storage.
 */
export async function validateAndCropPassportFace(
  file: File
): Promise<PassportFaceValidationResult> {
  if (!file.type.startsWith('image/')) {
    return { valid: false, reason: 'Please select a valid photo (JPG, PNG, or WebP).' };
  }
  if (file.size > 12 * 1024 * 1024) {
    return { valid: false, reason: 'Photo is too large (max 12 MB). Please choose a smaller photo.' };
  }

  let img: HTMLImageElement;
  try {
    img = await loadImageElement(file);
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : 'Unable to load image.',
    };
  }

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (natW < 180 || natH < 180) {
    return {
      valid: false,
      reason: 'Photo resolution is too low. Please upload or capture a clearer portrait (min 180×180 px).',
    };
  }

  // Draw full image onto an analysis canvas (max 640px wide) for face detection
  const analysisScale = Math.min(1, 640 / Math.max(natW, natH));
  const aW = Math.max(160, Math.round(natW * analysisScale));
  const aH = Math.max(160, Math.round(natH * analysisScale));
  const analysisCanvas = document.createElement('canvas');
  analysisCanvas.width = aW;
  analysisCanvas.height = aH;
  const aCtx = analysisCanvas.getContext('2d', { willReadFrequently: true });
  if (!aCtx) {
    return { valid: false, reason: 'Browser canvas unavailable. Please try another browser.' };
  }
  aCtx.drawImage(img, 0, 0, aW, aH);

  // Step 1: Try native browser FaceDetector API when available (Chrome / Android WebView)
  let detectedBox: { x: number; y: number; width: number; height: number } | null = null;
  let usedNativeFaceDetector = false;

  const FaceDetectorApi = (window as unknown as { FaceDetector?: NativeFaceDetectorCtor })
    .FaceDetector;

  if (typeof FaceDetectorApi === 'function') {
    try {
      const detector = new FaceDetectorApi({ fastMode: true, maxDetectedFaces: 3 });
      const faces = await detector.detect(analysisCanvas);
      usedNativeFaceDetector = true;
      if (faces.length === 0) {
        return {
          valid: false,
          reason:
            'No clear face detected. Please upload a front-facing passport photo in good lighting with your face clearly visible.',
        };
      }
      if (faces.length > 1) {
        return {
          valid: false,
          reason:
            'Multiple faces detected. Passport profile photo must contain only your own single face.',
        };
      }
      const box = faces[0].boundingBox;
      const faceAreaRatio = (box.width * box.height) / (aW * aH);
      if (faceAreaRatio < 0.035) {
        return {
          valid: false,
          reason:
            'Your face appears too far away. Please move closer so your head and shoulders fill the passport frame.',
        };
      }
      detectedBox = {
        x: box.x / analysisScale,
        y: box.y / analysisScale,
        width: box.width / analysisScale,
        height: box.height / analysisScale,
      };
    } catch {
      usedNativeFaceDetector = false;
    }
  }

  // Step 2: Determine 3:4 passport crop box (either centered around detected face or smart upper-center crop)
  let cropW: number;
  let cropH: number;
  let cropX: number;
  let cropY: number;

  if (detectedBox) {
    // Frame nicely for passport style: face height ~45% of 3:4 frame height
    cropH = Math.min(natH, Math.max(detectedBox.height * 2.25, detectedBox.width * 2.4));
    cropW = cropH * 0.75;
    if (cropW > natW) {
      cropW = natW;
      cropH = Math.min(natH, cropW / 0.75);
    }
    const faceCx = detectedBox.x + detectedBox.width / 2;
    const faceCy = detectedBox.y + detectedBox.height * 0.48;
    cropX = Math.max(0, Math.min(natW - cropW, faceCx - cropW / 2));
    cropY = Math.max(0, Math.min(natH - cropH, faceCy - cropH * 0.42));
  } else {
    // Smart upper-center 3:4 passport crop
    if (natW / natH > 0.75) {
      cropH = natH;
      cropW = cropH * 0.75;
      cropX = (natW - cropW) / 2;
      cropY = 0;
    } else {
      cropW = natW;
      cropH = cropW / 0.75;
      cropX = 0;
      cropY = Math.max(0, (natH - cropH) * 0.22);
    }
  }

  // Render crisp 3:4 Passport Canvas (360 x 480)
  const outW = 360;
  const outH = 480;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!outCtx) {
    return { valid: false, reason: 'Unable to prepare passport canvas.' };
  }
  outCtx.fillStyle = '#f8fafc';
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

  // Step 3: Multi-signal Portrait & Quality Analysis on the 3:4 frame (brightness, clarity, skin cluster, eye-band contrast, symmetry)
  const sampleW = 120;
  const sampleH = 160;
  const sCanvas = document.createElement('canvas');
  sCanvas.width = sampleW;
  sCanvas.height = sampleH;
  const sCtx = sCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) {
    return { valid: false, reason: 'Unable to validate image quality.' };
  }
  sCtx.drawImage(outCanvas, 0, 0, sampleW, sampleH);
  const { data } = sCtx.getImageData(0, 0, sampleW, sampleH);

  let totalLuma = 0;
  let totalPixels = 0;
  let faceRegionPixels = 0;
  let faceSkinPixels = 0;
  let outerPixels = 0;
  let outerSkinPixels = 0;
  let edgeEnergy = 0;
  let eyeBandDarkness = 0;
  let eyeBandCount = 0;
  let cheekBrightness = 0;
  let cheekCount = 0;
  let symmetryDiffSum = 0;
  let symmetryPairs = 0;

  const getLuma = (x: number, y: number): number => {
    const idx = (y * sampleW + x) * 4;
    return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  };

  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = (y * sampleW + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      totalLuma += luma;
      totalPixels++;

      // Face ellipse centered in passport frame: cx=0.5, cy=0.41, rx=0.28, ry=0.25
      const dx = (x / sampleW - 0.5) / 0.28;
      const dy = (y / sampleH - 0.41) / 0.25;
      const inFaceEllipse = dx * dx + dy * dy <= 1.0;

      const skin = isLikelySkinYCbCr(r, g, b);
      if (inFaceEllipse) {
        faceRegionPixels++;
        if (skin) faceSkinPixels++;

        // Local gradient for sharpness/detail inside face region
        const gx = Math.abs(getLuma(x + 1, y) - getLuma(x - 1, y));
        const gy = Math.abs(getLuma(x, y + 1) - getLuma(x, y - 1));
        edgeEnergy += gx + gy;

        // Horizontal symmetry check within face ellipse
        if (x < sampleW / 2) {
          const mirrorX = sampleW - 1 - x;
          symmetryDiffSum += Math.abs(luma - getLuma(mirrorX, y));
          symmetryPairs++;
        }

        // Eye/brow contrast band vs cheek band
        const ny = y / sampleH;
        const nx = x / sampleW;
        if (nx > 0.3 && nx < 0.7) {
          if (ny >= 0.31 && ny <= 0.42) {
            eyeBandDarkness += luma;
            eyeBandCount++;
          } else if (ny >= 0.44 && ny <= 0.54) {
            cheekBrightness += luma;
            cheekCount++;
          }
        }
      } else if (y < sampleH * 0.25 || x < sampleW * 0.14 || x > sampleW * 0.86) {
        outerPixels++;
        if (skin) outerSkinPixels++;
      }
    }
  }

  const avgLuma = totalLuma / Math.max(1, totalPixels);
  if (avgLuma < 34) {
    return {
      valid: false,
      reason: 'Photo is too dark. Please capture your passport photo in brighter lighting.',
    };
  }
  if (avgLuma > 242) {
    return {
      valid: false,
      reason: 'Photo is overexposed or blank white. Please take a clear face portrait.',
    };
  }

  const avgEdge = edgeEnergy / Math.max(1, faceRegionPixels);
  if (avgEdge < 6.5) {
    return {
      valid: false,
      reason: 'Photo looks blurry or blank. Hold steady and capture a sharp front-facing photo.',
    };
  }

  // If native FaceDetector did NOT run, enforce heuristic portrait face checks
  if (!usedNativeFaceDetector) {
    const faceSkinRatio = faceSkinPixels / Math.max(1, faceRegionPixels);
    const outerSkinRatio = outerSkinPixels / Math.max(1, outerPixels);
    const avgSymDiff = symmetryDiffSum / Math.max(1, symmetryPairs);
    const eyeAvg = eyeBandDarkness / Math.max(1, eyeBandCount);
    const cheekAvg = cheekBrightness / Math.max(1, cheekCount);
    const hasFacialContrast = Math.abs(cheekAvg - eyeAvg) >= 1.2 || avgEdge >= 12;

    if (faceSkinRatio < 0.14) {
      return {
        valid: false,
        reason:
          'No clear human face detected in the passport guide. Please upload a clear front-facing portrait photo (avoid documents, logos, or scenery).',
      };
    }

    // Reject uniform solid color / flat document / wall where outer border matches inner skin ratio closely and lacks symmetry/structure
    if (faceSkinRatio > 0.94 && outerSkinRatio > 0.82 && avgEdge < 12) {
      return {
        valid: false,
        reason:
          'Image looks like a flat surface or close-up without facial features. Please step back slightly and face the camera.',
      };
    }

    if (avgSymDiff > 72 || !hasFacialContrast) {
      return {
        valid: false,
        reason:
          'Please look straight at the camera with your face centered inside the 3:4 passport frame.',
      };
    }
  }

  const compressed = compressPassportCanvas(outCanvas, 32 * 1024, MAX_SHEET_SAFE_DATAURL_CHARS);
  const passportFile = dataUrlToJpegFile(compressed.dataUrl, 'passport_dp.jpg');

  return {
    valid: true,
    passportDataUrl: compressed.dataUrl,
    passportFile,
    width: compressed.width,
    height: compressed.height,
    sizeBytes: compressed.sizeBytes,
    confidenceLabel: usedNativeFaceDetector
      ? 'Face Verified · 3:4 Passport'
      : 'Portrait Verified · 3:4 Passport',
    usedNativeFaceDetector,
  };
}
