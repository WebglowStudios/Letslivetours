export interface AirlineBrandMeta {
  code: string;
  name: string;
  primaryColor: string;
  accentColor: string;
  localImage?: string;
  fullBleed?: boolean;
  aliases: string[];
}

export const AIRLINE_CATALOG: AirlineBrandMeta[] = [
  { code: "6E", name: "IndiGo", primaryColor: "#001B94", accentColor: "#38BDF8", localImage: "/brands/airlines/6E.png", fullBleed: true, aliases: ["indigo", "6e"] },
  { code: "EK", name: "Emirates", primaryColor: "#D71920", accentColor: "#C5A059", localImage: "/brands/airlines/EK.png", fullBleed: true, aliases: ["emirates", "ek"] },
  { code: "AI", name: "Air India", primaryColor: "#F9B65B", accentColor: "#C8102E", localImage: "/brands/airlines/AI.png", fullBleed: true, aliases: ["air india", "airindia", "ai"] },
  { code: "IX", name: "Air India Express", primaryColor: "#E85D04", accentColor: "#511B4E", localImage: "/brands/airlines/IX.png", aliases: ["air india express", "express", "ix"] },
  { code: "QP", name: "Akasa Air", primaryColor: "#FF5B00", accentColor: "#532476", localImage: "/brands/airlines/QP.png", aliases: ["akasa", "akasa air", "qp"] },
  { code: "SG", name: "SpiceJet", primaryColor: "#C0112F", accentColor: "#FBBF24", localImage: "/brands/airlines/SG.png", fullBleed: true, aliases: ["spicejet", "spice jet", "sg"] },
  { code: "UK", name: "Vistara", primaryColor: "#4F0D3F", accentColor: "#C4A46A", localImage: "/brands/airlines/UK.png", fullBleed: true, aliases: ["vistara", "uk"] },
  { code: "QR", name: "Qatar Airways", primaryColor: "#5E0430", accentColor: "#B08D57", localImage: "/brands/airlines/QR.png", fullBleed: true, aliases: ["qatar", "qatar airways", "qr"] },
  { code: "EY", name: "Etihad Airways", primaryColor: "#8A6D29", accentColor: "#D4AF37", localImage: "/brands/airlines/EY.png", aliases: ["etihad", "etihad airways", "ey"] },
  { code: "SQ", name: "Singapore Airlines", primaryColor: "#0F2D52", accentColor: "#F2A900", localImage: "/brands/airlines/SQ.png", aliases: ["singapore", "singapore airlines", "sq"] },
  { code: "FZ", name: "Flydubai", primaryColor: "#F59032", accentColor: "#005DAA", localImage: "/brands/airlines/FZ.png", fullBleed: true, aliases: ["flydubai", "fly dubai", "fz"] },
  { code: "G9", name: "Air Arabia", primaryColor: "#E82B25", accentColor: "#334155", localImage: "/brands/airlines/G9.png", fullBleed: true, aliases: ["air arabia", "airarabia", "g9"] },
  { code: "AK", name: "AirAsia", primaryColor: "#DC2626", accentColor: "#1E293B", localImage: "/brands/airlines/AK.png", aliases: ["airasia", "air asia", "ak", "fd", "i5"] },
  { code: "MH", name: "Malaysia Airlines", primaryColor: "#003B71", accentColor: "#D22630", localImage: "/brands/airlines/MH.png", aliases: ["malaysia", "malaysia airlines", "mh"] },
  { code: "TG", name: "Thai Airways", primaryColor: "#4E148C", accentColor: "#F2A900", localImage: "/brands/airlines/TG.png", aliases: ["thai", "thai airways", "tg"] },
  { code: "LH", name: "Lufthansa", primaryColor: "#05164D", accentColor: "#F9BA00", localImage: "/brands/airlines/LH.png", aliases: ["lufthansa", "lh"] },
  { code: "BA", name: "British Airways", primaryColor: "#0B345E", accentColor: "#D81E05", localImage: "/brands/airlines/BA.png", fullBleed: true, aliases: ["british", "british airways", "ba"] },
  { code: "TK", name: "Turkish Airlines", primaryColor: "#C8102E", accentColor: "#1E293B", localImage: "/brands/airlines/TK.png", aliases: ["turkish", "turkish airlines", "tk"] },
  { code: "WY", name: "Oman Air", primaryColor: "#8B6F4E", accentColor: "#0D9488", localImage: "/brands/airlines/WY.png", aliases: ["oman", "oman air", "wy"] },
  { code: "CX", name: "Cathay Pacific", primaryColor: "#005D4F", accentColor: "#CBD5E1", localImage: "/brands/airlines/CX.png", fullBleed: true, aliases: ["cathay", "cathay pacific", "cx"] },
  { code: "VJ", name: "VietJet Air", primaryColor: "#D91B23", accentColor: "#FACC15", aliases: ["vietjet", "vietjet air", "viet jet", "vj"] },
  { code: "9G", name: "Sun PhuQuoc Airways", primaryColor: "#0F4C81", accentColor: "#F59E0B", aliases: ["sun phuquoc", "sun phu quoc", "sun phuquoc airways", "9g"] },
  { code: "VZ", name: "Thai Vietjet Air", primaryColor: "#C8102E", accentColor: "#FDE047", aliases: ["thai vietjet", "thai vietjet air", "vz"] },
  { code: "VN", name: "Vietnam Airlines", primaryColor: "#005470", accentColor: "#D4AF37", aliases: ["vietnam", "vietnam airlines", "vn"] },
  { code: "PG", name: "Bangkok Airways", primaryColor: "#0284C7", accentColor: "#BAE6FD", aliases: ["bangkok airways", "bangkok", "pg"] },
  { code: "TR", name: "Scoot", primaryColor: "#CA8A04", accentColor: "#0F172A", aliases: ["scoot", "tr"] },
  { code: "OD", name: "Batik Air", primaryColor: "#6D28D9", accentColor: "#F43F5E", aliases: ["batik", "batik air", "malindo", "od", "id"] },
];

