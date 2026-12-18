import { Link } from "react-router-dom";
import { puestosConEmpate } from "../../lib/ranking";
import { InstalarApp } from "../../components/handball/InstalarApp";
import { InvitacionInscripcion } from "../../components/inscripcion/InvitacionInscripcion";
import { partidosApi } from "../../api/partidosApi";
import { estadisticasApi } from "../../api/estadisticasApi";
import { galeriaApi } from "../../api/galeriaApi";
import type {
  GaleriaFoto,
  Goleador,
  Partido,
  PosicionFila,
} from "../../api/types";
import type { Categoria } from "../../api/types";
import { CATEGORIAS, CATEGORIA_LABEL } from "../../api/types";
import { useAsync } from "../../hooks/useAsync";
import { useState } from "react";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { LoadingState } from "../../components/ui/LoadingState";
import { ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../components/ui/EmptyState";
import { Reveal } from "../../components/ui/Reveal";
import { MatchCard } from "../../components/handball/MatchCard";
import { TeamCrest } from "../../components/handball/TeamCrest";
import { LlaveFinal } from "../../components/handball/LlaveFinal";
import { FilterPills } from "../../components/ui/FilterPills";
import { GRUPO_FASE_FINAL } from "../../lib/fases";
import { iniciales, formatFecha } from "../../lib/format";
import { useAutoRefresco } from "../../hooks/useAutoRefresco";

interface HomeStats {
  equipos: number;
  jugados: number;
  goles: number;
}

interface HomeData {
  enVivo: Partido[];
  proximos: Partido[];
  faseFinal: Partido[];
  posiciones: PosicionFila[];
  goleadores: Goleador[];
  fotos: GaleriaFoto[];
  heroFoto: string | null;
  stats: HomeStats;
  categorias: Categoria[];
  fechaInicio: string | null;
  fechaFin: string | null;
}

export function HomePage() {
  const { data, loading, error, reload, refrescar } = useAsync<HomeData>(async () => {
    // Los contadores y el rango de fechas salen de /estadisticas/resumen. Antes
    // se bajaba el fixture completo y la lista de equipos solo para contarlos:
    // ~103 KB para mostrar tres números y dos fechas.
    const [enVivo, programados, faseFinal, posiciones, goleadores, fotos, resumen] =
      await Promise.all([
        partidosApi.list({ estado: "EN_CURSO" }),
        partidosApi.list({ estado: "PROGRAMADO" }),
        // Solo los de la fase final (semis, final…), para el dibujo de la llave.
        partidosApi.list({ grupo: GRUPO_FASE_FINAL }).catch(() => [] as Partido[]),
        estadisticasApi.posiciones(),
        estadisticasApi.goleadores(undefined, 8),
        galeriaApi.list().catch(() => []),
        estadisticasApi.resumen(),
      ]);

    // Se filtra sobre CATEGORIAS para conservar el orden canónico.
    const categorias = CATEGORIAS.filter((c) => resumen.categorias.includes(c));

    return {
      enVivo,
      proximos: programados.slice(0, 4),
      faseFinal,
      posiciones, // completa: se agrupa por categoría/grupo en el resumen
      goleadores,
      fotos: fotos.slice(0, 6),
      heroFoto: fotos[0]?.image_url ?? null,
      stats: {
        equipos: resumen.equipos,
        jugados: resumen.partidos_jugados,
        goles: resumen.goles,
      },
      categorias,
      fechaInicio: resumen.fecha_inicio,
      fechaFin: resumen.fecha_fin,
    };
  }, []);

  useAutoRefresco(refrescar);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const esVivo = data.enVivo.length > 0;
  const destacado = data.enVivo[0] ?? data.proximos[0] ?? null;
  const masPartidos = esVivo ? data.proximos : data.proximos.slice(1);

  return (
    <div className="space-y-14 pb-4">
      {/* 1–4. HERO full-bleed con foto + franja de partido destacado */}
      <Hero esVivo={esVivo} heroFoto={data.heroFoto} destacado={destacado} />

      {/* Invitación a instalar la app (solo si el navegador lo permite). */}
      <InstalarApp className="-mt-6" />

      {/* «Inscribe tu equipo», solo mientras las inscripciones están abiertas. */}
      <InvitacionInscripcion />

      {/* Fallback: si NO hay partido en vivo, presentación del torneo */}
      {!esVivo && (
        <Reveal as="section">
          <SobreTorneo
            categorias={data.categorias}
            equipos={data.stats.equipos}
            fechaInicio={data.fechaInicio}
            fechaFin={data.fechaFin}
          />
        </Reveal>
      )}

      {/* 5. Más partidos */}
      {masPartidos.length > 0 && (
        <Reveal as="section">
          <SectionHead
            eyebrow="Lo que viene"
            titulo="Próximos partidos"
            to="/fixture"
            cta="Ver fixture"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {masPartidos.map((p) => (
              <MatchCard key={p.id} partido={p} clickable desde="/" />
            ))}
          </div>
        </Reveal>
      )}

      {/* Dibujo de la fase final, una categoría a la vez. */}
      {data.categorias.length > 0 && (
        <Reveal as="section">
          <SectionHead eyebrow="Camino al título" titulo="Fase final" to="/fixture" cta="Ver fixture" />
          <FaseFinalHome categorias={data.categorias} partidos={data.faseFinal} />
        </Reveal>
      )}

      {/* Resumen rápido y cifras: sin partidos jugados eran tarjetas vacías y
          tres ceros, que hacían ver la portada abandonada. Aparecen con el
          primer partido finalizado. */}
      {data.stats.jugados > 0 && (
        <Reveal as="section">
          <SectionHead
            eyebrow="El pulso del torneo"
            titulo="Resumen rápido"
            to="/estadisticas"
            cta="Ver estadísticas"
          />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <h3 className="heading mb-3 text-xl text-navy">Goleadores</h3>
              <Card className="p-4">
                {data.goleadores.length === 0 ? (
                  <EmptyState
                    title="Todavía no hay goles"
                    message="Aparecen cuando termine el primer partido."
                  />
                ) : (
                  <MiniGoleadores goleadores={data.goleadores} />
                )}
              </Card>
            </div>
            <div>
              <h3 className="heading mb-3 text-xl text-navy">Posiciones</h3>
              <MiniStandings posiciones={data.posiciones} categorias={data.categorias} />
            </div>
          </div>
        </Reveal>
      )}

      {/* Teaser de galería histórica. Sin fotos no se muestra: seis cuadros
          grises vacíos en la portada se veían a sitio sin terminar. */}
      {data.fotos.length > 0 && (
        <Reveal as="section">
          <SectionHead
            eyebrow="Desde 2017"
            titulo="Galería histórica"
            to="/galeria"
            cta="Ver galería completa"
          />
          <GaleriaTeaser fotos={data.fotos} />
        </Reveal>
      )}

      {/* El torneo en números (reemplaza el CTA genérico por datos útiles) */}
      {data.stats.jugados > 0 && (
        <Reveal as="section">
          <SectionHead eyebrow="El torneo en números" titulo="Estadísticas del torneo" />
          <div className="grid grid-cols-3 gap-3">
            <StatChip valor={data.stats.equipos} label="Equipos" />
            <StatChip valor={data.stats.jugados} label="Partidos jugados" />
            <StatChip valor={data.stats.goles} label="Goles" />
          </div>
        </Reveal>
      )}
    </div>
  );
}

/* ---------------- Fase final ---------------- */

/**
 * Llave de una categoría con pestañas para cambiar. Arranca en la que tiene
 * un partido de fase final en juego; si no, en la del próximo; si no, en la
 * primera.
 */
function FaseFinalHome({ categorias, partidos }: { categorias: Categoria[]; partidos: Partido[] }) {
  const inicial = () => {
    const enJuego = partidos.find((p) => p.estado === "EN_CURSO");
    const proximo = [...partidos]
      .filter((p) => p.estado === "PROGRAMADO")
      .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))[0];
    const c = (enJuego ?? proximo)?.categoria;
    return c && categorias.includes(c) ? c : categorias[0];
  };
  const [categoria, setCategoria] = useState<Categoria>(inicial);

  return (
    <div className="space-y-3">
      <FilterPills<Categoria>
        value={categoria}
        onChange={(v) => v && setCategoria(v)}
        options={categorias.map((c) => ({ value: c, label: CATEGORIA_LABEL[c] }))}
      />
      <LlaveFinal
        categoria={categoria}
        partidos={partidos.filter((p) => p.categoria === categoria)}
        titulo={CATEGORIA_LABEL[categoria]}
        desde="/"
      />
    </div>
  );
}

