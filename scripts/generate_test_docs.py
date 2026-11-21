"""Gerador determinístico de documentos reais (válidos e defeituosos) em sample_docs/."""

from __future__ import annotations

import datetime
from io import BytesIO
from pathlib import Path

from fpdf import FPDF
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from pypdf import PdfReader, PdfWriter

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SAMPLE_DOCS_DIR = REPO_ROOT / "sample_docs"

DEMO_CLIENT_NAME = "Mariana Costa Albuquerque"
DEMO_CLIENT_CPF_DIGITS = "52998224725"
DEMO_CLIENT_CPF_FMT = "529.982.247-25"
OTHER_CLIENT_CPF_FMT = "111.444.777-35"

_PTBR_MONTHS = (
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
)


def _safe_latin1(text: str) -> str:
    cleaned = (
        text.replace("—", "-")
        .replace("–", "-")
        .replace("•", "*")
        .replace("“", '"')
        .replace("”", '"')
    )
    return cleaned.encode("latin-1", "replace").decode("latin-1")


def _format_ptbr_extenso(day_date: datetime.date) -> str:
    return f"{day_date.day:02d} de {_PTBR_MONTHS[day_date.month - 1]} de {day_date.year}"


def _load_font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for candidate in ("arialbd.ttf", "arial.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(candidate, size=size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def _create_sharp_id_card_image() -> Image.Image:
    """Cria imagem sintética nítida 1200x800 simulando documento de identificação."""
    width, height = 1200, 800
    img = Image.new("RGB", (width, height), (212, 218, 224))
    draw = ImageDraw.Draw(img)

    # Moldura externa e faixa de cabeçalho de alto contraste
    draw.rectangle((40, 40, width - 40, height - 40), fill=(224, 232, 228), outline=(18, 52, 38), width=4)
    draw.rectangle((40, 40, width - 40, 145), fill=(18, 72, 50))

    font_title = _load_font(34)
    font_sub = _load_font(22)
    font_label = _load_font(18)
    font_value = _load_font(26)

    draw.text((75, 65), "REPUBLICA FEDERATIVA DO BRASIL", fill=(255, 255, 255), font=font_title)
    draw.text((75, 108), "CARTEIRA DE IDENTIDADE NACIONAL - DOCUMENTO MODELO", fill=(209, 250, 229), font=font_sub)

    # Quadro da foto 3x4 com silhueta geométrica nítida
    draw.rectangle((75, 185, 345, 525), fill=(242, 245, 248), outline=(25, 45, 65), width=3)
    draw.ellipse((160, 230, 260, 330), fill=(55, 75, 95), outline=(15, 25, 35), width=3)
    draw.pieslice((115, 340, 305, 515), start=180, end=360, fill=(45, 65, 85), outline=(15, 25, 35), width=3)

    # Campos estruturados nítidos
    fields = [
        ("NOME COMPLETO", "MARIANA COSTA ALBUQUERQUE", 190),
        ("CPF", DEMO_CLIENT_CPF_FMT, 275),
        ("DATA DE NASCIMENTO", "14/08/1992", 360),
        ("FILIACAO", "HELENA COSTA ALBUQUERQUE / CARLOS ALBUQUERQUE", 445),
    ]
    for label, value, y in fields:
        draw.text((385, y), label, fill=(60, 75, 90), font=font_label)
        draw.text((385, y + 24), value, fill=(10, 15, 25), font=font_value)
        draw.line((385, y + 62, 1125, y + 62), fill=(100, 120, 135), width=2)

    # Código de barras e grade de segurança de alta frequência espacial
    bar_x = 75
    pattern = [4, 2, 6, 3, 2, 5, 3, 4, 2, 6, 2, 4, 5, 2, 3, 6, 2, 3, 4, 5, 2, 6, 3, 4]
    while bar_x < 1100:
        for idx, bar_w in enumerate(pattern):
            if bar_x + bar_w >= 1120:
                break
            if idx % 2 == 0:
                draw.rectangle((bar_x, 575, bar_x + bar_w, 705), fill=(12, 16, 22))
            bar_x += bar_w + 3

    draw.text((75, 720), "REGISTRO NACIONAL: 004928174-SP  |  VALIDO EM TODO TERRITORIO NACIONAL", fill=(20, 30, 45), font=font_sub)
    return img


def _render_pdf_bytes(title: str, subtitle: str, lines: list[str]) -> bytes:
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    pdf.set_fill_color(15, 23, 42)
    pdf.rect(10, 10, 190, 24, style="F")
    pdf.set_xy(14, 14)
    pdf.set_font("Helvetica", style="B", size=13)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(0, 7, _safe_latin1(title), new_x="LMARGIN", new_y="NEXT")

    pdf.set_x(14)
    pdf.set_font("Helvetica", size=9)
    pdf.set_text_color(203, 213, 225)
    pdf.cell(0, 6, _safe_latin1(subtitle), new_x="LMARGIN", new_y="NEXT")

    pdf.set_xy(12, 42)
    pdf.set_text_color(15, 23, 42)
    pdf.set_font("Helvetica", size=11)
    for line in lines:
        if line == "---":
            y = pdf.get_y() + 2
            pdf.set_draw_color(203, 213, 225)
            pdf.line(12, y, 198, y)
            pdf.ln(5)
        else:
            pdf.multi_cell(0, 7, _safe_latin1(line), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(1)

    return bytes(pdf.output())


def _render_image_only_pdf(image_path: Path) -> bytes:
    """Gera PDF somente-imagem (0 caracteres de texto extraíveis) via fpdf2."""
    pdf = FPDF(orientation="L", unit="mm", format="A4")
    pdf.set_auto_page_break(auto=False)
    pdf.add_page()
    pdf.image(str(image_path), x=10, y=10, w=277)
    return bytes(pdf.output())


def _encrypt_pdf_bytes(raw_pdf: bytes, password: str = "1234") -> bytes:
    reader = PdfReader(BytesIO(raw_pdf))
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    writer.encrypt(password, algorithm="RC4-128")
    out = BytesIO()
    writer.write(out)
    return out.getvalue()


def generate_all_samples(output_dir: Path | None = None) -> dict[str, Path]:
    """Gera todos os arquivos reais de demonstração e teste determinístico."""
    target_dir = output_dir or DEFAULT_SAMPLE_DOCS_DIR
    target_dir.mkdir(parents=True, exist_ok=True)

    today = datetime.date.today()
    due_date = today + datetime.timedelta(days=15)

    # 1, 2 e 3: Imagens RG (Nítida, Borrada, Escura)
    sharp_img = _create_sharp_id_card_image()
    sharp_path = target_dir / "rg_nitido_valido.jpg"
    sharp_img.save(sharp_path, format="JPEG", quality=95)

    blurred_img = sharp_img.filter(ImageFilter.GaussianBlur(radius=10))
    blurred_path = target_dir / "rg_borrado_invalido.jpg"
    blurred_img.save(blurred_path, format="JPEG", quality=92)

    dark_img = ImageEnhance.Brightness(sharp_img).enhance(0.09)
    dark_path = target_dir / "rg_escuro_invalido.jpg"
    dark_img.save(dark_path, format="JPEG", quality=92)

    # 4: Comprovante de residência válido (emitido hoje)
    valid_bill_bytes = _render_pdf_bytes(
        "ENERGIA PAULISTA S.A. - CONTA DE ENERGIA ELETRICA",
        "FATURA RESIDENCIAL MENSAL - DOCUMENTO AUXILIAR DIGITAL",
        [
            f"Titular: {DEMO_CLIENT_NAME}",
            f"CPF do Titular: {DEMO_CLIENT_CPF_FMT}",
            "Endereco de Instalacao: Rua das Palmeiras, 412, Apto 84 - Jardins, Sao Paulo/SP - CEP 01421-000",
            "---",
            f"Data de Emissao: {today.strftime('%d/%m/%Y')} ({_format_ptbr_extenso(today)})",
            f"Data de Vencimento: {due_date.strftime('%d/%m/%Y')}",
            "Consumo Medido: 214 kWh  |  Valor Total da Fatura: R$ 189,40",
            "---",
            "Comprovante de Residencia valido para fins de cadastro e onboarding digital.",
            "Codigo de Instalacao: 0091827364  |  Chave de Autenticacao: ENERGIA-VALIDA-DOCCERTO",
        ],
    )
    valid_bill_path = target_dir / "comprovante_residencia_valido.pdf"
    valid_bill_path.write_bytes(valid_bill_bytes)

    # 5: Comprovante vencido (2023)
    expired_bill_bytes = _render_pdf_bytes(
        "ENERGIA PAULISTA S.A. - CONTA DE ENERGIA ELETRICA",
        "FATURA RESIDENCIAL MENSAL - HISTORICO ANTIGO",
        [
            f"Titular: {DEMO_CLIENT_NAME}",
            f"CPF do Titular: {DEMO_CLIENT_CPF_FMT}",
            "Endereco de Instalacao: Rua das Palmeiras, 412, Apto 84 - Sao Paulo/SP",
            "---",
            "Data de Emissao: 10/03/2023 (10 de março de 2023)",
            "Data de Vencimento: 25/03/2023",
            "Consumo Medido: 198 kWh  |  Valor Total da Fatura: R$ 164,10",
            "---",
            "Fatura referente ao ciclo de marco de 2023.",
        ],
    )
    expired_bill_path = target_dir / "comprovante_vencido_2023.pdf"
    expired_bill_path.write_bytes(expired_bill_bytes)

    # 6: Fatura protegida por senha (RC4-128 pura)
    encrypted_bill_bytes = _encrypt_pdf_bytes(valid_bill_bytes, password="1234")
    encrypted_bill_path = target_dir / "fatura_protegida_senha.pdf"
    encrypted_bill_path.write_bytes(encrypted_bill_bytes)

    # 7: Certidão com CPF de outro titular
    other_cpf_cert_bytes = _render_pdf_bytes(
        "RECEITA FEDERAL DO BRASIL - CERTIDAO NEGATIVA",
        "CERTIDAO NEGATIVA DE DEBITOS RELATIVOS AOS TRIBUTOS FEDERAIS E A DIVIDA ATIVA DA UNIAO",
        [
            "Contribuinte: Joao Pedro Vasconcelos",
            f"CPF: {OTHER_CLIENT_CPF_FMT}",
            "---",
            f"Emitida em: {today.strftime('%d/%m/%Y')} ({_format_ptbr_extenso(today)})",
            "Situacao Fiscal: CERTIDAO NEGATIVA - NAO CONSTAM PENDENCIAS PARA O CPF INFORMADO.",
            "Codigo de Controle: RFB-9918-7712-OUTRO-TITULAR",
        ],
    )
    other_cpf_cert_path = target_dir / "certidao_outro_cpf.pdf"
    other_cpf_cert_path.write_bytes(other_cpf_cert_bytes)

    # 8: Certidão Negativa válida do cliente demo (para completar checklists de 3 documentos)
    valid_cert_bytes = _render_pdf_bytes(
        "RECEITA FEDERAL DO BRASIL - CERTIDAO NEGATIVA",
        "CERTIDAO NEGATIVA DE DEBITOS RELATIVOS AOS TRIBUTOS FEDERAIS E A DIVIDA ATIVA DA UNIAO",
        [
            f"Contribuinte: {DEMO_CLIENT_NAME}",
            f"CPF: {DEMO_CLIENT_CPF_FMT}",
            "---",
            f"Emitida em: {today.strftime('%d/%m/%Y')} ({_format_ptbr_extenso(today)})",
            "Situacao Fiscal: CERTIDAO NEGATIVA DE REGULARIDADE FISCAL - SEM PENDENCIAS NO CPF.",
            "Codigo de Controle: RFB-2026-8841-REGULAR",
        ],
    )
    valid_cert_path = target_dir / "certidao_negativa_valida.pdf"
    valid_cert_path.write_bytes(valid_cert_bytes)

    # 9 e 10: PDFs escaneados somente-imagem (0 caracteres de texto extraíveis)
    scan_sharp_path = target_dir / "scan_pdf_nitido_sem_texto.pdf"
    scan_sharp_path.write_bytes(_render_image_only_pdf(sharp_path))

    scan_blurred_path = target_dir / "scan_pdf_borrado_invalido.pdf"
    scan_blurred_path.write_bytes(_render_image_only_pdf(blurred_path))

    return {
        "rg_nitido_valido.jpg": sharp_path,
        "rg_borrado_invalido.jpg": blurred_path,
        "rg_escuro_invalido.jpg": dark_path,
        "comprovante_residencia_valido.pdf": valid_bill_path,
        "comprovante_vencido_2023.pdf": expired_bill_path,
        "fatura_protegida_senha.pdf": encrypted_bill_path,
        "certidao_outro_cpf.pdf": other_cpf_cert_path,
        "certidao_negativa_valida.pdf": valid_cert_path,
        "scan_pdf_nitido_sem_texto.pdf": scan_sharp_path,
        "scan_pdf_borrado_invalido.pdf": scan_blurred_path,
    }


if __name__ == "__main__":
    generated = generate_all_samples()
    for name, file_path in generated.items():
        print(f"[OK] {name} ({file_path.stat().st_size} bytes)")
