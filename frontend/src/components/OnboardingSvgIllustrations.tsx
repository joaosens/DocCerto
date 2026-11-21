import React, { useId } from "react";

interface CnhOpticalScannerSvgProps {
  state: "idle" | "scanning" | "rejected" | "approved";
}

export function CnhOpticalScannerSvg({ state }: CnhOpticalScannerSvgProps) {
  const uid = useId().replace(/:/g, "");
  const blurId = `cnh-blur-${uid}`;
  const gridId = `cnh-grid-${uid}`;

  const isRejected = state === "rejected";
  const isApproved = state === "approved";
  const isScanning = state === "scanning";

  const accentStroke = isApproved
    ? "#10b981"
    : isRejected
      ? "#f43f5e"
      : isScanning
        ? "#f59e0b"
        : "#a1a1aa";

  const statusText = isApproved
    ? "NITIDEZ: 418 • VALIDADE OK"
    : isRejected
      ? "REJEITADO: BORRADA + VENCIDA"
      : isScanning
        ? "VARRENDO KERNEL LAPLACIANO..."
        : "AGUARDANDO ENVIO DA CNH";

  return (
    <svg
      viewBox="0 0 520 184"
      fill="none"
      role="img"
      aria-label="Ilustração do scanner óptico determinístico de CNH"
      className="h-auto w-full"
    >
      <defs>
        <pattern id={gridId} width="24" height="24" patternUnits="userSpaceOnUse">
          <path
            d="M 24 0 L 0 0 0 24"
            fill="none"
            stroke="#a1a1aa"
            strokeOpacity="0.1"
            strokeWidth="1"
          />
        </pattern>
        <filter id={blurId}>
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>

      <rect width="520" height="184" fill="#121214" />
      <rect width="520" height="184" fill={`url(#${gridId})`} />

      {/* Miras ópticas nos cantos */}
      <path
        d="M16 34V16H34M486 16H504V34M16 150V168H34M486 168H504V150"
        stroke={accentStroke}
        strokeWidth="2"
      />

      {/* Cartão CNH */}
      <g filter={isRejected ? `url(#${blurId})` : undefined} transform="translate(36 28)">
        <rect
          x="0"
          y="0"
          width="244"
          height="128"
          rx="4"
          fill="#18181b"
          stroke={accentStroke}
          strokeWidth="1.5"
        />
        <rect x="0" y="0" width="244" height="22" rx="4" fill="#1e1e22" />
        <text
          x="12"
          y="15"
          fill="#e4e4e7"
          fontFamily="monospace"
          fontSize="9"
          fontWeight="700"
          letterSpacing="1"
        >
          CNH DIGITAL // REP. FEDERATIVA
        </text>

        {/* Foto do titular */}
        <rect
          x="14"
          y="34"
          width="52"
          height="64"
          rx="2"
          fill="#27272a"
          stroke="#71717a"
          strokeOpacity="0.5"
        />
        <circle cx="40" cy="54" r="11" fill="#a1a1aa" fillOpacity="0.65" />
        <path
          d="M23 89C23 79.6 30.6 72 40 72C49.4 72 57 79.6 57 89"
          fill="#a1a1aa"
          fillOpacity="0.65"
        />

        {/* Campos simulados */}
        <rect x="78" y="36" width="132" height="8" rx="1" fill="#fafafa" fillOpacity="0.85" />
        <rect x="78" y="52" width="96" height="6" rx="1" fill="#a1a1aa" fillOpacity="0.7" />
        <rect x="78" y="66" width="144" height="6" rx="1" fill="#a1a1aa" fillOpacity="0.55" />

        {/* Data de validade destacada */}
        <rect
          x="78"
          y="82"
          width="144"
          height="24"
          rx="2"
          fill={isRejected ? "#4c0519" : isApproved ? "#064e3b" : "#121214"}
          stroke={isRejected ? "#f43f5e" : isApproved ? "#10b981" : "#71717a"}
          strokeOpacity="0.7"
        />
        <text
          x="86"
          y="97"
          fill={isRejected ? "#fecdd3" : isApproved ? "#a7f3d0" : "#e4e4e7"}
          fontFamily="monospace"
          fontSize="9.5"
          fontWeight="700"
        >
          {isApproved ? "VALIDADE: 14/05/2030" : "VALIDADE: 14/05/2021"}
        </text>
      </g>

      {/* Painel direito de telemetria óptica */}
      <g transform="translate(302 28)">
        <rect
          x="0"
          y="0"
          width="182"
          height="128"
          rx="4"
          fill="#18181b"
          stroke="#71717a"
          strokeOpacity="0.45"
        />
        <text x="14" y="22" fill="#a1a1aa" fontFamily="monospace" fontSize="9.5" fontWeight="700">
          TELEMETRIA LAPLACIANA
        </text>
        <line x1="14" y1="30" x2="168" y2="30" stroke="#71717a" strokeOpacity="0.3" />

        <text x="14" y="50" fill="#a1a1aa" fontFamily="monospace" fontSize="9">
          FOCO (MIN. 85.0)
        </text>
        <text
          x="14"
          y="68"
          fill={isApproved ? "#34d399" : isRejected ? "#fda4af" : "#fafafa"}
          fontFamily="monospace"
          fontSize="16"
          fontWeight="700"
        >
          {isApproved ? "418.2 OK" : isRejected ? "18.4 FAIL" : "--.--"}
        </text>

        <text x="14" y="90" fill="#a1a1aa" fontFamily="monospace" fontSize="9">
          STATUS DETERMINÍSTICO
        </text>
        <rect
          x="14"
          y="98"
          width="154"
          height="20"
          rx="2"
          fill={isApproved ? "#064e3b" : isRejected ? "#4c0519" : "#121214"}
          stroke={accentStroke}
          strokeOpacity="0.7"
        />
        <text
          x="21"
          y="111"
          fill={isApproved ? "#d1fae5" : isRejected ? "#ffe4e6" : "#e4e4e7"}
          fontFamily="monospace"
          fontSize="8.2"
          fontWeight="700"
        >
          {statusText}
        </text>
      </g>
    </svg>
  );
}