/* ---------------- Hero ---------------- */

/** Foto de portada del torneo. Vive en frontend/public/ y se sirve desde la raíz. */
const HERO_FOTO = "/hero-mhc.png";

function Hero({
  esVivo,
  heroFoto,
  destacado,
}: {
  esVivo: boolean;
  heroFoto: string | null;
  destacado: Partido | null;
}) {
  const subtitulo = esVivo
    ? "Hay partidos en juego ahora mismo. El resultado de cada uno se publica al terminar."
    : destacado
      ? "El torneo continúa. Consulta el fixture y no te pierdas lo que viene."
      : "Resultados, fixture, equipos y estadísticas. Todo el torneo, en un solo lugar.";

  // Foto oficial del torneo (frontend/public/). Si algún día se prefiere que
  // mande la galería, basta con invertir el orden de este fallback.
  const fondo = HERO_FOTO ?? heroFoto;

  return (
    <section className="relative left-1/2 -mt-6 flex w-screen -translate-x-1/2 flex-col overflow-hidden bg-navy text-cream min-h-[78vh] sm:min-h-[82vh]">
      {/* Fondo: foto real de acción (o degradado si no hay) */}
      <div className="hero-bg absolute inset-0" aria-hidden="true">
        {fondo ? (
          <img
            src={fondo}
            alt=""
            // object-position centrado arriba: en móvil el recorte conserva a
            // los equipos y no se come la foto por el piso.
            className="h-full w-full object-cover object-[center_35%]"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#12212e] via-navy to-[#0a1219]" />
        )}
      </div>
      {/* Overlays para contraste AA del texto (oscurece abajo e izquierda) */}
      <div
        className="absolute inset-0 bg-gradient-to-t from-navy via-navy/80 to-navy/45"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-navy/85 via-navy/40 to-transparent"
        aria-hidden="true"
      />

      {/* Contenido (alineado a la izquierda, contenedor consistente) */}
      <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pt-20 pb-6">
        <div className="max-w-2xl">
          <p
            className="hero-item text-xs font-semibold uppercase tracking-[0.3em] text-gold sm:text-sm"
            style={{ animationDelay: "0ms" }}
          >
            {esVivo ? "En vivo ahora" : "Torneo internacional · Balonmano"}
          </p>
          <h1
            className="hero-item mt-3 text-5xl leading-[0.95] sm:text-7xl"
            style={{ animationDelay: "90ms" }}
          >
            Medellín
            <br />
            Handball Cup
          </h1>
          <p
            className="hero-item mt-4 max-w-lg text-base text-cream/80 sm:text-lg"
            style={{ animationDelay: "180ms" }}
          >
            {subtitulo}
          </p>
          <div
            className="hero-item mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center"
            style={{ animationDelay: "270ms" }}
          >
            <Link
              to="/fixture"
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-gold px-6 py-3 text-base font-semibold text-navy shadow-sm transition-all duration-200 hover:bg-gold-dark hover:shadow-md active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
            >
              Ver Fixture
            </Link>
            <Link
              to="/estadisticas"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-cream/85 transition-colors hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-cream focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
            >
              Ver resultados →
            </Link>
          </div>
        </div>
      </div>

      {/* Franja de partido destacado (above-the-fold) */}
      {destacado && (
        <div className="relative mx-auto w-full max-w-5xl px-4 pb-6">
          <FeaturedStrip partido={destacado} esVivo={esVivo} />
        </div>
      )}
    </section>
  );
}

