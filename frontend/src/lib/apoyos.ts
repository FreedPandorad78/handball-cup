/**
 * Patrocinadores y organizaciones que apoyan el torneo (pie de página).
 * Para agregar uno: el logo en `public/apoyos/` (PNG, ~120 px de alto, fondo
 * blanco) y una línea aquí. `url` es opcional: si está, el logo enlaza ahí.
 */
export type Apoyo = { nombre: string; logo: string; ancho: number; alto: number; url?: string };

export const APOYOS: Apoyo[] = [
  { nombre: "Alcaldía de Medellín · Ciencia, Tecnología e Innovación", logo: "/apoyos/alcaldia-medellin-cti.png", ancho: 172, alto: 120 },
  { nombre: "INDER Medellín", logo: "/apoyos/inder.png", ancho: 310, alto: 120 },
  { nombre: "Futuro Vivo", logo: "/apoyos/futuro-vivo.png", ancho: 158, alto: 120 },
  { nombre: "7x24 Los Mercantes", logo: "/apoyos/7x24-los-mercantes.png", ancho: 178, alto: 120 },
  { nombre: "4E Madereca", logo: "/apoyos/4e-madereca.png", ancho: 422, alto: 120 },
  { nombre: "IMA Group", logo: "/apoyos/ima-group.png", ancho: 318, alto: 120 },
];
