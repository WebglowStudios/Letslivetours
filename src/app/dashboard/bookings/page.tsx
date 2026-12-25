"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Link from "next/link";

interface Booking {
  _id: string;
  bookingId?: string;
  isMicroBooking?: boolean;
  microServiceTypes?: string[];
  publicToken?: string;
  detailHref?: string;
  destination?: { name?: string } | string;
  package: {
    _id: string;
    name: string;
    destination?: { name: string } | string;
    customDestinationText?: string;
    images?: string[];
    duration?: number;
  };
  travelDate: string;
  status: string;
  bookingStatus?: string;
  operationStatus?: string;
  isVendorConfirmed?: boolean;
  totalAmount: number;
  travellers: number | { adults?: number; children?: number; infants?: number };
}

type FilterTab = "all" | "upcoming" | "completed" | "cancelled";

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  useEffect(() => {
    async function fetchBookings() {
      try {
        const res = await api.get("/bookings");
        const data = res?.data?.bookings || res?.data || [];
        setBookings(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to fetch bookings:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchBookings();
  }, []);

  const getBookingStatus = (b: Booking) => b.status || b.bookingStatus || "pending";

  const getMicroServiceIcon = (types?: string[]) => {
    const t = (types?.[0] || "").toLowerCase();
    if (t === "flight") return "flight";
    if (t === "hotel") return "hotel";
    if (t === "train") return "train";
    if (t === "cab") return "directions_car";
    if (t === "activity") return "confirmation_number";
    if (t === "visa") return "badge";
    if (t === "insurance") return "verified_user";
    return "luggage";
  };

  const getBookingDetailHref = (b: Booking) => {
    if (b.detailHref) return b.detailHref;
    if (b.isMicroBooking) {
      return `/micro-booking/${b._id}${b.publicToken ? `?token=${b.publicToken}` : ""}`;
    }
    return `/dashboard/bookings/${b._id}`;
  };

  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);

  const filteredBookings = bookings.filter((b) => {
    const st = getBookingStatus(b);
    if (activeTab === "all") return true;
    if (activeTab === "upcoming") {
      return (
        new Date(b.travelDate) >= todayMidnight &&
        (st === "confirmed" || st === "pending" || st === "vendor-confirmed" || st === "ready-to-go" || st === "staff-confirmed" || st === "in-progress")
      );
    }
    return st === activeTab;
  });

  const tabs: { key: FilterTab; label: string }[] = [
    { key: "all", label: "All" },
    { key: "upcoming", label: "Upcoming" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  const getStatusStyle = (status: string) => {
    switch (status) {
      case "pending":
        return { background: "rgba(245,166,35,.12)", color: "var(--cu-d)" };
      case "confirmed":
      case "staff-confirmed":
        return { background: "rgba(0,174,204,.12)", color: "var(--gn2)" };
      case "vendor-confirmed":
        return { background: "rgba(0,174,204,.15)", color: "#007a96" };
      case "ready-to-go":
        return { background: "rgba(16,185,129,.15)", color: "#047857" };
      case "in-progress":
        return { background: "rgba(245,166,35,.15)", color: "#d97706" };
      case "completed":
        return { background: "rgba(74,194,138,.12)", color: "#388e3c" };
      case "cancelled":
        return { background: "rgba(220,53,69,.1)", color: "#dc3545" };
      default:
        return { background: "var(--gn-gl)", color: "var(--ink3)" };
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 300 }}>
        <span className="material-symbols-rounded" style={{ fontSize: 32, color: "var(--gn2)", animation: "spin 1s linear infinite" }}>
          progress_activity
        </span>
        <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div>
      <h1 className="serif" style={{ fontSize: 28, fontWeight: 700, color: "var(--ink)", marginBottom: 24 }}>
        My Bookings
      </h1>

      {/* Filter Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 28, flexWrap: "wrap" }}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className="syne"
            style={{
              padding: "10px 20px",
              borderRadius: 24,
              border: "1px solid",
              borderColor: activeTab === tab.key ? "var(--gn)" : "var(--line2)",
              background: activeTab === tab.key ? "var(--gn)" : "#fff",
              color: activeTab === tab.key ? "#fff" : "var(--ink2)",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              transition: "var(--tr)",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Bookings List */}
      {filteredBookings.length === 0 ? (
        <div
          style={{
            background: "#fff",
            border: "1px solid var(--line)",
            borderRadius: "var(--r-xl)",
            padding: 60,
            textAlign: "center",
          }}
        >
          <span className="material-symbols-rounded" style={{ fontSize: 56, color: "var(--ink4)" }}>
            luggage
          </span>
          <p className="syne" style={{ marginTop: 16, fontSize: 16, fontWeight: 600, color: "var(--ink2)" }}>
            No bookings yet
          </p>
          <p style={{ marginTop: 8, fontSize: 14, color: "var(--ink3)" }}>
            Start planning your next adventure!
          </p>
          <Link
            href="/destinations"
            className="syne"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              marginTop: 24,
              padding: "14px 28px",
              background: "var(--gn)",
              color: "#fff",
              borderRadius: "var(--r)",
              fontSize: 14,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Browse Destinations
          </Link>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {filteredBookings.map((booking) => (
            <div
              key={booking._id}
              className="booking-item"
              style={{
                background: "#fff",
                border: "1px solid var(--line)",
                borderRadius: "var(--r-xl)",
                padding: 24,
                display: "flex",
                alignItems: "center",
                gap: 20,
                transition: "var(--tr)",
              }}
            >
              {/* Thumbnail */}
              <div
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: "var(--r)",
                  overflow: "hidden",
                  flexShrink: 0,
                  background: "var(--iv2)",
                }}
              >
                {booking.package?.images?.[0] ? (
                  <img
                    src={booking.package.images[0]}
                    alt={booking.package.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      height: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <span className="material-symbols-rounded" style={{ fontSize: 32, color: booking.isMicroBooking ? "var(--gn2)" : "var(--ink4)" }}>
                      {booking.isMicroBooking ? getMicroServiceIcon(booking.microServiceTypes) : "image"}
                    </span>
                  </div>
                )}
              </div>

              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <p className="syne" style={{ fontWeight: 600, fontSize: 15, color: "var(--ink)" }}>
                    {booking.package?.name || "Package"}
                  </p>
                  {booking.isMicroBooking && booking.bookingId && (
                    <span
                      className="syne"
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: 12,
                        background: "rgba(0,174,204,.1)",
                        color: "#007a96",
                        border: "1px solid rgba(0,174,204,.22)",
                        textTransform: "uppercase",
                      }}
                    >
                      {booking.bookingId}
                    </span>
                  )}
                </div>
                <p style={{ fontSize: 13, color: "var(--ink3)", marginTop: 4 }}>
                  {(typeof booking.destination === "object" ? booking.destination?.name : null) ||
                    (typeof booking.package?.destination === "object" ? (booking.package?.destination as any)?.name : null) ||
                    booking.package?.customDestinationText ||
                    "—"} •{" "}
                  {new Date(booking.travelDate).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 8, flexWrap: "wrap" }}>
                  {(() => {
                    const st = getBookingStatus(booking);
                    const totalPax =
                      typeof booking.travellers === "object" && booking.travellers !== null
                        ? (booking.travellers.adults || 0) + (booking.travellers.children || 0) + (booking.travellers.infants || 0)
                        : Number(booking.travellers || 1);
                    return (
                      <>
                        <span
                          className="syne"
                          style={{
                            ...getStatusStyle(st),
                            padding: "4px 12px",
                            borderRadius: 16,
                            fontSize: 11,
                            fontWeight: 600,
                            textTransform: "capitalize",
                          }}
                        >
                          {st === "vendor-confirmed"
                            ? "Vendor Confirmed"
                            : st === "ready-to-go"
                            ? "Ready To Go"
                            : st === "staff-confirmed"
                            ? "Confirmed"
                            : st.replace(/-/g, " ")}
                        </span>
                        <span style={{ fontSize: 13, color: "var(--ink3)" }}>
                          ₹{booking.totalAmount?.toLocaleString("en-IN")}
                        </span>
                        <span style={{ fontSize: 12, color: "var(--ink4)", fontWeight: 600 }}>
                          • {totalPax} {totalPax === 1 ? "Traveller" : "Travellers"}
                        </span>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Action */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                {(booking.isVendorConfirmed || booking.status === "vendor-confirmed" || booking.status === "ready-to-go") && (
                  <span
                    title="Vendor Confirmed & Voucher Available"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "8px 12px",
                      background: "rgba(0,174,204,0.12)",
                      color: "#007a96",
                      borderRadius: "var(--r)",
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <span className="material-symbols-rounded" style={{ fontSize: 16 }}>verified</span>
                    Voucher Ready
                  </span>
                )}
                <Link
                  href={getBookingDetailHref(booking)}
                  className="syne"
                  style={{
                    padding: "10px 20px",
                    background: "var(--gn-gl)",
                    color: "var(--gn2)",
                    borderRadius: "var(--r)",
                    fontSize: 13,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    transition: "var(--tr)",
                  }}
                >
                  View Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <style jsx>{`
        .booking-item:hover {
          box-shadow: var(--sh);
          border-color: var(--line2);
        }
        @media (max-width: 640px) {
          .booking-item {
            flex-direction: column !important;
            align-items: flex-start !important;
          }
        }
      `}</style>
    </div>
  );
}