export interface ResolvedAirlineBrand {
  code: string;
  name: string;
  primaryColor: string;
  accentColor: string;
  localImage?: string;
  fullBleed?: boolean;
}

export function resolveAirlineBrand(
  airline?: string,
  flightNumber?: string,
  customLogoUrl?: string
): ResolvedAirlineBrand {
  const rawName = (airline || "").trim().toLowerCase();
  const rawNum = (flightNumber || "").trim().toUpperCase();
  const prefixMatch = rawNum.match(/^([A-Z0-9]{2})[\s-]?\d+/);
  const iataPrefix = prefixMatch ? prefixMatch[1].toLowerCase() : "";

  const sorted = [...AIRLINE_CATALOG].sort((a, b) => b.name.length - a.name.length);
  let matched: AirlineBrandMeta | undefined;
  if (rawName) {
    matched = sorted.find(
      (item) =>
        rawName.includes(item.name.toLowerCase()) ||
        item.aliases.some((alias) => alias.length > 1 && rawName.split(/[\s\-()]+/).includes(alias))
    );
  }
  if (!matched && iataPrefix) {
    matched = AIRLINE_CATALOG.find(
      (item) => item.code.toLowerCase() === iataPrefix || item.aliases.includes(iataPrefix)
    );
  }

  if (matched) {
    return customLogoUrl ? { ...matched, localImage: customLogoUrl, fullBleed: false } : matched;
  }

  const cleanAirline = (airline || "").trim();
  const derivedCode =
    iataPrefix.toUpperCase() ||
    cleanAirline
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") ||
    "FL";

  return {
    code: derivedCode.slice(0, 3),
    name: cleanAirline || "Airline",
    primaryColor: "#004d5e",
    accentColor: "#F5A623",
    localImage: customLogoUrl || undefined,
  };
}

function escapeHtmlAttr(val: string): string {
  return String(val || "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] || ch)
  );
}

export function renderAirlineLogoHtml(
  airline?: string,
  flightNumber?: string,
  logoUrl?: string,
  size: number = 32
): string {
  const brand = resolveAirlineBrand(airline, flightNumber, logoUrl);
  if (brand.localImage) {
    const bg = brand.fullBleed ? brand.primaryColor : "#ffffff";
    const border = brand.fullBleed ? "border:none;" : "border:1px solid #d4ecf0;";
    return `<div style="width:${size}px;height:${size}px;border-radius:8px;overflow:hidden;flex-shrink:0;background:${bg};${border}display:flex;align-items:center;justify-content:center;"><img src="${escapeHtmlAttr(brand.localImage)}" alt="${escapeHtmlAttr(brand.name)}" style="width:100%;height:100%;object-fit:cover;display:block;" /></div>`;
  }
  return `<div style="width:${size}px;height:${size}px;border-radius:8px;overflow:hidden;flex-shrink:0;background:${brand.primaryColor};border:1px solid ${brand.accentColor};display:flex;align-items:center;justify-content:center;position:relative;color:#ffffff;font-weight:800;font-size:${Math.round(size * 0.36)}px;letter-spacing:-0.02em;"><svg viewBox="0 0 36 36" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"><polygon points="22,0 36,0 36,16" fill="${brand.accentColor}" opacity="0.9"/></svg><span style="position:relative;z-index:1;">${escapeHtmlAttr(brand.code)}</span></div>`;
}
