# AGENTS.md — DocCerto (Zero-Chasing B2B Document Collection & Deterministic Pre-Validation Blueprint)

## 0. Diretriz de Execução Autônoma (One-Shot Build)

Você é um Staff Software Engineer autônomo responsável por construir o MVP completo e funcional do **DocCerto** (Portal B2B "Zero-Cobrança" de Onboarding, Coleta Guiada e Pré-Validação Determinística de Documentos para Contabilidades, Imobiliárias, RH/Admissão e Despachantes) de ponta a ponta, sem parar para pedir confirmações triviais.

### Regras Inegociáveis de Engenharia:

1. **Zero Dependências Binárias Frágeis (Proibido `opencv-python`, `tesseract` ou `poppler`):** Bibliotecas com bindings C++ pesados (`libGL.so`, binários de sistema de OCR) falham frequentemente em containers enxutos. Implemente toda a inspeção visual de nitidez/iluminação usando exclusivamente **HTML5 `<canvas>`** no cliente e **`Pillow` + `numpy` puro** no backend, além de **`pypdf`** puro para inspeção estrutural e extração textual de PDFs e **`fpdf2`** para o certificado de auditoria.

2. **Dupla Barreira Determinística (Client-Side + Server-Side):** O portal público do cliente DEVE barrar arquivos inválidos instantaneamente no navegador em menos de $300\text{ ms}$ (feedback educativo na hora sem gastar banda) e o backend FastAPI DEVE revalidar rigorosamente 100% das regras físicas, estruturais e matemáticas antes de aceitar o arquivo (nunca confiar apenas no frontend).

3. **Zero Custo de Inferência de IA:** Não utilize APIs externas de LLMs ou Visão Computacional paga. Toda validação (nitidez Laplaciana, exposição luminosa, integridade de *magic bytes*, criptografia de PDF, contagem de páginas, dígito verificador Módulo-11 de CPF/CNPJ, palavras-chave obrigatórias e janela de validade temporal de documentos) deve ser 100% algorítmica e determinística.

4. **Execução Offline-Ready (Zero Bloqueio de Credenciais):** Configure o banco padrão para rodar imediatamente via **SQLite local** (`sqlite:///./doccerto.db`) na ausência de `DATABASE_URL` e salve os arquivos validados em `./backend/storage/requests/`, mantendo compatibilidade total com PostgreSQL/Supabase via SQLModel.

5. **Zero Placeholders:** É proibido deixar `TODO`, `FIXME`, `pass`, funções vazias ou validações falsas (`return True`). Execute os testes automatizados e o build de produção ao final de cada fase antes de avançar.

6. **Identidade Visual & Design System Híbrido Sens Labs (Proibido Template Genérico):** É estritamente proibido desfazer, sobrescrever ou substituir o Design System da **Sens Labs** por estética genérica de template Tailwind/MUI (`rounded-xl`, `rounded-2xl`, `rounded-full` ou paleta `indigo`/`blue` padrão). Qualquer manutenção ou refatoração de frontend DEVE preservar os tokens de `tailwind.config.js` / `tailwind.config.ts` e `globals.css`, o monograma hexagonal oficial `SL` e a estratégia híbrida:
   * **Portão de Entrada (`AuthLayout.tsx` e `/login`):** 100% Dark Mode Sens Labs (`obsidian #121214`, `graphite #18181b`, `elevated #1e1e22`, `steel #71717a`, `titanium #a1a1aa`, `silver #e4e4e7`, `ice #fafafa`, fundo `bg-blueprint-grid`, hairline metálico superior e corner brackets técnicos).
   * **Chão de Fábrica (`DashboardLayout.tsx`, Painéis Internos e `/c/[token]`):** Light Mode B2B de alta legibilidade (`bg-slate-50`, superfícies frias `bg-zinc-100`, cards `bg-white border-slate-200`, ações primárias em `bg-obsidian text-ice hover:bg-graphite`), geometria seca e afiada (`rounded-md` e `rounded-sm`), tipografia técnica (`font-display` *Space Grotesk* em títulos, `font-sans` *Inter* em tabelas/corpo, `font-mono tabular-nums` *JetBrains Mono* em IDs, protocolos, CPFs/CNPJs, hashes e métricas) e badges de status corporativos dessaturados (`emerald-50/75 border-emerald-300/80 text-emerald-800`, `amber-50/75 border-amber-300/80 text-amber-800`, `rose-50/75 border-rose-300/80 text-rose-800`).

