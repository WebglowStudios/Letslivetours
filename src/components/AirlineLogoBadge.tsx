"use client";

import React, { useEffect, useState } from "react";
import { resolveAirlineBrand } from "@/lib/airlineLogos";

export function AirlineLogoBadge({
  airline,
  flightNumber,
  logoUrl,
  size = 34,
}: {
  airline?: string;
  flightNumber?: string;
  logoUrl?: string;
  size?: number;
}) {
  const brand = resolveAirlineBrand(airline, flightNumber, logoUrl);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [brand.localImage]);

  if (brand.localImage && !imgFailed) {
    return (
      <div
        title={brand.name}
        style={{
          width: size,
          height: size,
          borderRadius: 8,
          overflow: "hidden",
          flexShrink: 0,
          background: brand.fullBleed ? brand.primaryColor : "#ffffff",
          border: brand.fullBleed ? "1px solid rgba(0,0,0,0.08)" : "1px solid #d4ecf0",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <img
          src={brand.localImage}
          alt={brand.name}
          onError={() => setImgFailed(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </div>
    );
  }

  return (
    <div
      title={brand.name}
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        overflow: "hidden",
        flexShrink: 0,
        background: brand.primaryColor,
        border: `1px solid ${brand.accentColor}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        color: "#ffffff",
        fontWeight: 800,
        fontSize: Math.round(size * 0.36),
        letterSpacing: "-0.02em",
      }}
    >
      <svg
        viewBox="0 0 36 36"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
        aria-hidden="true"
      >
        <polygon points="22,0 36,0 36,16" fill={brand.accentColor} opacity="0.9" />
        <polygon points="0,30 36,22 36,36 0,36" fill="#000000" opacity="0.16" />
      </svg>
      <span style={{ position: "relative", zIndex: 1 }}>{brand.code}</span>
    </div>
  );
}
