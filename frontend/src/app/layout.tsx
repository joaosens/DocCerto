import type { Metadata } from "next";
import logoFavicon from "@/assets/Logo.webp";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

const SITE_URL = "https://doccerto.senslabs.com.br";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "DocCerto — Coleta Guiada de Documentos & Validação por IA | Sens Labs",
    template: "%s | DocCerto • Sens Labs",
  },
  description:
    "Plataforma B2B multi-tenant de coleta guiada de documentos com validação instantânea de nitidez, vencimento e titularidade antes do envio. Elimine cobranças manuais no WhatsApp para RH, DP, Contabilidade e Imobiliárias.",
  keywords: [
    "Coleta guiada de documentos",
    "Validação de documentos por IA",
    "Multi-tenant B2B onboarding",
    "Admissão digital DP",
    "Onboarding de clientes contabilidade",
    "Validação automática CNH RG PDF",
    "Portal de documentos LGPD",
    "Sens Labs DocCerto",
  ],
  authors: [{ name: "Sens Labs Software House", url: "https://senslabs.com.br" }],
  creator: "Sens Labs",
  publisher: "Sens Labs",
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: SITE_URL,
    siteName: "DocCerto by Sens Labs",
    title: "DocCerto — Coleta Guiada de Documentos & Onboarding B2B Zero-Cobrança",
    description:
      "Barre fotos borradas de CNH, PDFs com senha e certidões vencidas direto no navegador em <300ms. Multi-tenant B2B onboarding com certificado SHA-256 e expurgo LGPD.",
    images: [
      {
        url: "/og-image.svg",
        width: 1200,
        height: 630,
        alt: "DocCerto Sens Labs — Cofre Multi-Tenant de Coleta Guiada e Validação Documental",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "DocCerto — Coleta Guiada de Documentos & Validação por IA",
    description:
      "Pare de cobrar CNH borrada e PDF com senha no WhatsApp. Pré-validação instantânea e dossiê padronizado em .ZIP.",
    images: ["/og-image.svg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: logoFavicon.src,
    shortcut: logoFavicon.src,
    apple: logoFavicon.src,
  },
};

const JSON_LD_GRAPH = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://senslabs.com.br/#organization",
      name: "Sens Labs",
      url: "https://senslabs.com.br",
      email: "contato@senslabs.com.br",
      logo: `${SITE_URL}/og-image.svg`,
      description:
        "Software House especializada em engenharia B2B determinística e automação de workflows críticos.",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#software`,
      name: "DocCerto",
      url: SITE_URL,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "pt-BR",
      publisher: {
        "@id": "https://senslabs.com.br/#organization",
      },
      description:
        "Coleta guiada de documentos com validação de documentos por IA e algoritmos determinísticos em multi-tenant B2B onboarding para Departamento Pessoal, Contabilidade e Imobiliárias.",
      keywords:
        "Coleta guiada de documentos, Validação de documentos por IA, Multi-tenant B2B onboarding",
      featureList: [
        "Coleta guiada de documentos sem login para o cliente ou candidato",
        "Validação óptica instantânea de nitidez e luminosidade (CNH e RG)",
        "Auditoria de PDFs com senha, recência de datas e CPF/CNPJ Módulo-11",
        "Isolamento Multi-Tenant B2B e governança de expurgo LGPD com SHA-256",
        "Exportação de dossiê renomeado em .ZIP com Certificado de Conformidade",
      ],
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "BRL",
        availability: "https://schema.org/InStock",
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD_GRAPH) }}
        />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