## 1. Visão do Produto & Core Loop

Escritórios de contabilidade, imobiliárias, departamentos pessoais (admissão CLT) e despachantes perdem horas diárias cobrando clientes no WhatsApp porque recebem fotos tremidas/escuras de RG/CNH, PDFs protegidos por senha (como faturas bancárias fechadas), certidões vencidas, documentos de terceiros com CPF errado ou apenas a frente do documento sem o verso.

**Fluxo Ponta a Ponta:**

1. O analista do escritório escolhe um **Template de Checklist** (ex: *Admissão CLT Completa*, *Locação Imobiliária Pessoa Física*, *Abertura/Alteração Societária CNPJ*) e gera em 5 segundos um **Link Único de Coleta (`/c/[public_token]`)** vinculado ao nome e CPF/CNPJ esperado do cliente.

2. O cliente abre o link no celular (sem precisar criar conta ou senha) e envia cada item exigido. No exato momento da seleção/foto:
   * Fotos desfocadas, escuras, estouradas (reflexo de flash) ou de baixa resolução são **recusadas na hora** com instrução clara (*"Foto sem foco suficiente — apoie o documento em local iluminado e tente novamente"*).
   * PDFs com senha, corrompidos, fora do limite de páginas, sem os termos obrigatórios da certidão, com data de emissão vencida (ex: comprovante de endereço com mais de $90$ dias) ou pertencentes a outro CPF/CNPJ são **barrados imediatamente** com explicação exata.

3. O analista só é acionado quando o pacote atinge **100% de Conformidade Pré-Validada** (`READY_FOR_REVIEW`).

4. Com 1 clique, o escritório baixa o **Dossiê Padronizado (`.ZIP`)**, contendo todos os arquivos já renomeados automaticamente no padrão corporativo (`01_DOC_IDENTIDADE_CPF12345678909.jpg`, `02_COMPROVANTE_RESIDENCIA.pdf`, ...) acompanhados de um **Certificado de Auditoria e Protocolo (`00_CERTIFICADO_CONFORMIDADE.pdf`)** com todos os scores técnicos e hashes `SHA-256`.

## 2. Stack Técnica & Estrutura do Monorepo

* **Backend:** Python 3.11+, FastAPI, SQLModel (SQLAlchemy + Pydantic v2), `Pillow` + `numpy` (análise matricial de nitidez e luminância), `pypdf` (inspeção estrutural e extração de texto PDF), `fpdf2` (certificado PDF), `python-multipart`, Pytest, `httpx`.
* **Frontend:** Next.js 14+ (App Router), TypeScript estrito, Tailwind CSS, Lucide React.
* **Banco de Dados & Storage:** SQLite local (`doccerto.db`) + storage local organizado por protocolo (`./backend/storage/`).

### Árvore de Diretórios Obrigatória

