"""Determinístico brasileiro de validação Módulo-11 (CPF/CNPJ) e extração de datas PT-BR."""

from __future__ import annotations

import datetime
import re
import unicodedata

DEMO_CLIENT_CPF = "52998224725"
OTHER_VALID_CPF = "11144477735"
DEMO_COMPANY_CNPJ = "11222333000181"

_PTBR_MONTHS: dict[str, int] = {
    "janeiro": 1,
    "fevereiro": 2,
    "marco": 3,
    "abril": 4,
    "maio": 5,
    "junho": 6,
    "julho": 7,
    "agosto": 8,
    "setembro": 9,
    "outubro": 10,
    "novembro": 11,
    "dezembro": 12,
}

_CNPJ_WEIGHTS_1 = (5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2)
_CNPJ_WEIGHTS_2 = (6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2)

_TAX_ID_CANDIDATE_RE = re.compile(
    r"(?<!\d)(?:"
    r"\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}|"
    r"\d{3}\.\d{3}\.\d{3}-\d{2}|"
    r"\d{14}|"
    r"\d{11}"
    r")(?!\d)"
)

_NUMERIC_DATE_RE = re.compile(r"(?<!\d)(\d{1,2})/(\d{1,2})/(\d{4})(?!\d)")
_TEXT_DATE_RE = re.compile(
    r"(?<!\d)(\d{1,2})\s+de\s+([a-zA-ZçÇáÁéÉíÍóÓúÚâÂêÊôÔãÃõÕ]+)\s+de\s+(\d{4})(?!\d)",
    re.IGNORECASE,
)


def only_digits(value: str) -> str:
    """Remove todos os caracteres não numéricos."""
    return "".join(ch for ch in (value or "") if ch.isdigit())


def strip_accents_upper(text: str) -> str:
    """Normaliza string removendo acentos/diacríticos e convertendo para maiúsculas."""
    normalized = unicodedata.normalize("NFKD", text or "")
    without_marks = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    return without_marks.upper()


def _mod11_digit(numbers: list[int], weights: tuple[int, ...] | list[int]) -> int:
    total = sum(n * w for n, w in zip(numbers, weights))
    remainder = total % 11
    return 0 if remainder < 2 else 11 - remainder


def validate_cpf(cpf: str) -> bool:
    """Valida CPF com 11 dígitos pelo algoritmo matemático Módulo-11."""
    digits = only_digits(cpf)
    if len(digits) != 11 or len(set(digits)) == 1:
        return False

    nums = [int(ch) for ch in digits]
    d1 = _mod11_digit(nums[:9], list(range(10, 1, -1)))
    if nums[9] != d1:
        return False

    d2 = _mod11_digit(nums[:10], list(range(11, 1, -1)))
    return nums[10] == d2


def validate_cnpj(cnpj: str) -> bool:
    """Valida CNPJ com 14 dígitos pelo algoritmo matemático Módulo-11."""
    digits = only_digits(cnpj)
    if len(digits) != 14 or len(set(digits)) == 1:
        return False

    nums = [int(ch) for ch in digits]
    d1 = _mod11_digit(nums[:12], _CNPJ_WEIGHTS_1)
    if nums[12] != d1:
        return False

    d2 = _mod11_digit(nums[:13], _CNPJ_WEIGHTS_2)
    return nums[13] == d2


def validate_tax_id(value: str) -> tuple[bool, str, str | None]:
    """Valida CPF ou CNPJ e retorna (valido, digitos_normalizados, tipo)."""
    digits = only_digits(value)
    if len(digits) == 11:
        ok = validate_cpf(digits)
        return (ok, digits, "CPF" if ok else None)
    if len(digits) == 14:
        ok = validate_cnpj(digits)
        return (ok, digits, "CNPJ" if ok else None)
    return (False, digits, None)


def format_tax_id(digits: str) -> str:
    """Formata dígitos de CPF ou CNPJ no padrão brasileiro."""
    clean = only_digits(digits)
    if len(clean) == 11:
        return f"{clean[:3]}.{clean[3:6]}.{clean[6:9]}-{clean[9:]}"
    if len(clean) == 14:
        return f"{clean[:2]}.{clean[2:5]}.{clean[5:8]}/{clean[8:12]}-{clean[12:]}"
    return digits


def mask_tax_id(digits: str) -> str:
    """Retorna versão parcialmente mascarada para exibição pública segura."""
    clean = only_digits(digits)
    if len(clean) == 11:
        return f"***.{clean[3:6]}.{clean[6:9]}-**"
    if len(clean) == 14:
        return f"**.{clean[2:5]}.{clean[5:8]}/{clean[8:12]}-**"
    return "***"


def extract_valid_tax_ids(text: str) -> list[str]:
    """Extrai todos os CPFs e CNPJs matematicamente válidos encontrados no texto."""
    found: list[str] = []
    seen: set[str] = set()
    for match in _TAX_ID_CANDIDATE_RE.finditer(text or ""):
        digits = only_digits(match.group(0))
        if digits in seen:
            continue
        is_valid, normalized, _ = validate_tax_id(digits)
        if is_valid:
            seen.add(normalized)
            found.append(normalized)
    return found


def extract_ptbr_dates(text: str) -> list[datetime.date]:
    """Extrai datas reais nos formatos DD/MM/AAAA e 'DD de <mês> de AAAA'."""
    dates: list[datetime.date] = []
    source = text or ""

    for day_str, month_str, year_str in _NUMERIC_DATE_RE.findall(source):
        day, month, year = int(day_str), int(month_str), int(year_str)
        if 1990 <= year <= 2100:
            try:
                dates.append(datetime.date(year, month, day))
            except ValueError:
                continue

    for day_str, month_name, year_str in _TEXT_DATE_RE.findall(source):
        month_key = strip_accents_upper(month_name).lower()
        month = _PTBR_MONTHS.get(month_key)
        if month is None:
            continue
        day, year = int(day_str), int(year_str)
        if 1990 <= year <= 2100:
            try:
                dates.append(datetime.date(year, month, day))
            except ValueError:
                continue

    return dates