function FeaturedStrip({
  partido,
  esVivo,
}: {
  partido: Partido;
  esVivo: boolean;
}) {
  const nombre = (lado: "local" | "visitante") =>
    (lado === "local" ? partido.equipo_local : partido.equipo_visitante)?.nombre ??
    `Equipo ${lado}`;

  return (
    <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <div className="flex flex-col items-center gap-1.5 text-center">
          <TeamCrest
            nombre={nombre("local")}
            logoUrl={partido.equipo_local?.logo_url}
            color={partido.equipo_local?.color}
            size="lg"
          />
          <span translate="no" className="line-clamp-2 text-xs font-semibold leading-tight text-cream sm:text-sm">
            {nombre("local")}
          </span>
        </div>

        <div className="flex flex-col items-center px-2 text-center">
          {esVivo ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/25 px-3 py-1 text-xs font-bold uppercase tracking-wide text-red-100">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-300" />
              En vivo
            </span>
          ) : (
            <>
              <span className="heading text-2xl leading-none text-cream sm:text-3xl">
                {partido.hora}
              </span>
              <span className="mt-0.5 text-[10px] uppercase tracking-wide text-cream/60">
                {formatFecha(partido.fecha)}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-col items-center gap-1.5 text-center">
          <TeamCrest
            nombre={nombre("visitante")}
            logoUrl={partido.equipo_visitante?.logo_url}
            color={partido.equipo_visitante?.color}
            size="lg"
          />
          <span translate="no" className="line-clamp-2 text-xs font-semibold leading-tight text-cream sm:text-sm">
            {nombre("visitante")}
          </span>
        </div>
      </div>
      <div className="mt-3 border-t border-white/10 pt-2 text-center">
        <Link
          to="/fixture"
          className="text-sm font-semibold text-gold transition-colors hover:text-gold-dark focus:outline-none focus-visible:underline"
        >
          {esVivo ? "Ver el partido en el fixture" : "Ver todo el fixture"} →
        </Link>
      </div>
    </div>
  );
}

/* ---------------- Fallback e insights ---------------- */

function SobreTorneo({
  categorias,
  equipos,
  fechaInicio,
  fechaFin,
}: {
  categorias: Categoria[];
  equipos: number;
  fechaInicio: string | null;
  fechaFin: string | null;
}) {
  const fechas =
    fechaInicio && fechaFin
      ? fechaInicio === fechaFin
        ? formatFecha(fechaInicio)
        : `${formatFecha(fechaInicio)} — ${formatFecha(fechaFin)}`
      : "Por confirmar";

  return (
    <>
      <SectionHead eyebrow="Bienvenido" titulo="Sobre el torneo" />
      <Card className="p-6">
        <p className="text-sm text-navy/70 sm:text-base">
          La <strong className="text-navy">Medellín Handball Cup</strong> es un
          torneo de balonmano que reúne delegaciones de varias
          ciudades y países. Aquí encuentras el fixture, los equipos, la agenda de
          actividades y las estadísticas del torneo en un solo lugar.
        </p>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <InfoItem label="Fechas" value={fechas} />
          <InfoItem label="Equipos" value={String(equipos)} />
          <InfoItem label="Categorías" value={String(categorias.length || "—")} />
        </div>

        <div className="mt-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy/40">
            Categorías participantes
          </p>
          <div className="flex flex-wrap gap-2">
            {categorias.length ? (
              categorias.map((c) => (
                <Badge key={c} tone="gold">
                  {CATEGORIA_LABEL[c]}
                </Badge>
              ))
            ) : (
              <span className="text-sm text-navy/50">Por confirmar</span>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            to="/fixture"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-gold px-5 py-2.5 text-sm font-semibold text-navy shadow-sm transition-all hover:bg-gold-dark active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-cream"
          >
            Ver Fixture
          </Link>
          <Link
            to="/agenda"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-navy/20 px-5 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-navy/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy"
          >
            Agenda
          </Link>
          <Link
            to="/estadisticas"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-navy/20 px-5 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-navy/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy"
          >
            Estadísticas
          </Link>
        </div>
      </Card>
    </>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-navy/5 p-3 text-center">
      <p className="break-words text-sm font-semibold leading-tight text-navy">{value}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-navy/50">
        {label}
      </p>
    </div>
  );
}

function MiniStandings({
  posiciones,
  categorias,
}: {
  posiciones: PosicionFila[];
  categorias: Categoria[];
}) {
  const cats = categorias.length ? categorias : CATEGORIAS;
  const [cat, setCat] = useState<Categoria>(cats[0]);
  const activa = cats.includes(cat) ? cat : cats[0];
  const filas = posiciones.filter((f) => f.categoria === activa);
  const grupos = Array.from(new Set(filas.map((f) => f.grupo))).sort();

  return (
    <Card className="p-4">
      {/* Tabs de categoría (scroll horizontal en móvil) */}
      <div className="sin-barra -mx-4 mb-3 flex gap-1 overflow-x-auto px-4 pb-1">
        {cats.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            aria-pressed={activa === c}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              activa === c
                ? "bg-navy text-cream"
                : "bg-navy/5 text-navy/70 hover:bg-navy/10"
            }`}
          >
            {CATEGORIA_LABEL[c]}
          </button>
        ))}
      </div>

      {grupos.length === 0 ? (
        <EmptyState title="Sin partidos finalizados" />
      ) : (
        <div className="space-y-3">
          {grupos.map((g) => {
            const top = filas
              .filter((f) => f.grupo === g)
              .sort(
                (a, b) =>
                  b.pts - a.pts ||
                  b.dg - a.dg ||
                  b.gf - a.gf ||
                  a.nombre_equipo.localeCompare(b.nombre_equipo),
              )
              .slice(0, 3);
            return (
              <div key={g}>
                {/* Encabezado con las siglas: antes los puntos salían como
                    un número suelto y no se entendía qué era. */}
                <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-navy/50">
                  <span className="min-w-0 flex-1">Grupo {g}</span>
                  <span className="w-8 text-center" title="Partidos jugados">PJ</span>
                  <span className="w-8 text-center" title="Diferencia de goles">DG</span>
                  <span className="w-8 text-right text-gold-dark" title="Puntos">PTS</span>
                </div>
                <ol className="divide-y divide-navy/5">
                  {top.map((f, i) => (
                    <li
                      key={f.equipo_id}
                      className="flex items-center gap-2 py-2 text-sm"
                    >
                      <span className="w-4 text-center font-display text-base text-navy/40">
                        {i + 1}
                      </span>
                      <span translate="no" className="min-w-0 flex-1 truncate font-medium text-navy">
                        {f.nombre_equipo}
                      </span>
                      <span className="w-8 text-center tabular-nums text-navy/60">{f.pj}</span>
                      <span className="w-8 text-center tabular-nums font-semibold text-navy">
                        {f.dg > 0 ? `+${f.dg}` : f.dg}
                      </span>
                      <span className="heading w-8 text-right text-xl text-gold-dark">
                        {f.pts}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function MiniGoleadores({ goleadores }: { goleadores: Goleador[] }) {
  const top = goleadores.slice(0, 6);
  const puestos = puestosConEmpate(top, (g) => g.goles);
  return (
    <ol className="divide-y divide-navy/5">
      {top.map((g, i) => (
        <li
          key={`${g.jugador_id}-${g.equipo_id}`}
          className="flex items-center gap-3 py-2"
        >
          <span className="w-4 text-center font-display text-navy/40">{puestos[i]}</span>
          {g.foto_url ? (
            <img
              src={g.foto_url}
              alt={g.nombre_jugador}
              className="h-9 w-9 rounded-full border border-navy/10 object-cover"
            />
          ) : (
            <span translate="no" className="flex h-9 w-9 items-center justify-center rounded-full bg-navy/10 text-xs font-semibold text-navy">
              {iniciales(g.nombre_jugador)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p translate="no" className="truncate text-sm font-semibold text-navy">
              {g.nombre_jugador}
            </p>
            <p className="truncate text-xs text-navy/50">
              <span translate="no">{g.nombre_equipo}</span> · {CATEGORIA_LABEL[g.categoria]}
              {g.grupo ? ` · Gr. ${g.grupo}` : ""}
            </p>
          </div>
          <span className="heading text-xl text-gold-dark">{g.goles}</span>
        </li>
      ))}
    </ol>
  );
}

/* ---------------- Piezas ---------------- */

function SectionHead({
  eyebrow,
  titulo,
  to,
  cta,
}: {
  eyebrow: string;
  titulo: string;
  to?: string;
  cta?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-dark">
          {eyebrow}
        </p>
        <h2 className="heading text-3xl text-navy sm:text-4xl">{titulo}</h2>
      </div>
      {to && cta && (
        <Link
          to={to}
          className="text-sm font-semibold text-gold-dark hover:underline"
        >
          {cta} →
        </Link>
      )}
    </div>
  );
}

function StatChip({ valor, label }: { valor: number; label: string }) {
  return (
    <Card className="p-4 text-center">
      <p className="heading text-4xl text-gold-dark sm:text-5xl">{valor}</p>
      <p className="mt-1 text-[11px] uppercase tracking-wide text-navy/60 sm:text-xs">
        {label}
      </p>
    </Card>
  );
}

function GaleriaTeaser({ fotos }: { fotos: GaleriaFoto[] }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {fotos.map((foto) => (
        <Link
          key={foto.id}
          to="/galeria"
          className="group relative aspect-square overflow-hidden rounded-xl bg-navy/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          aria-label={`Galería: ${foto.titulo}`}
        >
          <img
            src={foto.image_url}
            alt={foto.titulo}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
          />
          <span className="absolute inset-0 bg-navy/0 transition-colors duration-200 group-hover:bg-navy/20" />
        </Link>
      ))}
    </div>
  );
}