```
doc-certo/
├── AGENTS.md
├── Makefile
├── docker-compose.yml
├── scripts/
│   └── generate_test_docs.py         # Gerador determinístico de arquivos bons e defeituosos (foto borrada, escura, PDF com senha, certidão vencida, PDF válido)
├── sample_docs/                      # Arquivos reais gerados pelo script para testes E2E e simulador em tela
├── backend/
│   ├── pyproject.toml
│   ├── storage/                      # Pacotes validados salvos com segurança (.gitkeep)
│   ├── app/
│   │   ├── main.py                   # Entrypoint FastAPI + CORS + Startup Seed automático
│   │   ├── config.py                 # Pydantic Settings (DATABASE_URL, STORAGE_DIR, MAX_UPLOAD_MB)
│   │   ├── db.py                     # Engine SQLModel + Session dependency
│   │   ├── seed.py                   # 3 Templates B2B reais + 3 Solicitações em diferentes estágios
│   │   ├── models/
│   │   │   └── entities.py           # Tabelas: PlaybookTemplate, RequirementRule, CollectionRequest, SubmittedItem, ValidationAttemptLog
│   │   ├── schemas/
│   │   │   └── api.py                # Contratos Pydantic v2 detalhados (incluindo códigos de rejeição determinísticos)
│   │   ├── modules/
│   │   │   ├── image_forensics/      # Variância Laplaciana 2D (numpy), histograma de luminância, resolução e magic bytes
│   │   │   │   └── analyzer.py
│   │   │   ├── pdf_inspector/        # Detecção de senha/criptografia, páginas, extração textual, CPF/CNPJ Mod-11 e recência de datas PT-BR
│   │   │   │   ├── pdf_reader.py
│   │   │   │   └── br_validators.py
│   │   │   └── dossier_packager/     # Renomeação canônica + Certificado PDF (fpdf2) + Stream ZIP em memória
│   │   │       └── exporter.py
│   │   └── api/
│   │       ├── routes_templates.py   # Listagem e criação de Templates de Checklist e Regras por Documento
│   │       ├── routes_requests.py    # Painel do Analista: KPIs, criação de links, auditoria de tentativas barradas e download ZIP
│   │       └── routes_portal.py      # Portal Público do Cliente (/api/public/c/{token}): checklist, upload validador e samples de teste
│   └── tests/
│       ├── test_br_validators.py
│       ├── test_image_forensics.py
│       ├── test_pdf_inspector.py
│       └── test_e2e_portal_flow.py
└── frontend/
    ├── package.json
    ├── tsconfig.json
    ├── next.config.mjs
    ├── tailwind.config.js
    ├── tailwind.config.ts
    └── src/
        ├── app/
        │   ├── globals.css
        │   ├── layout.tsx
        │   ├── login/page.tsx        # Portão de Entrada (AuthLayout Dark Mode Sens Labs)
        │   ├── page.tsx              # Dashboard do Escritório: Pacotes Prontos, Cobranças Evitadas (Erros Barrados Sozinhos) e Novo Link
        │   ├── requests/new/page.tsx # Gerador Rápido de Link de Onboarding com validação CPF/CNPJ em tempo real
        │   ├── requests/[id]/page.tsx# Visão do Analista: Status item a item, Histórico de Arquivos Barrados, Preview e Download Dossiê .ZIP
        │   ├── templates/page.tsx    # Biblioteca e Editor de Templates (Contábil, Imobiliário, Admissão RH)
        │   └── c/[token]/page.tsx    # Portal Público Mobile-First do Cliente ("Zero-Login") com pré-validação instantânea no navegador
        ├── components/
        │   ├── AuthLayout.tsx        # Shell Dark Mode Sens Labs para Login/Portão de Entrada
        │   ├── DashboardLayout.tsx   # Shell Light Mode "Chão de Fábrica" com monograma SL, cantos secos e superfícies zinc/slate
        │   ├── SmartDocumentSlot.tsx # Slot de upload com pré-scanner Canvas, feedback educativo de reprovação e barra de métricas
        │   ├── RejectionTelemetryCard.tsx # Mostra quantos envios ruins o portal já barrou sem incomodar o analista
        │   ├── TestSamplePicker.tsx  # Botões rápidos no modo demo ("Testar Foto Borrada", "Testar PDF Vencido", "Testar Doc Válido")
        │   └── StatusBadge.tsx
        └── lib/
            ├── client-prevalidator.ts# Pré-validação instantânea no browser (Canvas Laplacian Blur + Brilho + Header %PDF / /Encrypt)
            ├── br-docs.ts            # Formatadores e validadores Módulo-11 de CPF e CNPJ em TypeScript
            └── api.ts                # Cliente HTTP tipado para FastAPI
```

## 3. Modelagem Matemática, Algoritmos Determinísticos & Banco de Dados

### 3.1 Inspeção Óptica Determinística de Imagens (`image_forensics/analyzer.py` & `client-prevalidator.ts`)

Para cada imagem enviada (`JPEG` ou `PNG` validados por assinatura binária *magic bytes* `\xFF\xD8\xFF` ou `\x89PNG`, nunca apenas pela extensão do nome):

1. **Resolução Mínima Legível:** Largura $W$ e altura $H$ devem satisfazer $\min(W, H) \ge 600\text{ px}$ e $\max(W, H) \ge 800\text{ px}$. (Para evitar distorção na velocidade do cálculo Laplaciano em fotos gigantes de $4000\text{ px}$, redimensionar uma cópia em escala de cinza proporcionalmente para lado maior $= 1000\text{ px}$ antes de convolucionar).

