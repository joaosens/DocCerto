export function onlyDigits(value: string): string {
  return (value || "").replace(/\D/g, "");
}

function mod11Digit(numbers: number[], weights: number[]): number {
  const sum = numbers.reduce((acc, num, idx) => acc + num * weights[idx], 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function validateCpf(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  const nums = digits.split("").map((ch) => Number(ch));
  const d1 = mod11Digit(nums.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (nums[9] !== d1) return false;

  const d2 = mod11Digit(nums.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return nums[10] === d2;
}

export function validateCnpj(value: string): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const nums = digits.split("").map((ch) => Number(ch));
  const d1 = mod11Digit(nums.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (nums[12] !== d1) return false;

  const d2 = mod11Digit(nums.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return nums[13] === d2;
}

export function validateTaxId(value: string): {
  valid: boolean;
  type: "CPF" | "CNPJ" | null;
  digits: string;
} {
  const digits = onlyDigits(value);
  if (digits.length === 11) {
    const valid = validateCpf(digits);
    return { valid, type: valid ? "CPF" : null, digits };
  }
  if (digits.length === 14) {
    const valid = validateCnpj(digits);
    return { valid, type: valid ? "CNPJ" : null, digits };
  }
  return { valid: false, type: null, digits };
}

export function formatTaxIdInput(value: string): string {
  const digits = onlyDigits(value).slice(0, 14);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1-$2");
  }
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export function formatDateTimePtBr(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
