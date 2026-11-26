# DocCerto — Guia do Usuário, Comercial & Operação (Sens Labs)

## 🎯 Resumo do Escopo

O **DocCerto** é um portal B2B "Zero-Cobrança" de coleta guiada de documentos que **barra fotos tremidas/escuras, PDFs protegidos por senha, comprovantes vencidos e CPFs divergentes antes de chegar à sua equipe**. Cada pacote aprovado é entregue automaticamente renomeado em `.ZIP`, acompanhado de um **Certificado de Conformidade (`.PDF`)** com hashes `SHA-256` e governança **LGPD** integrada.

---

## 👤 Perfil do Usuário

- **Para quem é:** Escritórios de Contabilidade, Departamentos Pessoais (Admissão CLT / RH), Imobiliárias (Análise de Locação PF/PJ) e Despachantes Documentais.
- **Qual dor resolve:** Analistas perdem horas diárias no WhatsApp abrindo fotos borradas de CNH/RG, contas de luz de anos anteriores, faturas bancárias bloqueadas por senha ou documentos emitidos no CPF de terceiros. O DocCerto transfere 100% dessa triagem para uma dupla barreira automática (navegador do cliente + auditoria determinística no servidor), eliminando cobranças manuais e padronizando os arquivos para importação direta no ERP/folha.

---

## 🚀 Passo a Passo de Uso

### 1. Acesso ao Painel Multi-Tenant
1. Acesse a plataforma em `/` e clique em **Criar Conta B2B** (`/signup`) para provisionar seu escritório isolado (já vem com playbook padrão configurado), ou clique em **Entrar** (`/login`).
2. **Atalho de Avaliação:** Para explorar imediatamente uma conta já populada, clique em **"Testar Painel Demo (1 Clique)"** na página inicial ou **"Acesso Rápido: Entrar com Escritório Demo (1 Clique)"** no login.

### 2. Escolha ou Personalização do Template (Playbook)
- Em **Templates & Regras** (`/templates`), utilize os playbooks prontos (*Admissão CLT Zero-Papel*, *Locação Imobiliária Express*, *Abertura de Empresa Simples Nacional*) ou crie novos definindo:
  - Formato exigido (`IMAGE_ONLY`, `PDF_ONLY` ou `PDF_OR_IMAGE`);
  - Nitidez mínima Laplaciana (padrão `85`);
  - Conferência matemática Módulo-11 do CPF/CNPJ do titular;
  - Janela máxima de emissão (ex.: `90 dias` para comprovante de endereço);
  - Palavras-chave obrigatórias e permissão de **Revisão Assistida** para PDFs escaneados sem camada de texto.

### 3. Geração do Link Único de Coleta (`/requests/new`)
1. Clique em **Gerar Novo Link** (`/requests/new`).
2. Selecione o Template, informe Nome/Razão Social, WhatsApp/E-mail e o **CPF ou CNPJ do cliente** (validado em tempo real no Módulo-11).
3. Envie o link gerado (`/c/[token]`) via botão direto de **WhatsApp** ou copie a URL. O cliente **não precisa criar conta nem senha**.

### 4. Experiência do Cliente no Portal Público (`/c/[token]`)
- Ao selecionar ou fotografar um arquivo no celular, o **pré-validador HTML5 `<canvas>`** verifica foco, exposição e estrutura PDF em menos de $300\text{ ms}$, e o servidor FastAPI revalida 100% das regras físicas, datas e CPF/CNPJ:
  - **Arquivo ruim:** É recusado na hora com instrução prática (*"Como resolver em 10 segundos"*), incrementando o contador de **Cobranças Evitadas**.
  - **PDF escaneado sem texto (quando permitido):** Passa na checagem de nitidez e vai para **Revisão Assistida**, permitindo ao analista aprovar ou recusar com 1 clique em `/requests/[id]`.
  - **Modo Demonstração no Portal:** Expanda **"Modo Demonstração: Testar Validador com 1 Clique"** no topo de `/c/[token]` para simular todos os bloqueios (*Foto Borrada*, *Foto Escura*, *PDF com Senha*, *PDF Vencido*, *CPF de Terceiro*) ou preencher todos os documentos válidos em 1 clique.