2. **Luminância Relativa e Exposição ($\mu_Y$):**
   Converter RGB para matriz de luminância $Y \in [0, 255]$ usando coeficientes ITU-R BT.601:

   $$
   Y = 0.299 R + 0.587 G + 0.114 B
   $$

   * Calcular a média $\mu_Y$. Se $\mu_Y < 45$, reprovar com código `IMAGE_TOO_DARK` (*"Imagem muito escura — acenda a luz do ambiente"*).
   * Se $\mu_Y > 242$, reprovar com código `IMAGE_OVEREXPOSED` (*"Imagem estourada ou em branco — evite usar flash direto sobre plástico"*).

3. **Índice de Nitidez por Variância do Laplaciano ($\sigma_L^2$):**
   Aplicar convolução discreta 2D sobre a matriz $Y$ (em `numpy` via slicing vetorial rápido sem loops Python lentos, e em `Uint8ClampedArray` no `<canvas>` do browser) usando o kernel Laplaciano $3 \times 3$:

   $$
   K_L = \begin{bmatrix} 0 & 1 & 0 \\ 1 & -4 & 1 \\ 0 & 1 & 0 \end{bmatrix}
   $$

   Seja $L = Y * K_L$. O score escalar de nitidez é a variância amostral dos pixels internos:

   $$
   \sigma_L^2 = \frac{1}{N} \sum_{i,j} \left(L_{i,j} - \mu_L\right)^2
   $$

   * Se $\sigma_L^2 < \text{min\_sharpness\_score}$ (default calibrado $= 85.0$), reprovar imediatamente com código `IMAGE_BLURRY` exibindo o score medido vs. mínimo exigido.

### 3.2 Validação Estrutural, Documental e Temporal de PDFs (`pdf_inspector`)

1. **Integridade e Criptografia:** Verificar cabeçalho `%PDF-`. Carregar via `pypdf.PdfReader`. Se `reader.is_encrypted` for verdadeiro, reprovar na hora com `PDF_PASSWORD_PROTECTED` (*"Este PDF exige senha para abrir — envie a versão aberta ou desbloqueada"*).
2. **Contagem de Páginas:** Validar $P_{\text{min}} \le N_{\text{páginas}} \le P_{\text{max}}$ configurado na regra do item.
3. **Validação Módulo-11 de CPF e CNPJ (`br_validators.py`):**
   * Implementar cálculo matemático exato dos dois dígitos verificadores de CPF ($11$ dígitos, rejeitando sequências repetidas como `111.111.111-11`) e CNPJ ($14$ dígitos, pesos $[5,4,3,2,9,8,7,6,5,4,3,2]$ e $[6,5,4,3,2,9,8,7,6,5,4,3,2]$):

   $$
   d_k = \begin{cases} 0, & \text{se } \left(\sum_{i=1}^{m} n_i \cdot w_i \right) \bmod 11 < 2 \\ 11 - \left(\left(\sum_{i=1}^{m} n_i \cdot w_i \right) \bmod 11\right), & \text{caso contrário} \end{cases}
   $$

   * Quando a regra do item marcar `must_match_target_tax_id = True` e o PDF possuir camada de texto nativa ($\ge 30$ caracteres extraídos), normalizar pontuação e verificar se os dígitos do `target_tax_id` do cliente constam no documento; caso haja apenas outro CPF/CNPJ válido diferente do titular, reprovar com `TAX_ID_MISMATCH`.
4. **Palavras-Chave Obrigatórias e Recência Temporal (`max_age_days`):**
   * Se `required_keywords` estiver preenchido (ex: `["CERTIDAO", "NEGATIVA"]` ou `["ENERGIA", "AGUA", "INTERNET", "CONTA", "FATURA", "VENCIMENTO"]`), exigir presença insensível a acentos/caixa de pelo menos 1 termo do grupo obrigatório.
   * Se `max_age_days` estiver definido (ex: $90$ dias para Comprovante de Endereço ou Certidão), extrair datas em formatos brasileiros (`DD/MM/AAAA` e `DD de <mês> de AAAA`) do texto do PDF e verificar se a data válida mais recente $D_{\text{doc}}$ satisfaz:

   $$
   0 \le \left(D_{\text{hoje}} - D_{\text{doc}}\right)_{\text{dias}} \le \text{max\_age\_days} + 35
   $$

   *(margem superior de $+35$ dias nos casos em que a fatura traz data de vencimento no mês seguinte; se todas as datas encontradas no documento forem mais antigas que `max_age_days`, reprovar com `DOCUMENT_EXPIRED`).*

