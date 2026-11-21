# DocCerto — Portal B2B "Zero-Cobrança" de Coleta & Pré-Validação Determinística

O **DocCerto** elimina o retrabalho diário no WhatsApp de escritórios de contabilidade, imobiliárias, departamentos pessoais (RH/Admissão) e despachantes. O cliente recebe um link único sem senha (`/c/[token]`) e cada arquivo enviado passa por uma **dupla barreira determinística** (HTML5 `<canvas>` no navegador + `Pillow`/`numpy`/`pypdf` no backend FastAPI) — zero custo de LLM, zero dependências binárias frágeis (`opencv-python`, `tesseract`, `poppler`).

## Inicialização Rápida (2 Comandos)

### Opção 1: Execução Local (Backend `:8000` + Frontend `:3000`)

**1. Backend (FastAPI + SQLite local + Seed automático):**

```powershell
cd backend
.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

*(Caso ainda não tenha criado o ambiente virtual: `uv venv backend/.venv --python 3.12 && uv pip install --python backend/.venv/Scripts/python.exe -r backend/requirements.txt`)*

**2. Frontend (Next.js App Router):**

```powershell
cd frontend
npm run dev
```

Acesse:
- **Painel do Escritório:** `http://localhost:3000`
- **Swagger da API:** `http://localhost:8000/docs`

### Opção 2: Docker Compose

```bash
docker compose up --build
```

---

## Como Demonstrar os Bloqueios Automáticos em 30 Segundos

1. Abra o painel do escritório em `http://localhost:3000`.
2. Na linha **`COL-2026-0002` (Rafael Mendes Ferreira — Admissão CLT Zero-Papel)**, clique em **Portal** (ou acesse `http://localhost:3000/c/22222222-2222-4222-8222-222222222202`).
3. Expanda o painel **Modo Demonstração: Testar Validador com 1 Clique** e teste os arquivos reais de `sample_docs/`:
   - **Testar Foto Borrada** (`rg_borrado_invalido.jpg`) -> barrado instantaneamente no navegador por variância Laplaciana baixa (`IMAGE_BLURRY`).
   - **Testar Foto Escura** (`rg_escuro_invalido.jpg`) -> barrado instantaneamente por luminância média abaixo de `45` (`IMAGE_TOO_DARK`).
   - **Testar PDF com Senha** (`fatura_protegida_senha.pdf`) -> barrado no scanner de bytes por dicionário `/Encrypt` (`PDF_PASSWORD_PROTECTED`).
   - **Testar PDF Vencido (2023)** (`comprovante_vencido_2023.pdf`) -> barrado no servidor FastAPI por expiração acima de `90` dias (`DOCUMENT_EXPIRED`).
   - **Testar CPF de Terceiro** (`certidao_outro_cpf.pdf`) -> barrado por divergência de titularidade Módulo-11 (`TAX_ID_MISMATCH`).
4. Clique nos arquivos válidos (**Comprovante Residência Válido** e **Certidão Negativa Válida**). Assim que todos os itens forem homologados, a solicitação muda automaticamente para **`READY_FOR_REVIEW`**.
5. Volte ao painel do analista (`/requests/2`), observe o histórico no **Radar Zero-Cobrança** e clique em **Baixar Pacote Renomeado + Protocolo (.ZIP)** para obter o arquivo compactado com os documentos padronizados e o **`00_CERTIFICADO_CONFORMIDADE.pdf`** com hashes `SHA-256`.

---

## Fórmulas & Regras Determinísticas Implementadas

### 1. Inspeção Óptica de Imagens (`image_forensics/analyzer.py` e `client-prevalidator.ts`)
- **Magic bytes estritos:** aceita exclusivamente assinaturas binárias JPEG (`\xFF\xD8\xFF`) e PNG (`\x89PNG\r\n\x1A\n`).
- **Resolução mínima:** $\min(W, H) \ge 600\text{ px}$ e $\max(W, H) \ge 800\text{ px}$ (com redimensionamento proporcional para lado maior $= 1000\text{ px}$ antes da convolução).
- **Luminância ITU-R BT.601:**
  $$Y = 0.299 R + 0.587 G + 0.114 B$$
  - $\mu_Y < 45 \Rightarrow$ `IMAGE_TOO_DARK`
  - $\mu_Y > 242 \Rightarrow$ `IMAGE_OVEREXPOSED`
- **Nitidez por Variância do Laplaciano 2D ($\sigma_L^2$):**
  $$K_L = \begin{bmatrix} 0 & 1 & 0 \\ 1 & -4 & 1 \\ 0 & 1 & 0 \end{bmatrix}, \quad \sigma_L^2 = \frac{1}{N} \sum_{i,j} (L_{i,j} - \mu_L)^2$$
  - $\sigma_L^2 < \text{min\_sharpness\_score}$ (padrão `85.0`) $\Rightarrow$ `IMAGE_BLURRY`

### 2. Inspeção Estrutural e Documental de PDFs (`pdf_inspector/`)
- **Criptografia e estrutura (`pypdf`):** verifica cabeçalho `%PDF-`, rejeita `reader.is_encrypted` (`PDF_PASSWORD_PROTECTED`) e confere intervalo de páginas (`INVALID_PAGE_COUNT`).
- **Titularidade Módulo-11 (`br_validators.py`):** calcula e valida os dois dígitos verificadores de CPF (11 dígitos) e CNPJ (14 dígitos), bloqueando documentos emitidos para terceiros (`TAX_ID_MISMATCH`).
- **Palavras-chave e janela temporal (`max_age_days`):** normalização sem acentos (`NFKD`) e extração de datas brasileiras (`DD/MM/AAAA` e `DD de <mês> de AAAA`) exigindo recência dentro da janela configurada (`DOCUMENT_EXPIRED`).

---

## Testes Automatizados

```powershell
# Backend (unitários forenses + Módulo-11 + fluxo E2E + exportação ZIP)
backend\.venv\Scripts\pytest.exe backend/tests -v

# Frontend (checagem estrita TypeScript + build de produção)
cd frontend
npx tsc --noEmit
npm run build
```