export function OpticalQualityIllustrationSvg() {
  const uid = useId().replace(/:/g, "");
  const gridId = `opt-grid-${uid}`;

  return (
    <svg
      viewBox="0 0 400 180"
      fill="none"
      role="img"
      aria-label="Ilustração de inspeção óptica com kernel Laplaciano 3x3 e luminância"
      className="h-auto w-full"
    >
      <defs>
        <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M 20 0 L 0 0 0 20"
            fill="none"
            stroke="#a1a1aa"
            strokeOpacity="0.08"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      <rect width="400" height="180" fill="#121214" />
      <rect width="400" height="180" fill={`url(#${gridId})`} />

      {/* Matriz Kernel Laplaciana 3x3 */}
      <g transform="translate(22 24)">
        <rect
          x="0"
          y="0"
          width="136"
          height="132"
          rx="4"
          fill="#18181b"
          stroke="#71717a"
          strokeOpacity="0.45"
        />
        <text x="12" y="20" fill="#a1a1aa" fontFamily="monospace" fontSize="9.5" fontWeight="700">
          KERNEL 3x3 // CANVAS
        </text>
        {[0, 1, 2].map((row) =>
          [0, 1, 2].map((col) => {
            const values = [
              ["0", "1", "0"],
              ["1", "-4", "1"],
              ["0", "1", "0"],
            ];
            const isCenter = row === 1 && col === 1;
            return (
              <g key={`${row}-${col}`} transform={`translate(${16 + col * 36} ${32 + row * 30})`}>
                <rect
                  width="30"
                  height="24"
                  rx="2"
                  fill={isCenter ? "#064e3b" : "#121214"}
                  stroke={isCenter ? "#10b981" : "#71717a"}
                  strokeOpacity={isCenter ? "0.85" : "0.45"}
                />
                <text
                  x="15"
                  y="16"
                  textAnchor="middle"
                  fill={isCenter ? "#d1fae5" : "#e4e4e7"}
                  fontFamily="monospace"
                  fontSize="11"
                  fontWeight="700"
                >
                  {values[row][col]}
                </text>
              </g>
            );
          })
        )}
      </g>

      {/* Histograma de Luminância + Score */}
      <g transform="translate(174 24)">
        <rect
          x="0"
          y="0"
          width="204"
          height="132"
          rx="4"
          fill="#18181b"
          stroke="#71717a"
          strokeOpacity="0.45"
        />
        <text x="14" y="20" fill="#a1a1aa" fontFamily="monospace" fontSize="9.5" fontWeight="700">
          LUMINÂNCIA BT.601 + NITIDEZ
        </text>
        {[24, 38, 52, 68, 76, 60, 44, 28].map((h, i) => (
          <rect
            key={i}
            x={16 + i * 22}
            y={94 - h}
            width="14"
            height={h}
            rx="1"
            fill={i >= 2 && i <= 5 ? "#10b981" : "#71717a"}
            fillOpacity={i >= 2 && i <= 5 ? "0.85" : "0.5"}
          />
        ))}
        <rect x="14" y="102" width="176" height="20" rx="2" fill="#121214" stroke="#10b981" strokeOpacity="0.6" />
        <text x="22" y="115" fill="#d1fae5" fontFamily="monospace" fontSize="9" fontWeight="700">
          TEMPO DE INSPEÇÃO: &lt; 180 MS
        </text>
      </g>
    </svg>
  );
}