### 3.3 Entidades do Banco (`entities.py`)

1. **`PlaybookTemplate`**: `id`, `slug` (único), `name`, `sector` (`"CONTABIL"`, `"IMOBILIARIO"`, `"RH_ADMISSAO"`, `"DESPACHANTE"`), `description`, `is_active` (`bool`).
2. **`RequirementRule`**:
   * `id`, `template_id`, `code` (ex: `"DOC_IDENTIDADE"`, `"COMP_ENDERECO"`, `"CND_FEDERAL"`), `title`, `instructions`, `sort_order`.
   * `allowed_formats` (`"IMAGE_ONLY"` | `"PDF_ONLY"` | `"PDF_OR_IMAGE"`), `min_pages` (`int`, default `1`), `max_pages` (`int`, default `10`), `min_sharpness_score` (`int`, default `85`), `must_match_target_tax_id` (`bool`), `required_keywords_csv` (string separada por `|`, opcional), `max_age_days` (`int`, opcional).
3. **`CollectionRequest`**:
   * `id`, `protocol_code` (sequencial amigável, ex: `COL-2026-0001`), `public_token` (`UUID4` único indexado), `template_id`, `client_name`, `client_email_or_phone`, `target_tax_id` (CPF ou CNPJ apenas dígitos, validado no Módulo-11), `status` (`"PENDING_CLIENT"`, `"READY_FOR_REVIEW"`, `"COMPLETED_ARCHIVED"`), `blocked_attempts_count` (`int`, contador de retrabalhos evitados!), `created_at`, `completed_at`.
4. **`SubmittedItem`**:
   * Chave única composta: `(request_id, rule_id)`.
   * Campos: `status` (`"MISSING"`, `"VALIDATED"`), `original_filename`, `canonical_filename`, `stored_path`, `mime_type`, `size_bytes`, `file_sha256` (64 chars), `sharpness_score` (`int` opcional), `brightness_score` (`int` opcional), `page_count` (`int`), `detected_tax_id` (`str` opcional), `detected_doc_date` (`str` opcional), `validated_at`.
5. **`ValidationAttemptLog`** (Telemetria de "Cobranças Evitadas"):
   * `id`, `request_id`, `rule_id`, `attempted_filename`, `passed` (`bool`), `rejection_code` (`"OK"`, `"IMAGE_BLURRY"`, `"IMAGE_TOO_DARK"`, `"IMAGE_OVEREXPOSED"`, `"LOW_RESOLUTION"`, `"PDF_PASSWORD_PROTECTED"`, `"INVALID_PAGE_COUNT"`, `"TAX_ID_MISMATCH"`, `"MISSING_REQUIRED_KEYWORDS"`, `"DOCUMENT_EXPIRED"`, `"INVALID_FILE_SIGNATURE"`), `rejection_reason_ptbr`, `measured_metrics_json`, `attempted_at`.

## 4. Especificação dos Módulos Core

### Módulo A: `scripts/generate_test_docs.py` (Gerador Determinístico de Arquivos de Prova)

Criar script Python puro (`Pillow` + `fpdf2` + `pypdf`) que gera na pasta `sample_docs/` um conjunto completo de arquivos reais para testes automatizados e para o simulador de 1 clique na interface:

1. `rg_nitido_valido.jpg`: Imagem $1200 \times 800\text{ px}$ com bordas nítidas de alto contraste, texto legível e excelente iluminação ($\sigma_L^2 > 350$).
2. `rg_borrado_invalido.jpg`: Mesma imagem submetida a filtro intenso `ImageFilter.GaussianBlur(radius=9)` ($\sigma_L^2 < 25$ -> deve reprovar em `IMAGE_BLURRY`).
3. `rg_escuro_invalido.jpg`: Imagem subexposta com luminância média $\mu_Y < 25$ (-> deve reprovar em `IMAGE_TOO_DARK`).
4. `comprovante_residencia_valido.pdf`: PDF de fatura de energia emitido na data atual contendo o CPF válido do cliente demo (`target_tax_id`) e palavras-chave de endereço.
5. `comprovante_vencido_2023.pdf`: PDF de conta de energia datado de `10/03/2023` (-> deve reprovar em `DOCUMENT_EXPIRED` para regra de $90$ dias).
6. `fatura_protegida_senha.pdf`: PDF criptografado via `pypdf.PdfWriter.encrypt("1234")` (-> deve reprovar em `PDF_PASSWORD_PROTECTED`).
7. `certidao_outro_cpf.pdf`: PDF válido mas pertencente a um CPF diferente do titular da solicitação (-> deve reprovar em `TAX_ID_MISMATCH`).

