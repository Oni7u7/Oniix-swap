import { ImageResponse } from "next/og";

export const alt = "Oniix Swap: cambia tokens en cinco redes con rutas de Uniswap";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Imagen para compartir: losa de ónix en estratos con la veta de cornalina (sin assets externos). */
export default function OpengraphImage() {
  const strata = [
    { top: 70, width: 1200, color: "rgba(238,234,226,0.10)" },
    { top: 118, width: 980, color: "rgba(238,234,226,0.18)" },
    { top: 160, width: 1120, color: "rgba(238,234,226,0.08)" },
    { top: 205, width: 760, color: "#ff6a3d" },
    { top: 248, width: 1040, color: "rgba(238,234,226,0.14)" },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: 72,
          background: "#0a0a0b",
          color: "#eeeae2",
          position: "relative",
        }}
      >
        {strata.map((s) => (
          <div
            key={s.top}
            style={{
              position: "absolute",
              top: s.top,
              right: 0,
              width: s.width,
              height: 3,
              background: s.color,
            }}
          />
        ))}
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 4, color: "#9b978f", marginBottom: 28 }}>
          ONIIX SWAP · 5 REDES · UNISWAP
        </div>
        <div style={{ display: "flex", fontSize: 132, fontWeight: 600, letterSpacing: -6, lineHeight: 0.95 }}>
          Cambia ETH
        </div>
        <div style={{ display: "flex", fontSize: 132, fontWeight: 600, letterSpacing: -6, lineHeight: 0.95 }}>
          por USDC<span style={{ color: "#ff6a3d" }}>.</span>
        </div>
      </div>
    ),
    size
  );
}
