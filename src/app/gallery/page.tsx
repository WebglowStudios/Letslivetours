"use client";

import { useState, useEffect } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CarouselModal from "@/components/gallery/CarouselModal";
import ProgressBar from "@/components/ProgressBar";

interface GalleryImage {
  _id: string;
  url: string;
  caption: string;
  group?: string;
}

const DEFAULT_GROUP = "General";

function normalizeGroup(group?: string): string {
  const trimmed = (group || "").trim();
  return trimmed || DEFAULT_GROUP;
}

function formatGroupLabel(group: string, hasMultipleGroups: boolean): string {
  if (group === DEFAULT_GROUP) {
    return hasMultipleGroups ? "More Moments" : "Featured Memories";
  }
  return group;
}

export default function GalleryPage() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [carouselState, setCarouselState] = useState<{
    list: GalleryImage[];
    index: number;
  } | null>(null);

  useEffect(() => {
    const fetchImages = async () => {
      try {
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
        const res = await fetch(`${baseUrl}/gallery?activeOnly=true`);
        const data = await res.json();
        if (data.status === "success" && Array.isArray(data.data)) {
          setImages(data.data);
        }
      } catch (error) {
        console.error("Failed to fetch gallery:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchImages();
  }, []);

  // Named collections first alphabetically, fallback "General" last
  const groups = Array.from(new Set(images.map((img) => normalizeGroup(img.group)))).sort((a, b) => {
    if (a === DEFAULT_GROUP && b !== DEFAULT_GROUP) return 1;
    if (b === DEFAULT_GROUP && a !== DEFAULT_GROUP) return -1;
    return a.localeCompare(b);
  });

  const hasMultipleGroups = groups.length > 1;

  const renderCollectionHeader = (eyebrow: string, title: string, rightContent: React.ReactNode) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 12,
        marginBottom: 24,
        paddingBottom: 14,
        borderBottom: "1.5px solid var(--line2)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: "50%",
            background: "var(--iv2)",
            color: "var(--gn)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <span className="material-symbols-rounded" style={{ fontSize: 21 }}>
            photo_library
          </span>
        </div>
        <div>
          <div
            className="syne"
            style={{
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: 2.5,
              textTransform: "uppercase",
              color: "var(--cu)",
            }}
          >
            {eyebrow}
          </div>
          <h2
            className="serif"
            style={{
              fontSize: "clamp(22px, 2.5vw, 28px)",
              fontWeight: 700,
              color: "var(--ink)",
              margin: "2px 0 0",
              lineHeight: 1.2,
            }}
          >
            {title}
          </h2>
        </div>
      </div>
      {rightContent}
    </div>
  );

  const renderPhotoCountBadge = (count: number) => (
    <span
      style={{
        fontSize: 12,
        fontWeight: 700,
        fontFamily: "var(--font-jakarta), sans-serif",
        color: "var(--gn)",
        background: "rgba(0, 77, 94, 0.08)",
        padding: "6px 14px",
        borderRadius: 20,
        letterSpacing: "0.02em",
      }}
    >
      {count} {count === 1 ? "Photo" : "Photos"}
    </span>
  );

  const renderCard = (img: GalleryImage, index: number, groupList: GalleryImage[]) => {
    const groupKey = normalizeGroup(img.group);
    const showGroupTag = hasMultipleGroups && selectedCategory === "ALL" && groupKey !== DEFAULT_GROUP;

    return (
      <div
        key={img._id}
        className="gallery-card group"
        onClick={() => setCarouselState({ list: groupList, index })}
        style={{
          position: "relative",
          height: 290,
          borderRadius: "var(--r-xl)",
          overflow: "hidden",
          cursor: "pointer",
          background: "var(--iv2)",
          boxShadow: "0 10px 30px rgba(0, 77, 94, 0.08)",
          border: "1px solid rgba(0, 77, 94, 0.08)",
          transition: "transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.35s ease",
        }}
      >
        <img
          src={img.url}
          alt={img.caption || `${groupKey !== DEFAULT_GROUP ? groupKey : "LetsLive trip"} photo`}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
            transition: "transform 0.65s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
          className="group-hover:scale-105"
          loading="lazy"
        />

        {/* Light bottom vignette — stronger only when caption exists or on hover */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: img.caption
              ? "linear-gradient(to top, rgba(0, 20, 28, 0.78) 0%, rgba(0, 20, 28, 0.16) 45%, transparent 75%)"
              : "linear-gradient(to top, rgba(0, 20, 28, 0.36) 0%, transparent 45%)",
            pointerEvents: "none",
            transition: "opacity 0.3s ease",
          }}
        />

        {/* Named destination/tour pill only when distinct from default */}
        {showGroupTag && (
          <div
            style={{
              position: "absolute",
              top: 14,
              left: 14,
              background: "rgba(0, 20, 28, 0.62)",
              backdropFilter: "blur(6px)",
              WebkitBackdropFilter: "blur(6px)",
              border: "1px solid rgba(255, 255, 255, 0.2)",
              borderRadius: 999,
              padding: "5px 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
              fontFamily: "var(--font-jakarta), sans-serif",
              letterSpacing: "0.02em",
              pointerEvents: "none",
            }}
          >
            <span>{groupKey}</span>
          </div>
        )}

        {/* Expand Icon on Hover (Top-Right) */}
        <div
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            width: 38,
            height: 38,
            borderRadius: "50%",
            background: "rgba(0, 20, 28, 0.62)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
            border: "1px solid rgba(255, 255, 255, 0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            transition: "all 0.3s ease",
          }}
          className="opacity-0 group-hover:opacity-100 group-hover:scale-105"
        >
          <span className="material-symbols-rounded" style={{ fontSize: 20 }}>
            zoom_in
          </span>
        </div>

        {/* Bottom Caption */}
        {img.caption && (
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              padding: "16px 18px",
              pointerEvents: "none",
              display: "flex",
              alignItems: "flex-end",
            }}
          >
            <div
              style={{
                background: "rgba(0, 20, 28, 0.72)",
                backdropFilter: "blur(8px)",
                WebkitBackdropFilter: "blur(8px)",
                border: "1px solid rgba(255, 255, 255, 0.16)",
                borderRadius: 10,
                padding: "6px 12px",
                color: "#fff",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                maxWidth: "100%",
                boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
              }}
            >
              <span
                className="material-symbols-rounded"
                style={{ fontSize: 16, color: "var(--cu)", flexShrink: 0 }}
              >
                location_on
              </span>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  fontFamily: "var(--font-jakarta), sans-serif",
                  letterSpacing: "0.01em",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {img.caption}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <ProgressBar />
      <Navbar />

      <main
        style={{
          minHeight: "100vh",
          background: "var(--iv)",
          paddingTop: 124,
          paddingBottom: 100,
        }}
      >
        <div
          style={{
            maxWidth: 1360,
            margin: "0 auto",
            padding: "0 24px",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          {/* Hero Header */}
          <div
            style={{
              textAlign: "center",
              marginBottom: hasMultipleGroups ? 36 : 44,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}
          >
            <div
              className="syne"
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: 3.5,
                textTransform: "uppercase",
                color: "var(--cu)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <span style={{ display: "block", width: 24, height: 1.5, background: "var(--cu)" }} />
              Our Memories
              <span style={{ display: "block", width: 24, height: 1.5, background: "var(--cu)" }} />
            </div>

            <h1
              className="serif"
              style={{
                fontSize: "clamp(34px, 4.5vw, 54px)",
                fontWeight: 700,
                color: "var(--ink)",
                lineHeight: 1.15,
                letterSpacing: -1,
                margin: 0,
              }}
            >
              Trip Gallery
            </h1>

            <p
              style={{
                maxWidth: 620,
                fontSize: 16,
                color: "var(--ink3)",
                lineHeight: 1.7,
                marginTop: 14,
                marginBottom: 0,
                textAlign: "center",
              }}
            >
              Explore real moments captured with our travellers across unforgettable journeys with LetsLive.
            </p>
          </div>

          {/* Category Filter Pills Bar — only shown when multiple collections exist */}
          {!loading && images.length > 0 && hasMultipleGroups && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 48,
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 20px",
                  borderRadius: 999,
                  fontSize: 13,
                  fontWeight: 700,
                  fontFamily: "var(--font-jakarta), sans-serif",
                  cursor: "pointer",
                  transition: "var(--tr)",
                  border: "1.5px solid",
                  borderColor: selectedCategory === "ALL" ? "var(--gn)" : "var(--line2)",
                  background: selectedCategory === "ALL" ? "var(--gn)" : "#ffffff",
                  color: selectedCategory === "ALL" ? "#ffffff" : "var(--ink2)",
                  boxShadow:
                    selectedCategory === "ALL"
                      ? "0 4px 16px rgba(0, 77, 94, 0.2)"
                      : "0 2px 8px rgba(0, 77, 94, 0.04)",
                }}
              >
                <span>All Moments</span>
                <span
                  style={{
                    fontSize: 11,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background:
                      selectedCategory === "ALL" ? "rgba(255, 255, 255, 0.22)" : "var(--iv2)",
                    color: selectedCategory === "ALL" ? "#ffffff" : "var(--gn)",
                    fontWeight: 700,
                  }}
                >
                  {images.length}
                </span>
              </button>

              {groups.map((grpName) => {
                const count = images.filter((i) => normalizeGroup(i.group) === grpName).length;
                const isSelected = selectedCategory === grpName;
                const displayLabel = formatGroupLabel(grpName, hasMultipleGroups);

                return (
                  <button
                    key={grpName}
                    type="button"
                    onClick={() => setSelectedCategory(grpName)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "10px 18px",
                      borderRadius: 999,
                      fontSize: 13,
                      fontWeight: 700,
                      fontFamily: "var(--font-jakarta), sans-serif",
                      cursor: "pointer",
                      transition: "var(--tr)",
                      border: "1.5px solid",
                      borderColor: isSelected ? "var(--gn)" : "var(--line2)",
                      background: isSelected ? "var(--gn)" : "#ffffff",
                      color: isSelected ? "#ffffff" : "var(--ink2)",
                      boxShadow: isSelected
                        ? "0 4px 16px rgba(0, 77, 94, 0.2)"
                        : "0 2px 8px rgba(0, 77, 94, 0.04)",
                    }}
                  >
                    <span>{displayLabel}</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: isSelected ? "rgba(255, 255, 255, 0.22)" : "var(--iv2)",
                        color: isSelected ? "#ffffff" : "var(--gn)",
                        fontWeight: 700,
                      }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Body Section */}
          {loading ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "80px 0",
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  border: "3px solid rgba(0, 77, 94, 0.15)",
                  borderTopColor: "var(--gn)",
                  borderRadius: "50%",
                  animation: "spin 0.8s linear infinite",
                }}
              />
              <p style={{ color: "var(--ink3)", fontSize: 14 }}>Loading memories...</p>
            </div>
          ) : images.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "90px 24px",
                background: "#fff",
                borderRadius: "var(--r-xl)",
                border: "1px solid var(--line2)",
                boxShadow: "var(--sh)",
                maxWidth: 580,
                margin: "0 auto",
              }}
            >
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  background: "var(--iv2)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 16px",
                  color: "var(--gn)",
                }}
              >
                <span className="material-symbols-rounded" style={{ fontSize: 32 }}>
                  photo_library
                </span>
              </div>
              <h3 className="serif" style={{ fontSize: 20, fontWeight: 700, color: "var(--ink)", marginBottom: 8 }}>
                No Photos Yet
              </h3>
              <p style={{ color: "var(--ink3)", fontSize: 15, margin: 0 }}>
                Check back soon for new memories and photos from our latest group tours!
              </p>
            </div>
          ) : !hasMultipleGroups ? (
            /* Single unified grid without "General" labels or redundant folder banners */
            <section>
              {renderCollectionHeader(
                "Curated Showcase",
                formatGroupLabel(groups[0], false),
                renderPhotoCountBadge(images.length)
              )}

              <div
                className="gallery-grid"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                  gap: 24,
                }}
              >
                {images.map((img, idx) => renderCard(img, idx, images))}
              </div>
            </section>
          ) : selectedCategory === "ALL" ? (
            /* Grouped collections when multiple groups exist */
            <div style={{ display: "flex", flexDirection: "column", gap: 56 }}>
              {groups.map((grpName) => {
                const groupImages = images.filter((img) => normalizeGroup(img.group) === grpName);
                if (groupImages.length === 0) return null;
                const displayTitle = formatGroupLabel(grpName, true);

                return (
                  <section key={grpName}>
                    {renderCollectionHeader(
                      "Destination Collection",
                      displayTitle,
                      renderPhotoCountBadge(groupImages.length)
                    )}

                    <div
                      className="gallery-grid"
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                        gap: 24,
                      }}
                    >
                      {groupImages.map((img, idx) => renderCard(img, idx, groupImages))}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            /* Filtered display for selected Category */
            (() => {
              const filteredImages = images.filter(
                (img) => normalizeGroup(img.group) === selectedCategory
              );
              const displayTitle = formatGroupLabel(selectedCategory, hasMultipleGroups);

              return (
                <div>
                  {renderCollectionHeader(
                    "Destination Collection",
                    displayTitle,
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("ALL")}
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        fontFamily: "var(--font-jakarta), sans-serif",
                        color: "var(--gn)",
                        background: "rgba(0, 77, 94, 0.08)",
                        padding: "6px 14px",
                        borderRadius: 20,
                        border: "none",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <span>Show All Collections</span>
                      <span className="material-symbols-rounded" style={{ fontSize: 16 }}>
                        arrow_forward
                      </span>
                    </button>
                  )}

                  <div
                    className="gallery-grid"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                      gap: 24,
                    }}
                  >
                    {filteredImages.map((img, idx) => renderCard(img, idx, filteredImages))}
                  </div>
                </div>
              );
            })()
          )}
        </div>
      </main>

      <Footer />

      {carouselState && (
        <CarouselModal
          images={carouselState.list}
          initialIndex={carouselState.index}
          onClose={() => setCarouselState(null)}
        />
      )}

      <style jsx>{`
        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }
        .gallery-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 18px 40px rgba(0, 77, 94, 0.14) !important;
        }
        @media (max-width: 640px) {
          .gallery-grid {
            grid-template-columns: 1fr !important;
            gap: 16px !important;
          }
          .gallery-card {
            height: 240px !important;
          }
        }
      `}</style>
    </>
  );
}