### Módulo B: `dossier_packager/exporter.py` (Empacotador `.ZIP` + Certificado `.PDF`)

Quando solicitado pelo analista em `/api/requests/{id}/export-zip`:

1. Gerar em memória (`BytesIO`) via `fpdf2` o documento **`00_CERTIFICADO_CONFORMIDADE.pdf`** contendo:
   * Cabeçalho do Protocolo, Nome do Cliente, CPF/CNPJ validado, Template aplicado e Data/Hora de Fechamento.
   * Tabela de Auditoria listando cada documento entregue, nome padronizado, quantidade de páginas, score de nitidez/luminosidade ou validação de texto/data e o hash `SHA-256` individual.
   * Resumo de Eficiência Operacional: quantas tentativas inválidas foram barradas automaticamente pelo portal antes de chegar à mesa do analista.
2. Montar um arquivo `.ZIP` em memória contendo `00_CERTIFICADO_CONFORMIDADE.pdf` mais todos os arquivos validados renomeados de forma limpa e ordenada: `{ordem:02d}_{RULE_CODE}_{TAX_ID}.{ext}`.

## 5. Contratos de API REST (FastAPI)

* `GET /api/health` -> `{"status": "ok"}`
* `POST /api/demo/seed` -> Executa geração de `sample_docs/` caso ainda não existam, popula 3 Templates B2B (*Admissão CLT Zero-Papel*, *Locação Imobiliária Express*, *Abertura de Empresa Simples Nacional*) e cria 3 solicitações realistas com logs de rejeição automática já registrados. Executar automaticamente no startup se o banco estiver vazio!
* `GET /api/templates` & `POST /api/templates` -> Lista templates com suas regras `RequirementRule` e permite criar novos checklists customizados.
* `GET /api/requests`, `POST /api/requests`, `GET /api/requests/{id}`, `PATCH /api/requests/{id}/status` -> Gestão das solicitações de coleta + KPIs do escritório (Pacotes 100% Prontos, Aguardando Cliente, Total de Arquivos Ruins Barrados Automaticamente, Horas de Retrabalho Economizadas estimadas a $8\text{ min}$ por arquivo inválido barrado).
* `GET /api/requests/{id}/export-zip` -> Download binário `application/zip` com os arquivos padronizados + Certificado PDF.
* `GET /api/public/c/{public_token}` -> Retorna checklist público da solicitação, instruções de cada item, status atual de entrega e metadados seguros (sem expor dados internos de outros clientes).
* `POST /api/public/c/{public_token}/rules/{rule_id}/upload` -> `multipart/form-data` recebendo o arquivo. Executa todo o pipeline determinístico:
  * Se **reprovado**: incrementa `blocked_attempts_count`, grava `ValidationAttemptLog`, NÃO aceita o item e retorna `HTTP 422` estruturado com `{ "passed": false, "rejection_code": "...", "message_ptbr": "...", "metrics": {...} }`.
  * Se **aprovado**: calcula `SHA-256`, salva arquivo, faz upsert em `SubmittedItem` como `"VALIDATED"`, verifica se todos os itens obrigatórios da solicitação foram concluídos (promovendo automaticamente `CollectionRequest.status` para `"READY_FOR_REVIEW"`) e retorna `HTTP 200` com `{ "passed": true, "item": {...}, "request_completed": bool }`.
* `GET /api/public/samples` & `GET /api/public/samples/{filename}` -> Serve os arquivos de `sample_docs/` para que qualquer avaliador possa testar os bloqueios em 1 clique direto na interface do cliente!

## 6. Experiência de Usuário (Frontend Next.js)