export function MultiTenantVaultSvg() {
  const uid = useId().replace(/:/g, "");
  const gridId = `vault-grid-${uid}`;

  return (
    <svg
      viewBox="0 0 400 180"
      fill="none"
      role="img"
      aria-label="Ilustração de isolamento multi-tenant com cadeado criptográfico SHA-256"
      className="h-auto w-full"
    >
      <defs>
        <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M 20 0 L 0 0 0 20"
            fill="none"
            stroke="#a1a1aa"
            strokeOpacity="0.08"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      <rect width="400" height="180" fill="#121214" />
      <rect width="400" height="180" fill={`url(#${gridId})`} />

      {/* Tenant A */}
      <g transform="translate(22 28)">
        <rect
          x="0"
          y="0"
          width="150"
          height="124"
          rx="4"
          fill="#18181b"
          stroke="#10b981"
          strokeOpacity="0.55"
        />
        <text x="14" y="22" fill="#34d399" fontFamily="monospace" fontSize="10" fontWeight="700">
          TENANT #01
        </text>
        <text x="14" y="38" fill="#e4e4e7" fontFamily="monospace" fontSize="9">
          EXATA CONTABIL &amp; DP
        </text>
        <rect x="14" y="52" width="122" height="22" rx="2" fill="#121214" stroke="#71717a" strokeOpacity="0.4" />
        <text x="22" y="66" fill="#a1a1aa" fontFamily="monospace" fontSize="8.5">
          JWT tenant_id = 1
        </text>
        <rect x="14" y="84" width="122" height="26" rx="2" fill="#064e3b" stroke="#10b981" strokeOpacity="0.6" />
        <text x="22" y="100" fill="#d1fae5" fontFamily="monospace" fontSize="8.5" fontWeight="700">
          LGPD: 30 DIAS AUTO
        </text>
      </g>

      {/* Cadeado Central de Barreira */}
      <g transform="translate(180 60)">
        <rect x="0" y="22" width="40" height="32" rx="3" fill="#fafafa" />
        <path
          d="M9 22V14C9 7.925 13.925 3 20 3C26.075 3 31 7.925 31 14V22"
          stroke="#fafafa"
          strokeWidth="3.5"
        />
        <circle cx="20" cy="37" r="3.5" fill="#121214" />
        <text x="20" y="70" textAnchor="middle" fill="#a1a1aa" fontFamily="monospace" fontSize="8.5" fontWeight="700">
          ISOLADO
        </text>
      </g>

      {/* Tenant B */}
      <g transform="translate(228 28)">
        <rect
          x="0"
          y="0"
          width="150"
          height="124"
          rx="4"
          fill="#18181b"
          stroke="#71717a"
          strokeOpacity="0.55"
        />
        <text x="14" y="22" fill="#e4e4e7" fontFamily="monospace" fontSize="10" fontWeight="700">
          TENANT #02
        </text>
        <text x="14" y="38" fill="#a1a1aa" fontFamily="monospace" fontSize="9">
          HORIZONTE IMÓVEIS
        </text>
        <rect x="14" y="52" width="122" height="22" rx="2" fill="#121214" stroke="#71717a" strokeOpacity="0.4" />
        <text x="22" y="66" fill="#a1a1aa" fontFamily="monospace" fontSize="8.5">
          JWT tenant_id = 2
        </text>
        <rect x="14" y="84" width="122" height="26" rx="2" fill="#1e1e22" stroke="#71717a" strokeOpacity="0.55" />
        <text x="22" y="100" fill="#e4e4e7" fontFamily="monospace" fontSize="8.5" fontWeight="700">
          SHA-256 PRESERVADO
        </text>
      </g>
    </svg>
  );
}