### 5. Conferência, Dossiê `.ZIP` & Governança LGPD (`/requests/[id]` e `/lgpd`)
- Quando todos os itens são homologados, a solicitação muda automaticamente para **`READY_FOR_REVIEW`** (*Pronto p/ Baixar*).
- No detalhe (`/requests/[id]`), confira o **Radar Zero-Cobrança** (linha do tempo de envios ruins barrados), gere mensagens inteligentes de WhatsApp para itens ainda pendentes e clique em **Baixar Pacote Renomeado + Protocolo (.ZIP)** para obter:
  - `00_CERTIFICADO_CONFORMIDADE.pdf` com protocolo, métricas técnicas e hashes `SHA-256`;
  - Todos os arquivos padronizados (`01_DOC_IDENTIDADE_52998224725.jpg`, `02_COMP_ENDERECO_52998224725.pdf`, etc.).
- Em **LGPD & Expurgo** (`/lgpd`), configure o prazo de retenção (padrão `30 dias`) para remoção automática dos binários preservando os protocolos e hashes `SHA-256`.

---

## 💳 Fluxo de Pagamento (Mercado Pago)

O DocCerto libera o cadastro, a criação de links e a pré-validação dos clientes no modo **Trial**, protegendo a exportação oficial do **Pacote `.ZIP` + Certificado `SHA-256`** com Paywall Server-Side (`HTTP 402`) até a ativação do **Plano Pro B2B (padrão R$ 97,00/mês, configurável via variável de ambiente `PLAN_PRICE_CENTS` em centavos inteiros, ex.: `9700`)**:

1. **Transparência de Preço e Retorno:** O banner do painel e a janela de checkout exibem dinamicamente o valor mensal configurado em `PLAN_PRICE_CENTS` (padrão **R$ 97,00/mês**) junto ao total de envios ruins já barrados e minutos de analista economizados.
2. **Pix Transparente (Mercado Pago):**
   - Ao clicar em **Desbloquear Plano Pro** ou tentar baixar um `.ZIP`, escolha **"Gerar QR Code Pix Instantâneo (Mercado Pago)"**.
   - Escaneie o **QR Code** gerado ou copie o código **Pix Copia e Cola**. O painel consulta a confirmação automaticamente a cada 4 segundos e libera todos os downloads `.ZIP` assim que o Webhook (`HMAC-SHA256`) confirmar o pagamento. *(Em ambiente local `localhost`, há o botão auxiliar de simulação de confirmação Pix para testes de QA).*
3. **Cartão de Crédito em até 12x (Mercado Pago Checkout Pro):**
   - Clique em **"Pagar com Cartão em até 12x (Checkout Pro)"** para ser redirecionado ao ambiente oficial do Mercado Pago e ativar o plano após aprovação.

---

## 💡 Dicas de Otimização

- **Use o Botão de Cobrança Inteligente WhatsApp:** Se um cliente travar em alguma pendência, clique em **"Gerar Mensagem de Cobrança WhatsApp"** dentro de `/requests/[id]`. O texto já vem pronto citando exatamente o que falta e o motivo técnico da última recusa.
- **Mantenha a Revisão Assistida ativa para Contas de Consumo:** Alguns bancos ou concessionárias geram PDFs sem camada de texto selecionável (somente imagem). Com `allow_scanned_pdf_assisted_review` ativo, o DocCerto garante que a imagem está nítida antes de encaminhá-la para aprovação rápida do analista.
- **Ative o Expurgo Automático LGPD:** Reduza passivos jurídicos mantendo a janela de retenção alinhada ao fechamento do seu processo (ex.: `15` ou `30 dias`). Mesmo após o expurgo físico dos arquivos, o `00_CERTIFICADO_CONFORMIDADE.pdf` continua registrando todos os hashes `SHA-256` que comprovam a autenticidade dos documentos coletados.

---

## ⚙️ Referência Técnica Rápida (Ambiente Local & QA)

```powershell
# 1. Backend (FastAPI + SQLite offline-ready na porta :8000)
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000

# 2. Frontend (Next.js 14 App Router na porta :3000)
cd frontend
npm run dev
```

Para executar a suíte de testes automatizados (`pytest`) e o build de produção do frontend:

```powershell
# Backend (33 testes: forense de imagem, PDF, Módulo-11, LGPD, Multi-Tenant e Mercado Pago)
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend
cd frontend
npx tsc --noEmit
npm run build
```