Design System Híbrido **Sens Labs** (estritamente preservado nas refatorações): **Portão de Entrada (`AuthLayout.tsx` / `/login`)** em Dark Mode metálico (`obsidian`/`graphite`, `blueprint-grid`, hairline e corner brackets) e **Chão de Fábrica (`DashboardLayout.tsx` + painéis internos)** em Light Mode técnico de alta precisão (`bg-slate-50`, superfícies `bg-zinc-100`, cards `bg-white border-slate-200`, geometria seca `rounded-md`/`rounded-sm` sem `rounded-xl`/`rounded-2xl`/`rounded-full`, ações primárias `bg-obsidian text-ice`, `Space Grotesk` + `Inter` + `JetBrains Mono tabular-nums` em protocolos/hashes/CPFs e badges corporativos dessaturados):

1. **Dashboard do Escritório (`/`):**
   * 4 KPIs de Alto Impacto: **Dossiês Prontos p/ Baixar** (destaque verde dessaturado), **Coletas em Andamento**, **Envios Ruins Barrados Sozinhos** (destaque técnico `obsidian` mostrando o valor "Zero-Cobrança" na prática) e **Tempo de Analista Poupado**.
   * Tabela de solicitações com barra de progresso (`3/3 itens validados`), botão rápido para copiar o Link do Cliente, botão de WhatsApp pré-formatado e download direto do `.ZIP`.

2. **Detalhe da Coleta para o Analista (`/requests/[id]`):**
   * Lista dos documentos validados com métricas técnicas (ex: *"Nitidez: 412 (Ótima) • CPF Conferido • SHA-256: 8f3a..."*).
   * Painel **"Radar Zero-Cobrança (Tentativas Barradas pelo Portal)"**: linha do tempo mostrando tudo que o cliente tentou subir errado e o próprio sistema já recusou e orientou sem tomar 1 segundo do escritório.
   * Botão primário em destaque: **"Baixar Pacote Renomeado + Protocolo (.ZIP)"**.

3. **Portal Público do Cliente (`/c/[token]` — Mobile-First):**
   * Cabeçalho acolhedor mostrando progresso (`Faltam 2 documentos para concluir`) e selo de ambiente seguro.
   * Para cada item exigido (`SmartDocumentSlot`):
     * Assim que o usuário seleciona/fotografa um arquivo, roda primeiro o **`client-prevalidator.ts`** (no próprio navegador) exibindo um feedback instantâneo de leitura óptica e em seguida confirma no servidor.
     * Se reprovado, mostra um alerta claro e amigável explicando **o que aconteceu** e **como resolver em 10 segundos** (ex: *"Detectamos que este PDF está protegido por senha bancária. Exporte a versão aberta ou digite a senha antes de salvar como PDF"*).
   * **Barra de Simulação Rápida (`TestSamplePicker`):** Um painel discreto expansível *"Modo Demonstração: Testar Validador com 1 Clique"* que injeta diretamente no slot os arquivos reais de `sample_docs/` (*Foto Borrada*, *Foto Escura*, *PDF com Senha*, *Comprovante Vencido* e *Documento Válido*) para comprovar o motor funcionando ao vivo em segundos.

## 7. Sequência de Execução Passo a Passo (Checklist do Agente)

Execute rigorosamente nesta ordem sem pular etapas:

### Fase 1: Bootstrap, Gerador de Documentos de Teste & Motores Forenses

* [ ] Criar estrutura completa do monorepo (`backend/`, `frontend/`, `scripts/`, `sample_docs/`).
* [ ] Configurar `backend/pyproject.toml` (ou `requirements.txt` + `.venv`) com `fastapi`, `uvicorn`, `sqlmodel`, `pillow`, `numpy`, `pypdf`, `fpdf2`, `python-multipart`, `pytest`, `httpx`.
* [ ] Implementar e executar `scripts/generate_test_docs.py` gerando todos os 7 arquivos reais (bons e defeituosos) em `sample_docs/`.
* [ ] Implementar `image_forensics/analyzer.py` (magic bytes, resolução, luminância e variância Laplaciana em `numpy`) e `pdf_inspector/` (`pdf_reader.py` + `br_validators.py` com Módulo-11 de CPF/CNPJ, palavras-chave sem acento e validação de recência de datas PT-BR).
* [ ] Escrever e aprovar testes unitários `test_br_validators.py`, `test_image_forensics.py` e `test_pdf_inspector.py` provando matematicamente que cada arquivo defeituoso de `sample_docs/` dispara exatamente o código de rejeição esperado e os arquivos bons passam com folga.

### Fase 2: Banco de Dados, Empacotador ZIP/PDF, Seed & API FastAPI

