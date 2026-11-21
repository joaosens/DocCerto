export interface ClientPrevalidationRule {
  allowed_formats: "IMAGE_ONLY" | "PDF_ONLY" | "PDF_OR_IMAGE" | string;
  min_sharpness_score: number;
}

export interface ClientPrevalidationResult {
  passed: boolean;
  rejection_code: string;
  message_ptbr: string;
  duration_ms: number;
  metrics: Record<string, number | string | boolean>;
}

const MIN_SHORT_SIDE_PX = 600;
const MIN_LONG_SIDE_PX = 800;
const ANALYSIS_MAX_SIDE_PX = 1000;
const MIN_BRIGHTNESS = 45;
const MAX_BRIGHTNESS = 242;

function hasMagic(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((val, idx) => bytes[idx] === val);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Falha ao decodificar imagem no navegador."));
    };
    img.src = objectUrl;
  });
}

export async function prevalidateFileInBrowser(
  file: File,
  rule: ClientPrevalidationRule
): Promise<ClientPrevalidationResult> {
  const startedAt = performance.now();
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.length === 0) {
    return {
      passed: false,
      rejection_code: "INVALID_FILE_SIGNATURE",
      message_ptbr: "Arquivo vazio (0 bytes). Selecione um documento válido.",
      duration_ms: Math.round(performance.now() - startedAt),
      metrics: { size_bytes: 0 },
    };
  }

  const isJpeg = hasMagic(bytes, [0xff, 0xd8, 0xff]);
  const isPng = hasMagic(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isPdf = hasMagic(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-

  if (!isJpeg && !isPng && !isPdf) {
    return {
      passed: false,
      rejection_code: "INVALID_FILE_SIGNATURE",
      message_ptbr:
        "Assinatura de arquivo inválida. Envie uma foto JPG/PNG real ou um documento PDF válido.",
      duration_ms: Math.round(performance.now() - startedAt),
      metrics: { magic_valid: false, size_bytes: bytes.length },
    };
  }

  if (rule.allowed_formats === "IMAGE_ONLY" && isPdf) {
    return {
      passed: false,
      rejection_code: "INVALID_FILE_SIGNATURE",
      message_ptbr:
        "Este item exige foto ou imagem (JPG/PNG). Arquivos PDF não são aceitos aqui.",
      duration_ms: Math.round(performance.now() - startedAt),
      metrics: { allowed_formats: rule.allowed_formats, detected: "PDF" },
    };
  }

  if (rule.allowed_formats === "PDF_ONLY" && !isPdf) {
    return {
      passed: false,
      rejection_code: "INVALID_FILE_SIGNATURE",
      message_ptbr:
        "Este item exige arquivo PDF digital original. Fotos JPG/PNG não são aceitas aqui.",
      duration_ms: Math.round(performance.now() - startedAt),
      metrics: { allowed_formats: rule.allowed_formats, detected: "IMAGE" },
    };
  }

  if (isPdf) {
    const decoder = new TextDecoder("latin1");
    const head = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 65536)));
    const tailStart = Math.max(0, bytes.length - 65536);
    const tail = decoder.decode(bytes.subarray(tailStart));
    const hasEncrypt = /\/Encrypt\b/.test(head) || /\/Encrypt\b/.test(tail);
    const durationMs = Math.round(performance.now() - startedAt);

    if (hasEncrypt) {
      return {
        passed: false,
        rejection_code: "PDF_PASSWORD_PROTECTED",
        message_ptbr:
          "Detectamos que este PDF está protegido por senha. Exporte a versão aberta ou desbloqueada antes de enviar.",
        duration_ms: durationMs,
        metrics: { is_encrypted: true, duration_ms: durationMs },
      };
    }

    return {
      passed: true,
      rejection_code: "OK",
      message_ptbr: "Estrutura inicial do PDF conferida no navegador.",
      duration_ms: durationMs,
      metrics: { is_pdf: true, size_bytes: bytes.length, duration_ms: durationMs },
    };
  }

  // Inspeção óptica HTML5 <canvas> para JPG / PNG
  let img: HTMLImageElement;
  try {
    img = await loadImageFromFile(file);
  } catch {
    return {
      passed: false,
      rejection_code: "INVALID_FILE_SIGNATURE",
      message_ptbr: "Não foi possível ler a imagem no navegador. Tente outra foto JPG ou PNG.",
      duration_ms: Math.round(performance.now() - startedAt),
      metrics: { magic_valid: false },
    };
  }

  const width = img.naturalWidth;
  const height = img.naturalHeight;
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);

  if (shortSide < MIN_SHORT_SIDE_PX || longSide < MIN_LONG_SIDE_PX) {
    const durationMs = Math.round(performance.now() - startedAt);
    return {
      passed: false,
      rejection_code: "LOW_RESOLUTION",
      message_ptbr: `Resolução muito baixa (${width}x${height} px). Envie uma foto com pelo menos ${MIN_LONG_SIDE_PX}x${MIN_SHORT_SIDE_PX} px.`,
      duration_ms: durationMs,
      metrics: { width, height, duration_ms: durationMs },
    };
  }

  let targetW = width;
  let targetH = height;
  if (longSide > ANALYSIS_MAX_SIDE_PX) {
    const scale = ANALYSIS_MAX_SIDE_PX / longSide;
    targetW = Math.max(3, Math.round(width * scale));
    targetH = Math.max(3, Math.round(height * scale));
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      passed: true,
      rejection_code: "OK",
      message_ptbr: "Enviando para validação completa no servidor.",
      duration_ms: Math.round(performance.now() - startedAt),
      metrics: { width, height },
    };
  }

  ctx.drawImage(img, 0, 0, targetW, targetH);
  const rgba = ctx.getImageData(0, 0, targetW, targetH).data;
  const pixelCount = targetW * targetH;
  const luminance = new Float64Array(pixelCount);

  let sumY = 0;
  for (let i = 0, p = 0; p < pixelCount; i += 4, p += 1) {
    const y = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    luminance[p] = y;
    sumY += y;
  }
  const brightnessScore = sumY / pixelCount;

  // Variância do Laplaciano 2D 3x3 nos pixels internos
  const innerCount = (targetW - 2) * (targetH - 2);
  let sumL = 0;
  let sumL2 = 0;
  for (let row = 1; row < targetH - 1; row += 1) {
    const rowOffset = row * targetW;
    for (let col = 1; col < targetW - 1; col += 1) {
      const idx = rowOffset + col;
      const lap =
        luminance[idx - targetW] +
        luminance[idx + targetW] +
        luminance[idx - 1] +
        luminance[idx + 1] -
        4 * luminance[idx];
      sumL += lap;
      sumL2 += lap * lap;
    }
  }
  const meanL = sumL / innerCount;
  const sharpnessScore = Math.max(0, sumL2 / innerCount - meanL * meanL);
  const durationMs = Math.round(performance.now() - startedAt);

  const metrics: Record<string, number> = {
    width,
    height,
    brightness_score: Number(brightnessScore.toFixed(2)),
    sharpness_score: Number(sharpnessScore.toFixed(2)),
    min_sharpness_score: rule.min_sharpness_score,
    duration_ms: durationMs,
  };

  if (brightnessScore < MIN_BRIGHTNESS) {
    return {
      passed: false,
      rejection_code: "IMAGE_TOO_DARK",
      message_ptbr: `Imagem muito escura (luminosidade ${Math.round(brightnessScore)}/255, mínimo ${MIN_BRIGHTNESS}) — acenda a luz do ambiente e fotografe sem sombras.`,
      duration_ms: durationMs,
      metrics,
    };
  }

  if (brightnessScore > MAX_BRIGHTNESS) {
    return {
      passed: false,
      rejection_code: "IMAGE_OVEREXPOSED",
      message_ptbr: `Imagem estourada ou em branco (luminosidade ${Math.round(brightnessScore)}/255) — evite usar flash direto sobre plástico.`,
      duration_ms: durationMs,
      metrics,
    };
  }

  if (sharpnessScore < rule.min_sharpness_score) {
    return {
      passed: false,
      rejection_code: "IMAGE_BLURRY",
      message_ptbr: `Foto sem foco suficiente (nitidez ${sharpnessScore.toFixed(1)} abaixo do mínimo ${rule.min_sharpness_score}) — apoie o documento em local iluminado e tente novamente.`,
      duration_ms: durationMs,
      metrics,
    };
  }

  return {
    passed: true,
    rejection_code: "OK",
    message_ptbr: `Pré-leitura óptica aprovada em ${durationMs} ms (nitidez ${Math.round(sharpnessScore)}).`,
    duration_ms: durationMs,
    metrics,
  };
}
