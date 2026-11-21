import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login", "/signup"],
        disallow: ["/c/", "/requests/", "/templates", "/lgpd"],
      },
    ],
    sitemap: "https://doccerto.senslabs.com.br/sitemap.xml",
    host: "https://doccerto.senslabs.com.br",
  };
}