* [ ] Implementar `app/models/entities.py`, `app/db.py`, `app/modules/dossier_packager/exporter.py` e `app/seed.py`.
* [ ] Implementar todas as rotas REST (`routes_templates`, `routes_requests`, `routes_portal`).
* [ ] Escrever `tests/test_e2e_portal_flow.py` validando o fluxo completo:
  1. Criar uma nova `CollectionRequest` para um CPF válido (e garantir erro HTTP 422 se tentar criar para um CPF com dígito verificador inválido).
  2. Tentar subir no portal público: foto borrada -> recebe `422 IMAGE_BLURRY`; PDF com senha -> recebe `422 PDF_PASSWORD_PROTECTED`; comprovante vencido -> recebe `422 DOCUMENT_EXPIRED`; verificar que `blocked_attempts_count == 3` no painel do analista.
  3. Subir os documentos válidos de cada regra -> verificar transição automática da solicitação para `"READY_FOR_REVIEW"`.
  4. Baixar `/api/requests/{id}/export-zip`, abrir o arquivo `.ZIP` via módulo `zipfile` no teste e comprovar a presença de `00_CERTIFICADO_CONFORMIDADE.pdf` (`%PDF-`) e dos documentos renomeados no padrão canônico.
* [ ] Rodar `pytest -v` e garantir **100% de aprovação**.

### Fase 3: Frontend Next.js Completo (Painel B2B + Portal Público com Pré-Scanner Canvas)

* [ ] Inicializar `frontend/` com Next.js 14+ App Router, TypeScript estrito, Tailwind CSS e `lucide-react`.
* [ ] Implementar `src/lib/br-docs.ts`, `src/lib/client-prevalidator.ts` (incluindo convolução Laplaciana no `<canvas>` do browser e inspeção de bytes `%PDF` / `/Encrypt`) e `src/lib/api.ts` (`NEXT_PUBLIC_API_URL=http://localhost:8000`).
* [ ] Construir todas as páginas (`/`, `/requests/new`, `/requests/[id]`, `/templates` e `/c/[token]` com o `TestSamplePicker` integrado).
* [ ] Rodar `npm run build` (e `tsc --noEmit`) garantindo **zero erros de compilação ou tipagem**.

### Fase 4: Orquestração Local & Smoke Test E2E

* [ ] Criar `Makefile` e `docker-compose.yml` na raiz para subir backend (`:8000`) e frontend (`:3000`) com um único comando.
* [ ] Subir o backend em background, executar smoke tests reais contra `/api/health`, `/api/requests`, `/api/public/c/{token}`, `/api/public/samples` e download de `/api/requests/1/export-zip`, verificando HTTP 200 e validade estrutural do pacote `.ZIP`.
* [ ] Gerar `README.md` claro documentando os 2 comandos de inicialização, as fórmulas ópticas/matemáticas de pré-validação e como demonstrar os bloqueios automáticos em 30 segundos.

## 8. Critérios de Aceite Final (Definition of Done)

O trabalho só estará concluído quando TODOS os itens abaixo forem verdadeiros:

1. `pytest` passa 100% dos testes unitários, forenses de imagem/PDF e E2E no `backend/`.
2. `npm run build` compila sem qualquer erro de TypeScript ou lint no `frontend/`.
3. Zero dependência de binários externos frágeis (`tesseract`, `poppler`, `opencv-python`) ou APIs pagas de LLM.
4. Fotos borradas, escuras, PDFs protegidos por senha, CPFs divergentes e comprovantes vencidos são efetivamente barrados com mensagens claras em português e contabilizados no painel de "Cobranças Evitadas".
5. Quando todos os documentos exigidos passam na validação, a solicitação muda automaticamente para `READY_FOR_REVIEW` e gera um `.ZIP` íntegro contendo os arquivos renomeados e o `00_CERTIFICADO_CONFORMIDADE.pdf` com hashes `SHA-256`.
6. O frontend preserva integralmente o **Design System Híbrido Sens Labs** (`AuthLayout.tsx` Dark Mode + `DashboardLayout.tsx` Light Mode, `tailwind.config.js` com tokens Sens Labs, geometria seca `rounded-md`/`rounded-sm`, tipografia `Space Grotesk` + `Inter` + `JetBrains Mono` e badges dessaturados, com zero `rounded-xl`, `rounded-2xl`, `rounded-full` ou regressão para estética Tailwind genérica).