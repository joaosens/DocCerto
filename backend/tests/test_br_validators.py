import datetime

from app.modules.pdf_inspector.br_validators import (
    DEMO_CLIENT_CPF,
    DEMO_COMPANY_CNPJ,
    OTHER_VALID_CPF,
    extract_ptbr_dates,
    extract_valid_tax_ids,
    format_tax_id,
    strip_accents_upper,
    validate_cnpj,
    validate_cpf,
    validate_tax_id,
)


def test_validate_cpf_valid_and_invalid() -> None:
    assert validate_cpf(DEMO_CLIENT_CPF) is True
    assert validate_cpf("529.982.247-25") is True
    assert validate_cpf(OTHER_VALID_CPF) is True
    # Digito verificador incorreto
    assert validate_cpf("529.982.247-20") is False
    assert validate_cpf("123.456.789-00") is False
    # Sequências repetidas devem ser rejeitadas
    for digit in "0123456789":
        assert validate_cpf(digit * 11) is False
    # Tamanho inválido
    assert validate_cpf("123456") is False


def test_validate_cnpj_valid_and_invalid() -> None:
    assert validate_cnpj(DEMO_COMPANY_CNPJ) is True
    assert validate_cnpj("11.222.333/0001-81") is True
    assert validate_cnpj("11.222.333/0001-80") is False
    assert validate_cnpj("00.000.000/0000-00") is False
    assert validate_cnpj("11111111111111") is False


def test_validate_tax_id_and_formatting() -> None:
    ok_cpf, digits_cpf, kind_cpf = validate_tax_id("529.982.247-25")
    assert (ok_cpf, digits_cpf, kind_cpf) == (True, DEMO_CLIENT_CPF, "CPF")
    assert format_tax_id(digits_cpf) == "529.982.247-25"

    ok_cnpj, digits_cnpj, kind_cnpj = validate_tax_id("11.222.333/0001-81")
    assert (ok_cnpj, digits_cnpj, kind_cnpj) == (True, DEMO_COMPANY_CNPJ, "CNPJ")
    assert format_tax_id(digits_cnpj) == "11.222.333/0001-81"

    ok_bad, _, kind_bad = validate_tax_id("123.456.789-00")
    assert ok_bad is False
    assert kind_bad is None


def test_extract_valid_tax_ids_ignores_invalid() -> None:
    text = (
        "Titular CPF 529.982.247-25, invalido 111.111.111-11, "
        "invalido2 123.456.789-00 e empresa 11.222.333/0001-81."
    )
    assert extract_valid_tax_ids(text) == [DEMO_CLIENT_CPF, DEMO_COMPANY_CNPJ]


def test_extract_ptbr_dates_numeric_and_extenso() -> None:
    text = (
        "Emitido em 10/03/2023. "
        "Atualizado em 05 de Março de 2026 e 18 de novembro de 2026. "
        "Ignorar data invalida 31/02/2026."
    )
    dates = extract_ptbr_dates(text)
    assert datetime.date(2023, 3, 10) in dates
    assert datetime.date(2026, 3, 5) in dates
    assert datetime.date(2026, 11, 18) in dates
    assert len(dates) == 3


def test_strip_accents_upper() -> None:
    assert strip_accents_upper("Certidão Negativa de Débitos - Água/Energia") == (
        "CERTIDAO NEGATIVA DE DEBITOS - AGUA/ENERGIA"
    )