export function StandardizedDossierFolderSvg() {
  const uid = useId().replace(/:/g, "");
  const gridId = `folder-grid-${uid}`;

  return (
    <svg
      viewBox="0 0 400 180"
      fill="none"
      role="img"
      aria-label="Ilustração de dossiê padronizado em pastas com certificado SHA-256"
      className="h-auto w-full"
    >
      <defs>
        <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M 20 0 L 0 0 0 20"
            fill="none"
            stroke="#a1a1aa"
            strokeOpacity="0.08"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      <rect width="400" height="180" fill="#121214" />
      <rect width="400" height="180" fill={`url(#${gridId})`} />

      {/* Pasta Principal */}
      <g transform="translate(26 22)">
        <path
          d="M0 5C0 2.239 2.239 0 5 0H108L124 14H343C345.761 14 348 16.239 348 19V132C348 134.761 345.761 137 343 137H5C2.239 137 0 134.761 0 132V5Z"
          fill="#18181b"
          stroke="#71717a"
          strokeOpacity="0.55"
        />
        <text x="16" y="34" fill="#fafafa" fontFamily="monospace" fontSize="10" fontWeight="700">
          DOSSIE_COL-2026-0042.ZIP
        </text>

        {/* Itens Padronizados */}
        <rect x="16" y="46" width="316" height="24" rx="2" fill="#121214" stroke="#10b981" strokeOpacity="0.6" />
        <text x="26" y="61" fill="#d1fae5" fontFamily="monospace" fontSize="9.5" fontWeight="700">
          00_CERTIFICADO_CONFORMIDADE.pdf
        </text>

        <rect x="16" y="76" width="316" height="22" rx="2" fill="#1e1e22" stroke="#71717a" strokeOpacity="0.4" />
        <text x="26" y="90" fill="#e4e4e7" fontFamily="monospace" fontSize="9">
          01_DOC_IDENTIDADE_52998224725.jpg
        </text>

        <rect x="16" y="104" width="316" height="22" rx="2" fill="#1e1e22" stroke="#71717a" strokeOpacity="0.4" />
        <text x="26" y="118" fill="#e4e4e7" fontFamily="monospace" fontSize="9">
          02_COMP_ENDERECO_52998224725.pdf
        </text>
      </g>
    </svg>
  );
}
