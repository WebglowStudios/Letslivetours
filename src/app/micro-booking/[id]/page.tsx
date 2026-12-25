"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api } from "@/lib/api";
import { openRazorpayCheckout } from "@/lib/razorpay";
import { resolveAirlineBrand } from "@/lib/airlineLogos";

interface PublicMicroResponse {
  operation: {
    _id: string;
    operationId: string;
    operationCategory?: string;
    microServiceTypes?: string[];
    priceUnit?: string;
    customer?: { name?: string; email?: string; phone?: string; pax?: number; adults?: number; children?: number; infants?: number };
    customers?: Array<{ name?: string; email?: string; phone?: string; pax?: number; adults?: number; children?: number; infants?: number }>;
    destination?: string;
    travelDates?: { start?: string; end?: string };
    sellingPrice: number;
    totalPaid: number;
    pendingAmount: number;
    status: string;
    microMeta?: {
      bookingMode?: string;
      title?: string;
      isInternational?: boolean;
      panCard?: string;
      adultsCount?: number;
      childrenCount?: number;
      infantsCount?: number;
      paxCount?: number;
      travellers?: Array<{
        id?: string;
        name?: string;
        type?: string;
        gender?: string;
        dob?: string;
        age?: number;
        phone?: string;
        email?: string;
        panCard?: string;
        passportNumber?: string;
        passportExpiry?: string;
        issuingCountry?: string;
        idNumber?: string;
      }>;
      placeOfSupply?: string;
      notes?: string;
      heroImage?: string;
      galleryImages?: string[];
      highlights?: string[];
      inclusions?: string[];
      exclusions?: string[];
      policies?: string[];
    };
    createdAt?: string;
  };
  transports: any[];
  accommodations: any[];
  activities: any[];
  customerPayments: Array<{
    _id: string;
    milestone: string;
    amount: number;
    paidAmount: number;
    dueDate?: string;
    paidDate?: string;
    status: string;
    financeStatus?: string;
    paymentMode?: string;
  }>;
}

function formatINR(val: number) {
  return `₹${(Number(val) || 0).toLocaleString("en-IN")}`;
}

function formatShortDate(d?: string) {
  if (!d) return "—";
  const parsed = new Date(d);
  if (isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

const SCOPED_CSS = `
  .mb-page {
    min-height: 100vh;
    background: #f0fafa;
    color: #0a1a1f;
    font-family: var(--font-inter), 'Inter', sans-serif;
    padding-top: 84px;
    padding-bottom: 64px;
  }
  .mb-container {
    max-width: 1180px;
    margin: 0 auto;
    padding: 20px 24px 0;
  }
  .mb-hero-banner {
    background: linear-gradient(120deg, #004d5e 0%, #006f85 55%, #00AECC 100%);
    color: #ffffff;
    border-radius: 20px;
    padding: 28px 32px;
    box-shadow: 0 12px 34px rgba(0, 77, 94, 0.16);
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 20px;
    margin-bottom: 24px;
  }
  .mb-badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }
  .mb-brand-tag {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: #b8f0f8;
  }
  .mb-pill {
    display: inline-flex;
    align-items: center;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    background: rgba(255, 255, 255, 0.16);
    border: 1px solid rgba(255, 255, 255, 0.28);
    color: #ffffff;
  }
  .mb-ref-pill {
    font-family: monospace;
    font-size: 12px;
    font-weight: 700;
    background: rgba(0, 0, 0, 0.25);
    padding: 4px 10px;
    border-radius: 8px;
    color: #ffffff;
  }
  .mb-hero-title {
    font-size: 26px;
    font-weight: 800;
    line-height: 1.25;
    margin: 0 0 8px 0;
  }
  .mb-hero-sub {
    font-size: 14px;
    color: #d9f6fa;
    margin: 0;
  }
  .mb-hero-price-box {
    background: rgba(255, 255, 255, 0.14);
    border: 1px solid rgba(255, 255, 255, 0.28);
    border-radius: 16px;
    padding: 16px 22px;
    text-align: right;
    min-width: 210px;
  }
  .mb-hero-price-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #b8f0f8;
    margin-bottom: 4px;
  }
  .mb-hero-price-val {
    font-size: 28px;
    font-weight: 800;
    line-height: 1.1;
  }
  .mb-hero-price-meta {
    font-size: 12px;
    color: #e4f9fc;
    margin-top: 6px;
  }
  .mb-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.85fr) minmax(300px, 1fr);
    gap: 24px;
    align-items: start;
  }
  .mb-col-main {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }
  .mb-col-side {
    position: sticky;
    top: 96px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }
  .mb-card {
    background: #ffffff;
    border: 1px solid #d4ecf0;
    border-radius: 18px;
    padding: 22px 24px;
    box-shadow: 0 4px 20px rgba(0, 77, 94, 0.06);
  }
  .mb-section-title {
    font-size: 12px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #004d5e;
    margin: 0 0 14px 0;
    padding-bottom: 10px;
    border-bottom: 1px solid #e7f4f6;
  }
  .mb-hero-img-wrap {
    border-radius: 18px;
    overflow: hidden;
    border: 1px solid #d4ecf0;
    background: #ffffff;
    height: 300px;
    box-shadow: 0 4px 20px rgba(0, 77, 94, 0.06);
  }
  .mb-hero-img-wrap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .mb-gal-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin-top: 10px;
  }
  .mb-gal-item {
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid #d4ecf0;
    height: 100px;
    background: #fff;
  }
  .mb-gal-item img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .mb-trav-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 12px;
  }
  .mb-trav-box {
    background: #f5fbfc;
    border: 1px solid #d4ecf0;
    border-radius: 12px;
    padding: 12px 14px;
  }
  .mb-trav-name {
    font-size: 14px;
    font-weight: 700;
    color: #0a1a1f;
    margin: 0 0 3px 0;
  }
  .mb-trav-meta {
    font-size: 12px;
    color: #4a7a85;
    text-transform: capitalize;
    margin: 0;
  }
  .mb-item-card {
    background: #f8fcfd;
    border: 1px solid #dceef2;
    border-radius: 14px;
    padding: 16px 18px;
  }
  .mb-item-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .mb-item-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 10px;
  }
  .mb-item-title {
    font-size: 15px;
    font-weight: 700;
    color: #0a1a1f;
    margin: 0;
  }
  .mb-item-sub {
    font-size: 13px;
    color: #4a7a85;
    margin: 4px 0 0 0;
  }
  .mb-ref-chip {
    font-family: monospace;
    font-size: 12px;
    font-weight: 700;
    color: #00697e;
    background: #ffffff;
    border: 1px solid #cde8ed;
    padding: 4px 10px;
    border-radius: 8px;
    white-space: nowrap;
  }
  .mb-specs-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    background: #ffffff;
    border: 1px solid #e4f2f4;
    border-radius: 10px;
    padding: 12px 14px;
    margin-top: 10px;
  }
  .mb-spec-label {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    color: #6b8f96;
    display: block;
    margin-bottom: 3px;
  }
  .mb-spec-val {
    font-size: 13px;
    font-weight: 600;
    color: #0a1a1f;
  }
  .mb-airline-logo-box {
    width: 42px;
    height: 42px;
    border-radius: 10px;
    overflow: hidden;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }
  .mb-leg-box {
    background: #ffffff;
    border: 1px solid #e2f0f3;
    border-radius: 10px;
    padding: 10px 14px;
    margin-top: 8px;
    font-size: 13px;
    color: #1a3a42;
  }
  .mb-ul {
    list-style: disc !important;
    padding-left: 20px !important;
    margin: 10px 0 0 0 !important;
    font-size: 13px;
    color: #1a3a42;
    line-height: 1.65;
  }
  .mb-act-items-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 12px;
    margin-top: 12px;
  }
  .mb-act-item {
    background: #ffffff;
    border: 1px solid #e2f0f3;
    border-radius: 12px;
    padding: 10px 12px;
    display: flex;
    gap: 12px;
    align-items: flex-start;
  }
  .mb-act-thumb {
    width: 64px !important;
    height: 64px !important;
    min-width: 64px;
    border-radius: 8px;
    object-fit: cover;
    display: block;
  }
  .mb-airline-logo {
    width: 38px !important;
    height: 38px !important;
    min-width: 38px;
    border-radius: 8px;
    object-fit: contain;
    background: #ffffff;
    border: 1px solid #dceef2;
    padding: 3px;
    display: block;
  }
  .mb-opt-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 10px;
    margin-top: 10px;
  }
  .mb-opt-card {
    background: #ffffff;
    border: 1px solid #cde8ed;
    border-radius: 12px;
    padding: 12px 14px;
  }
  .mb-opt-header {
    background: #e6f7fa;
    border-bottom: 1px solid #d4ecf0;
    padding: 12px 18px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
    font-weight: 700;
    color: #004d5e;
  }
  .mb-info-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
  .mb-pay-row {
    background: #f5fbfc;
    border: 1px solid #dceef2;
    border-radius: 14px;
    padding: 14px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .mb-pay-btn {
    width: 100%;
    padding: 12px 16px;
    border-radius: 12px;
    border: none;
    background: #00AECC;
    color: #ffffff;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.2s ease;
  }
  .mb-pay-btn:hover { background: #0092ad; }
  .mb-pay-btn:disabled { opacity: 0.6; cursor: not-allowed; }
  .mb-status-paid {
    display: inline-flex;
    align-items: center;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    background: #dcfce7;
    color: #15803d;
  }
  .mb-status-pending {
    display: inline-flex;
    align-items: center;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    background: #fef3c7;
    color: #b45309;
  }
  .mb-toast {
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    color: #065f46;
    border-radius: 14px;
    padding: 14px 18px;
    font-size: 14px;
    font-weight: 600;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 18px;
  }
  .mb-support-card {
    background: #ffffff;
    border: 1px solid #d4ecf0;
    border-radius: 16px;
    padding: 16px 20px;
    font-size: 13px;
    color: #4a7a85;
    line-height: 1.6;
  }
  @media (max-width: 920px) {
    .mb-layout { grid-template-columns: minmax(0, 1fr); }
    .mb-col-side { position: static; }
    .mb-specs-grid { grid-template-columns: repeat(1, minmax(0, 1fr)); }
    .mb-info-grid { grid-template-columns: repeat(1, minmax(0, 1fr)); }
    .mb-gal-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .mb-container { padding: 14px 16px 0; }
    .mb-hero-banner { padding: 20px; }
    .mb-hero-title { font-size: 21px; }
    .mb-hero-price-box { width: 100%; text-align: left; }
  }
`;

export default function PublicMicroBookingPage() {
  return (
    <>
      <Navbar />
      <Suspense
        fallback={
          <div style={{ minHeight: "80vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0fafa", paddingTop: "80px" }}>
            <p style={{ fontSize: "14px", color: "#004d5e", fontWeight: 600 }}>Loading your travel proposal...</p>
          </div>
        }
      >
        <PublicMicroBookingContent />
      </Suspense>
      <Footer />
    </>
  );
}

function PublicMicroBookingContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = String(params?.id || "");
  const token = searchParams.get("token") || "";

  const [data, setData] = useState<PublicMicroResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fetchMicroDetails = useCallback(async () => {
    if (!id) return;
    try {
      const qs = token ? `?token=${encodeURIComponent(token)}` : "";
      const res = await api.get(`/operations/public-micro/${id}${qs}`);
      if (res?.status === "success" && res?.data?.operation) {
        setData(res.data);
        setError(null);
      } else {
        setError(res?.message || "Could not load booking details.");
      }
    } catch (err: any) {
      setError(err?.message || "Unable to load this booking link.");
    } finally {
      setLoading(false);
    }
  }, [id, token]);

  useEffect(() => {
    fetchMicroDetails();
  }, [fetchMicroDetails]);

  // Auto-refresh payment status on tab refocus / UPI app return while checkout is open
  useEffect(() => {
    if (!id) return;
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchMicroDetails();
      }
    };
    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);
    const poll = payingId ? setInterval(() => { fetchMicroDetails(); }, 3000) : null;
    return () => {
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
      if (poll) clearInterval(poll);
    };
  }, [id, payingId, fetchMicroDetails]);

  async function handlePayInstallment(cp: PublicMicroResponse["customerPayments"][number]) {
    const due = Math.max(0, (cp.amount || 0) - (cp.paidAmount || 0));
    if (due <= 0 || payingId) return;
    setPayingId(cp._id);
    try {
      const detailsRes = await api.get(`/operations/public-payments/${cp._id}/details`);
      if (detailsRes?.status !== "success" || !detailsRes?.data?.keyId) {
        alert(detailsRes?.message || "Payment gateway details unavailable.");
        setPayingId(null);
        return;
      }
      const orderRes = await api.post(`/operations/public-payments/${cp._id}/create-order`, {
        customAmount: due,
      });
      if (orderRes?.status !== "success" || !orderRes?.data?.orderId) {
        alert(orderRes?.message || "Could not initiate Razorpay order.");
        setPayingId(null);
        return;
      }
      const { orderId, amount: amountPaise } = orderRes.data;
      const op = data?.operation;
      await openRazorpayCheckout({
        key: detailsRes.data.keyId,
        amount: amountPaise,
        currency: "INR",
        name: "LetsLive Tours",
        description: `${op?.microMeta?.title || op?.destination || op?.operationId} — ${cp.milestone}`,
        order_id: orderId,
        prefill: {
          name: op?.customers?.[0]?.name || op?.customer?.name || "",
          email: op?.customers?.[0]?.email || op?.customer?.email || "",
          contact: op?.customers?.[0]?.phone || op?.customer?.phone || "",
        },
        theme: { color: "#00AECC" },
        modal: {
          ondismiss: () => setPayingId(null),
        },
        handler: async (response) => {
          try {
            const verifyRes = await api.post(`/operations/public-payments/${cp._id}/verify`, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (verifyRes?.status === "success") {
              setToast("Payment confirmed! Thank you for booking with LetsLive Tours.");
              await fetchMicroDetails();
            } else {
              alert(verifyRes?.message || "Payment verification failed. Contact support.");
            }
          } catch {
            alert("Payment received but verification failed. Please contact support.");
          } finally {
            setPayingId(null);
          }
        },
      });
    } catch {
      alert("Unable to open Razorpay checkout right now.");
      setPayingId(null);
    }
  }

  if (loading) {
    return (
      <div style={{ minHeight: "80vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0fafa", paddingTop: "80px" }}>
        <div style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #d4ecf0", padding: "24px 36px", textAlign: "center" }}>
          <p style={{ fontSize: "14px", fontWeight: 600, color: "#004d5e" }}>Loading your LetsLive itinerary...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ minHeight: "80vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0fafa", padding: "100px 20px 40px" }}>
        <div style={{ background: "#ffffff", borderRadius: "18px", border: "1px solid #fecaca", maxWidth: "460px", width: "100%", padding: "32px", textAlign: "center" }}>
          <h1 style={{ fontSize: "18px", fontWeight: 700, color: "#0a1a1f", marginBottom: "8px" }}>Link Unavailable</h1>
          <p style={{ fontSize: "14px", color: "#4a7a85", marginBottom: "12px" }}>{error || "We could not find this booking or quotation."}</p>
          <p style={{ fontSize: "12px", color: "#6b8f96" }}>Need help? +91 77700 88299 · info.letslive@gmail.com</p>
        </div>
      </div>
    );
  }

  const { operation: op, transports, accommodations, activities, customerPayments } = data;
  const custLead = op.customers?.[0] || op.customer || {};
  const leadName = custLead.name || "Valued Guest";
  const travellers = op.microMeta?.travellers || [];
  const rosterAdults = travellers.filter((t) => (t.type || "adult") === "adult").length;
  const rosterChildren = travellers.filter((t) => t.type === "child").length;
  const rosterInfants = travellers.filter((t) => t.type === "infant").length;
  const rawAdults = Number(op.microMeta?.adultsCount ?? custLead.adults) || 0;
  const rawChildren = Number(op.microMeta?.childrenCount ?? custLead.children) || 0;
  const rawInfants = Number(op.microMeta?.infantsCount ?? custLead.infants) || 0;
  const childrenCount = Math.max(0, rawChildren, rosterChildren);
  const infantsCount = Math.max(0, rawInfants, rosterInfants);
  const adultsBase = Math.max(1, rawAdults, rosterAdults);
  const pax = Math.max(1, Number(op.microMeta?.paxCount ?? custLead.pax) || 0, adultsBase + childrenCount + infantsCount, travellers.length);
  const adultsCount = rawAdults > 0 || childrenCount > 0 || infantsCount > 0 ? adultsBase : Math.max(adultsBase, pax - childrenCount - infantsCount);
  const guestSummaryParts = [
    adultsCount > 0 ? `${adultsCount} Adult${adultsCount > 1 ? "s" : ""}` : "",
    childrenCount > 0 ? `${childrenCount} Child${childrenCount > 1 ? "ren" : ""}` : "",
    infantsCount > 0 ? `${infantsCount} Infant${infantsCount > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
  const guestSummary = guestSummaryParts.join(", ") || `${pax} ${pax === 1 ? "Guest" : "Guests"}`;
  const isQuote = op.microMeta?.bookingMode === "quote" || op.status === "planning";

  const flights = transports.filter((t) => t.type === "flight");
  const trains = transports.filter((t) => t.type === "train");
  const groundTransports = transports.filter((t) => t.type !== "flight" && t.type !== "train");

  const getActCat = (act: any) => String(act?.serviceCategory || act?.details?.microServiceType || "activity").toLowerCase();
  const sightseeingActivities = activities.filter((a) => !["visa", "insurance", "other"].includes(getActCat(a)));
  const visaServices = activities.filter((a) => getActCat(a) === "visa");
  const insuranceServices = activities.filter((a) => getActCat(a) === "insurance");
  const otherAgencyServices = activities.filter((a) => getActCat(a) === "other");

  const allQuoteItems = [
    ...transports.map((t) => ({
      id: t._id,
      label: t.details?.title || t.title || t.airline || "Transport",
      amount: Number(t.sellingPrice) || 0,
    })),
    ...accommodations.map((a) => ({
      id: a._id,
      label: a.name ? `${a.name}${a.area ? `, ${a.area}` : ""}` : "Hotel Stay",
      amount: Number(a.sellingPrice) || 0,
    })),
    ...activities.map((a) => ({
      id: a._id,
      label: a.details?.serviceName || a.title || "Service",
      amount: Number(a.sellingPrice) || 0,
    })),
  ];
  const singleFallbackTotal = allQuoteItems.length === 1 && (allQuoteItems[0]?.amount || 0) <= 0 ? (Number(op.sellingPrice) || 0) : 0;
  const renderServicePriceBadge = (rawPrice: any) => {
    const val = Number(rawPrice) > 0 ? Number(rawPrice) : singleFallbackTotal;
    if (val <= 0) return null;
    return (
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <div style={{ fontSize: "15px", fontWeight: 800, color: "#004d5e" }}>{formatINR(val)}</div>
        {pax > 1 && (
          <div style={{ fontSize: "11px", fontWeight: 600, color: "#4a7a85" }}>
            {formatINR(Math.round(val / pax))} / person
          </div>
        )}
      </div>
    );
  };

  const flightGroups = flights.reduce<Record<string, any[]>>((acc, fl) => {
    const grp = fl.optionGroup || "Primary Itinerary";
    if (!acc[grp]) acc[grp] = [];
    acc[grp].push(fl);
    return acc;
  }, {});

  return (
    <div className="mb-page">
      <style dangerouslySetInnerHTML={{ __html: SCOPED_CSS }} />

      <div className="mb-container">
        {toast && (
          <div className="mb-toast">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} style={{ background: "none", border: "none", color: "#065f46", fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}>
              Dismiss
            </button>
          </div>
        )}

        {/* Branded Hero Header */}
        <div className="mb-hero-banner">
          <div style={{ flex: "1 1 340px" }}>
            <div className="mb-badges">
              <span className="mb-brand-tag">LetsLive Tours</span>
              <span className="mb-pill">{isQuote ? "Quotation Proposal" : "Booking Confirmation"}</span>
              <span className="mb-ref-pill">{op.operationId}</span>
            </div>
            <h1 className="mb-hero-title">{op.microMeta?.title || op.destination || op.operationId}</h1>
            <p className="mb-hero-sub">
              Prepared for <strong>{leadName}</strong> · <strong>{guestSummary}</strong>
              {pax > 1 && guestSummary !== `${pax} Guests` ? ` (${pax} Total Guests)` : ""} · Travel Date:{" "}
              <strong>{formatShortDate(op.travelDates?.start)}</strong>
            </p>
          </div>

          <div className="mb-hero-price-box">
            <div className="mb-hero-price-label">{op.pendingAmount > 0 ? "Balance Payable" : "Total Value"}</div>
            <div className="mb-hero-price-val">{formatINR(op.pendingAmount > 0 ? op.pendingAmount : op.sellingPrice)}</div>
            <div className="mb-hero-price-meta">
              Total: {formatINR(op.sellingPrice)}
              {(op.priceUnit || (op.microMeta as any)?.priceUnit) === "person" && pax > 1
                ? ` (${formatINR(Math.round(op.sellingPrice / pax))}/person × ${pax})`
                : ""}
              {" · Paid: "}
              {formatINR(op.totalPaid)}
            </div>
          </div>
        </div>

        {/* 2-Column Layout */}
        <div className="mb-layout">
          <div className="mb-col-main">
            {/* Hero & Gallery Media */}
            {(op.microMeta?.heroImage || (op.microMeta?.galleryImages && op.microMeta.galleryImages.length > 0)) && (
              <div>
                {op.microMeta?.heroImage && (
                  <div className="mb-hero-img-wrap">
                    <img src={op.microMeta.heroImage} alt={op.microMeta?.title || "Trip cover"} />
                  </div>
                )}
                {op.microMeta?.galleryImages && op.microMeta.galleryImages.length > 0 && (
                  <div className="mb-gal-grid">
                    {op.microMeta.galleryImages.map((imgUrl, gIdx) => (
                      <div key={gIdx} className="mb-gal-item">
                        <img src={imgUrl} alt={`Gallery ${gIdx + 1}`} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Travellers Roster */}
            {(travellers.length > 0 || pax > 0) && (
              <section className="mb-card">
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: travellers.length > 0 ? "14px" : "0" }}>
                  <h2 className="mb-section-title" style={{ margin: 0 }}>
                    Guest &amp; Traveller Details ({guestSummary})
                  </h2>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    <span style={{ fontSize: "11px", fontWeight: 700, padding: "4px 10px", borderRadius: "999px", background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0" }}>
                      {adultsCount} Adult{adultsCount > 1 ? "s" : ""}
                    </span>
                    {childrenCount > 0 && (
                      <span style={{ fontSize: "11px", fontWeight: 700, padding: "4px 10px", borderRadius: "999px", background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a" }}>
                        {childrenCount} Child{childrenCount > 1 ? "ren" : ""}
                      </span>
                    )}
                    {infantsCount > 0 && (
                      <span style={{ fontSize: "11px", fontWeight: 700, padding: "4px 10px", borderRadius: "999px", background: "#ecfeff", color: "#0e7490", border: "1px solid #a5f3fc" }}>
                        {infantsCount} Infant{infantsCount > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                </div>
                {travellers.length > 0 && (
                <div className="mb-trav-grid">
                  {travellers.map((t, idx) => (
                    <div key={t.id || idx} className="mb-trav-box">
                      <p className="mb-trav-name">{t.name || `Guest ${idx + 1}`}</p>
                      <p className="mb-trav-meta">
                        <span style={{ textTransform: "capitalize" }}>{t.type || "Adult"}</span>
                        {t.gender ? <span style={{ textTransform: "capitalize" }}> · {t.gender}</span> : null}
                        {t.age !== undefined && t.age !== null && String(t.age).trim() !== "" ? ` · ${t.age} yrs` : ""}
                        {t.dob ? ` · DOB: ${formatShortDate(t.dob)}` : ""}
                        {(t.passportNumber || t.idNumber) ? ` · Passport: ${t.passportNumber || t.idNumber}` : " · Carry Govt. ID"}
                      </p>
                    </div>
                  ))}
                </div>
                )}
              </section>
            )}

            {/* Flights Section */}
            {flights.length > 0 && (
              <section className="mb-card">
                <h2 className="mb-section-title">
                  Flight Schedule {Object.keys(flightGroups).length > 1 ? "& Options" : ""}
                </h2>
                <div className="mb-item-stack">
                  {Object.entries(flightGroups).map(([groupName, groupItems]) => {
                    const grpTotal = groupItems.reduce((s, item) => s + (Number(item.sellingPrice) || 0), 0);
                    return (
                      <div key={groupName} style={{ border: "1px solid #d4ecf0", borderRadius: "14px", overflow: "hidden" }}>
                        {Object.keys(flightGroups).length > 1 && (
                          <div className="mb-opt-header">
                            <span>{groupName}</span>
                            <span>Option Fare: {formatINR(grpTotal)}</span>
                          </div>
                        )}
                        <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "14px", background: "#f8fcfd" }}>
                          {groupItems.map((fl) => {
                            const d = fl.details || {};
                            const flLegs: any[] =
                              Array.isArray(fl.legs) && fl.legs.length > 1
                                ? fl.legs
                                : (Array.isArray(d.legs) && d.legs.length > 1 ? d.legs : []);
                            const leg = flLegs[0] || (fl.legs && fl.legs[0]) || {};
                            const lastLeg = flLegs.length > 1 ? flLegs[flLegs.length - 1] : leg;
                            const from = leg.from || d.from || "—";
                            const to = flLegs.length > 1 ? (lastLeg.to || d.to || "—") : (d.to || leg.to || "—");
                            const airline = d.airline || fl.airline || leg.airline || "Airline";
                            const flightNo =
                              flLegs.length > 1
                                ? flLegs.map((l: any) => l.flightNumber).filter(Boolean).join(" / ") || fl.flightNumber || ""
                                : (d.flightNumber || fl.flightNumber || leg.flightNumber || "");
                            const pnr = d.pnr || fl.pnr || fl.referenceCode || "";
                            const schedule =
                              d.schedule ||
                              [d.departure || leg.departureTime, d.arrival || lastLeg.arrivalTime].filter(Boolean).join(" → ");
                            const brand = resolveAirlineBrand(airline, flightNo, fl.logoUrl);
                            return (
                              <div key={fl._id} style={{ background: "#ffffff", border: "1px solid #e4f2f4", borderRadius: "12px", padding: "14px" }}>
                                <div className="mb-item-head">
                                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                    {brand.localImage ? (
                                      <div
                                        className="mb-airline-logo-box"
                                        style={{
                                          background: brand.fullBleed ? brand.primaryColor : "#ffffff",
                                          border: brand.fullBleed ? "none" : "1px solid #d4ecf0",
                                        }}
                                      >
                                        <img
                                          src={brand.localImage}
                                          alt={brand.name || airline}
                                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                                        />
                                      </div>
                                    ) : (
                                      <div
                                        className="mb-airline-logo-box"
                                        style={{
                                          background: brand.primaryColor,
                                          border: `1px solid ${brand.accentColor}`,
                                          color: "#ffffff",
                                          fontWeight: 800,
                                          fontSize: "14px",
                                          letterSpacing: "-0.02em",
                                        }}
                                      >
                                        <svg viewBox="0 0 36 36" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
                                          <polygon points="22,0 36,0 36,16" fill={brand.accentColor} opacity="0.9" />
                                        </svg>
                                        <span style={{ position: "relative", zIndex: 1 }}>{brand.code}</span>
                                      </div>
                                    )}
                                    <div>
                                      <p className="mb-item-title">{airline} {flightNo}</p>
                                      <p className="mb-item-sub">
                                        {formatShortDate(fl.serviceDate || leg.date)} · {flLegs.length > 1 ? `${flLegs.length - 1} Stop${flLegs.length - 1 > 1 ? "s" : ""}` : (d.stops || "Flight")}
                                        {d.duration ? ` · ${d.duration}` : ""}
                                      </p>
                                    </div>
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                    {pnr && <span className="mb-ref-chip">PNR: {pnr}</span>}
                                    {renderServicePriceBadge(fl.sellingPrice)}
                                  </div>
                                </div>

                                {flLegs.length > 1 ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                                    {flLegs.map((seg: any, sIdx: number) => {
                                      const segAirline = seg.airline || airline;
                                      const segNo = seg.flightNumber || (sIdx === 0 ? fl.flightNumber : "");
                                      const segBrand = resolveAirlineBrand(segAirline, segNo, fl.logoUrl);
                                      const segDep = seg.departureTime || seg.departure || "";
                                      const segArr = seg.arrivalTime || seg.arrival || "";
                                      const segTime = [segDep, segArr].filter(Boolean).join(" → ");
                                      const layoverTxt = sIdx > 0 ? (seg.layoverNote || seg.notes || `Layover at ${seg.from || "Transit"} · Change of planes`) : "";
                                      return (
                                        <div key={sIdx} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                                          {sIdx > 0 && (
                                            <div style={{ fontSize: "12px", fontWeight: 700, color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "8px 12px" }}>
                                              ⏱ {layoverTxt}
                                            </div>
                                          )}
                                          <div style={{ border: "1px solid #e4f2f4", borderRadius: "10px", padding: "10px 12px", background: "#f8fcfd" }}>
                                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
                                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                {segBrand.localImage && (
                                                  <img src={segBrand.localImage} alt={segAirline} style={{ width: 22, height: 22, borderRadius: 4, objectFit: "cover" }} />
                                                )}
                                                <span style={{ fontSize: "12px", fontWeight: 700, color: "#0a1a1f" }}>
                                                  {segAirline} {segNo}
                                                </span>
                                              </div>
                                              <span style={{ fontSize: "11px", fontWeight: 600, color: "#4a7a85" }}>
                                                Segment {sIdx + 1}{seg.duration ? ` · ${seg.duration}` : ""}
                                              </span>
                                            </div>
                                            <div className="mb-specs-grid" style={{ marginTop: 0 }}>
                                              <div>
                                                <span className="mb-spec-label">Route</span>
                                                <span className="mb-spec-val">{seg.from || "—"} → {seg.to || "—"}</span>
                                              </div>
                                              <div>
                                                <span className="mb-spec-label">Timing</span>
                                                <span className="mb-spec-val">{segTime || "As per e-ticket"}</span>
                                              </div>
                                              <div>
                                                <span className="mb-spec-label">Baggage &amp; Fare</span>
                                                <span className="mb-spec-val">
                                                  {[d.baggage, d.cabinClass, d.fareRule].filter(Boolean).join(" · ") || "Standard"}
                                                </span>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <>
                                    <div className="mb-specs-grid">
                                      <div>
                                        <span className="mb-spec-label">Route</span>
                                        <span className="mb-spec-val">{from} → {to}</span>
                                      </div>
                                      <div>
                                        <span className="mb-spec-label">Timing</span>
                                        <span className="mb-spec-val">{schedule || "As per e-ticket"}</span>
                                      </div>
                                      <div>
                                        <span className="mb-spec-label">Baggage &amp; Fare</span>
                                        <span className="mb-spec-val">
                                          {[d.baggage, d.cabinClass, d.fareRule].filter(Boolean).join(" · ") || "Standard"}
                                        </span>
                                      </div>
                                    </div>

                                    {d.layover && (
                                      <p style={{ marginTop: "10px", fontSize: "12px", color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "8px 12px" }}>
                                        Layover: {d.layover}
                                      </p>
                                    )}
                                  </>
                                )}

                                {Array.isArray(d.points) && d.points.length > 0 && (
                                  <ul className="mb-ul">
                                    {d.points.map((pt: string, pIdx: number) => <li key={pIdx}>{pt}</li>)}
                                  </ul>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Trains & Ground Transfers */}
            {(trains.length > 0 || groundTransports.length > 0) && (
              <section className="mb-card">
                <h2 className="mb-section-title">Trains, Transfers, Bus &amp; Ferry</h2>
                <div className="mb-item-stack">
                  {[...trains, ...groundTransports].map((tr) => {
                    const d = tr.details || {};
                    const leg = (tr.legs && tr.legs[0]) || {};
                    const transferLegs: any[] = Array.isArray(d.legs) && d.legs.length > 0 ? d.legs : [];
                    return (
                      <div key={tr._id} className="mb-item-card">
                        <div className="mb-item-head">
                          <div>
                            <p className="mb-item-title">{d.title || tr.title}</p>
                            <p className="mb-item-sub">
                              {(() => {
                                const startStr = d.startDate || tr.serviceDate || leg.date;
                                const endStr = d.endDate;
                                if (endStr && startStr && String(endStr).split("T")[0] > String(startStr).split("T")[0]) {
                                  const ms = new Date(endStr).getTime() - new Date(startStr).getTime();
                                  const days = !isNaN(ms) ? Math.round(ms / 86400000) + 1 : 0;
                                  return `${formatShortDate(startStr)} → ${formatShortDate(endStr)}${days > 1 ? ` (${days} Days)` : ""}`;
                                }
                                return formatShortDate(startStr);
                              })()}
                              {!transferLegs.length ? ` · ${(d.from || d.pickup || leg.from || "—")} → ${(d.to || d.drop || leg.to || "—")}` : ""}
                            </p>
                          </div>
                          {(d.pnr || tr.referenceCode || Number(tr.sellingPrice) > 0 || singleFallbackTotal > 0) && (
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                              {(d.pnr || tr.referenceCode) && (
                                <span className="mb-ref-chip">Ref: {d.pnr || tr.referenceCode}</span>
                              )}
                              {renderServicePriceBadge(tr.sellingPrice)}
                            </div>
                          )}
                        </div>

                        {transferLegs.length > 0 && (
                          <div>
                            {transferLegs.map((tl, lIdx) => (
                              <div key={lIdx} className="mb-leg-box">
                                <strong>{lIdx + 1}. {tl.from || "Pickup"} → {tl.to || "Drop"}</strong>
                                {tl.transferType ? ` · ${tl.transferType}` : ""}
                                {tl.vehicleType ? ` (${tl.vehicleType})` : ""}
                                {Array.isArray(tl.stops) && tl.stops.length > 0 && (
                                  <div style={{ fontSize: "12px", color: "#4a7a85", marginTop: "3px" }}>
                                    Stops: {tl.stops.join(" → ")}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {(d.coachBerth || d.travelClass || d.vehicleType || d.seatOrTicket) && (
                          <p style={{ fontSize: "12px", color: "#4a7a85", marginTop: "8px" }}>
                            {[d.travelClass, d.coachBerth, d.vehicleType, d.seatOrTicket].filter(Boolean).join(" · ")}
                          </p>
                        )}

                        {Array.isArray(d.detailPoints) && d.detailPoints.length > 0 && (
                          <ul className="mb-ul">
                            {d.detailPoints.map((pt: string, pIdx: number) => <li key={pIdx}>{pt}</li>)}
                          </ul>
                        )}

                        {Array.isArray(d.images) && d.images.length > 0 && (
                          <div className="mb-gal-grid">
                            {d.images.map((imgUrl: string, iIdx: number) => (
                              <div key={iIdx} className="mb-gal-item">
                                <img src={imgUrl} alt="Transfer photo" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Accommodations */}
            {accommodations.length > 0 && (
              <section className="mb-card">
                <h2 className="mb-section-title">Hotel &amp; Stay Details</h2>
                <div className="mb-item-stack">
                  {accommodations.map((acc) => {
                    const d = acc.details || {};
                    const roomCats: any[] = Array.isArray(d.roomCategories) ? d.roomCategories : [];
                    const stayOpts: any[] = d.hasOptions && Array.isArray(d.options) ? d.options : [];
                    return (
                      <div key={acc._id} className="mb-item-card">
                        <div className="mb-item-head">
                          <div>
                            <p className="mb-item-title">
                              {acc.name} {acc.area ? `· ${acc.area}` : ""}
                            </p>
                            {d.rating && (
                              <span style={{ fontSize: "12px", fontWeight: 700, color: "#d97706", display: "inline-block", marginTop: "2px" }}>
                                ★ {d.rating}
                              </span>
                            )}
                          </div>
                          {(acc.confirmationNumber || Number(acc.sellingPrice) > 0 || singleFallbackTotal > 0) && (
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                              {acc.confirmationNumber && (
                                <span className="mb-ref-chip" style={{ color: "#15803d", borderColor: "#bbf7d0", background: "#f0fdf4" }}>
                                  Conf #: {acc.confirmationNumber}
                                </span>
                              )}
                              {renderServicePriceBadge(acc.sellingPrice)}
                            </div>
                          )}
                        </div>

                        <div className="mb-specs-grid">
                          <div>
                            <span className="mb-spec-label">Check-In</span>
                            <span className="mb-spec-val">{d.checkIn || formatShortDate(acc.checkIn)}</span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Check-Out</span>
                            <span className="mb-spec-val">
                              {d.checkOut || formatShortDate(acc.checkOut)}
                              {d.nights ? ` (${String(d.nights).replace(/\s*nights?/i, "").trim()}N)` : ""}
                            </span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Room &amp; Meal Plan</span>
                            <span className="mb-spec-val">
                              {roomCats.length > 0
                                ? roomCats.map((c) => `${c.rooms || 1}x ${c.roomType || "Room"}`).join(", ")
                                : (acc.roomCategory || (typeof d.roomCategories === "string" ? d.roomCategories : "") || "Standard")}{" "}
                              · {acc.mealPlan || d.mealPlan || "EP"}
                            </span>
                          </div>
                        </div>

                        {d.showRemarkToCustomer && d.remark && (
                          <p style={{ marginTop: "10px", fontSize: "13px", background: "#ffffff", border: "1px solid #d4ecf0", borderRadius: "10px", padding: "10px 14px", color: "#1a3a42" }}>
                            {d.remark}
                          </p>
                        )}

                        {stayOpts.length > 0 && (
                          <div style={{ marginTop: "14px" }}>
                            <p style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#004d5e", marginBottom: "8px" }}>
                              Available Hotel Options
                            </p>
                            <div className="mb-opt-grid">
                              {stayOpts.map((opt: any, oIdx: number) => (
                                <div key={opt.optionId || oIdx} className="mb-opt-card">
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                                    <strong style={{ fontSize: "13px", color: "#0a1a1f" }}>{opt.name || "Hotel Option"}</strong>
                                    <span style={{ fontSize: "12px", fontWeight: 700, color: opt.isDefault ? "#15803d" : "#007a96" }}>
                                      {opt.isDefault ? "Base Included" : `+${formatINR(opt.priceDifference || 0)}`}
                                    </span>
                                  </div>
                                  <p style={{ fontSize: "12px", color: "#4a7a85", margin: 0 }}>
                                    {[opt.roomType, opt.rating].filter(Boolean).join(" · ")}
                                  </p>
                                  {opt.remark && <p style={{ fontSize: "12px", color: "#1a3a42", marginTop: "6px" }}>{opt.remark}</p>}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {Array.isArray(d.images) && d.images.length > 0 && (
                          <div className="mb-gal-grid">
                            {d.images.map((imgUrl: string, iIdx: number) => (
                              <div key={iIdx} className="mb-gal-item">
                                <img src={imgUrl} alt="Hotel photo" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Activities */}
            {sightseeingActivities.length > 0 && (
              <section className="mb-card">
                <h2 className="mb-section-title">Activities &amp; Sightseeing</h2>
                <div className="mb-item-stack">
                  {sightseeingActivities.map((act) => {
                    const d = act.details || {};
                    const actItems: any[] = Array.isArray(d.activityItems) ? d.activityItems : [];
                    const incList: string[] = Array.isArray(d.inclusionsList) ? d.inclusionsList : [];
                    return (
                      <div key={act._id} className="mb-item-card">
                        <div className="mb-item-head">
                          <div>
                            <p className="mb-item-title">{act.title}</p>
                            <p className="mb-item-sub">
                              {formatShortDate(d.date || act.date)} {d.timeSlot ? `· ${d.timeSlot}` : ""}{" "}
                              {d.venue ? `· ${d.venue}` : ""}
                            </p>
                          </div>
                          {(act.referenceCode || Number(act.sellingPrice) > 0 || singleFallbackTotal > 0) && (
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                              {act.referenceCode && <span className="mb-ref-chip">Pass: {act.referenceCode}</span>}
                              {renderServicePriceBadge(act.sellingPrice)}
                            </div>
                          )}
                        </div>

                        {actItems.length > 0 && (
                          <div className="mb-act-items-grid">
                            {actItems.map((item, idx2) => {
                              const thumb = item.image || (Array.isArray(item.images) && item.images[0]);
                              return (
                                <div key={idx2} className="mb-act-item">
                                  {thumb && <img src={thumb} alt={item.title} className="mb-act-thumb" />}
                                  <div>
                                    <p style={{ fontSize: "13px", fontWeight: 700, color: "#0a1a1f", margin: "0 0 4px 0" }}>{item.title}</p>
                                    {item.description && <p style={{ fontSize: "12px", color: "#4a7a85", margin: 0 }}>{item.description}</p>}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {incList.length > 0 ? (
                          <ul className="mb-ul">
                            {incList.map((pt, iIdx) => <li key={iIdx}>{pt}</li>)}
                          </ul>
                        ) : (d.inclusions || act.description) ? (
                          <p style={{ fontSize: "13px", color: "#4a7a85", marginTop: "8px" }}>{d.inclusions || act.description}</p>
                        ) : null}

                        {Array.isArray(d.images) && d.images.length > 0 && (
                          <div className="mb-gal-grid">
                            {d.images.map((imgUrl: string, iIdx: number) => (
                              <div key={iIdx} className="mb-gal-item">
                                <img src={imgUrl} alt="Activity photo" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Visa Assistance & Documentation */}
            {visaServices.length > 0 && (
              <section className="mb-card">
                <h2 className="mb-section-title">Visa Assistance &amp; Documentation</h2>
                <div className="mb-item-stack">
                  {visaServices.map((vs) => {
                    const d = vs.details || {};
                    const checklist: string[] = Array.isArray(d.checklist)
                      ? d.checklist
                      : vs.description
                        ? String(vs.description).split(" · ").filter(Boolean)
                        : [];
                    return (
                      <div key={vs._id} className="mb-item-card">
                        <div className="mb-item-head">
                          <div>
                            <p className="mb-item-title">
                              {d.country ? `${d.country} · ` : ""}{d.visaType || vs.title}
                            </p>
                            <p className="mb-item-sub">
                              {[d.entryType, d.stayValidity, d.processingTime].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          {(vs.referenceCode || Number(vs.sellingPrice) > 0 || singleFallbackTotal > 0) && (
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                              {vs.referenceCode && <span className="mb-ref-chip">Ref: {vs.referenceCode}</span>}
                              {renderServicePriceBadge(vs.sellingPrice)}
                            </div>
                          )}
                        </div>

                        <div className="mb-specs-grid">
                          <div>
                            <span className="mb-spec-label">Filing / Biometrics</span>
                            <span className="mb-spec-val">
                              {d.biometricsMode || "Embassy / E-Visa"}{d.vfsCity ? ` (${d.vfsCity})` : ""}
                            </span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Target Date</span>
                            <span className="mb-spec-val">{formatShortDate(vs.date)}</span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Stay &amp; Validity</span>
                            <span className="mb-spec-val">{d.stayValidity || "As per Visa Grant"}</span>
                          </div>
                        </div>

                        {checklist.length > 0 && (
                          <div style={{ marginTop: "10px" }}>
                            <span className="mb-spec-label" style={{ display: "block", marginBottom: "4px" }}>
                              Required Document Checklist
                            </span>
                            <ul className="mb-ul">
                              {checklist.map((docItem, ci) => <li key={ci}>{docItem}</li>)}
                            </ul>
                          </div>
                        )}

                        {d.disclaimer && (
                          <p style={{ marginTop: "10px", fontSize: "12px", color: "#92400e", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", padding: "8px 12px" }}>
                            {d.disclaimer}
                          </p>
                        )}

                        {Array.isArray(d.images) && d.images.length > 0 && (
                          <div className="mb-gal-grid">
                            {d.images.map((imgUrl: string, vi: number) => (
                              <div key={vi} className="mb-gal-item">
                                <img src={imgUrl} alt="Visa visual" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Travel & Medical Insurance */}
            {insuranceServices.length > 0 && (
              <section className="mb-card">
                <h2 className="mb-section-title">Travel &amp; Medical Insurance</h2>
                <div className="mb-item-stack">
                  {insuranceServices.map((ins) => {
                    const d = ins.details || {};
                    const benefits: string[] = Array.isArray(d.benefits)
                      ? d.benefits
                      : ins.description
                        ? String(ins.description).split(" · ").filter(Boolean)
                        : [];
                    return (
                      <div key={ins._id} className="mb-item-card">
                        <div className="mb-item-head">
                          <div>
                            <p className="mb-item-title">
                              {d.insurer || "Travel Insurance"}{d.planName ? ` · ${d.planName}` : ""}
                            </p>
                            <p className="mb-item-sub">
                              {[d.coverageAmount ? `Sum Insured: ${d.coverageAmount}` : "", d.region].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          {(ins.referenceCode || Number(ins.sellingPrice) > 0 || singleFallbackTotal > 0) && (
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                              {ins.referenceCode && <span className="mb-ref-chip">Policy Ref: {ins.referenceCode}</span>}
                              {renderServicePriceBadge(ins.sellingPrice)}
                            </div>
                          )}
                        </div>

                        <div className="mb-specs-grid">
                          <div>
                            <span className="mb-spec-label">Coverage Limit</span>
                            <span className="mb-spec-val">{d.coverageAmount || "As per Policy"}</span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Policy Period</span>
                            <span className="mb-spec-val">
                              {formatShortDate(d.startDate || ins.date)} → {formatShortDate(d.endDate || op.travelDates?.end)}
                            </span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Region &amp; Deductible</span>
                            <span className="mb-spec-val">
                              {[d.region, d.deductible].filter(Boolean).join(" · ") || "Worldwide"}
                            </span>
                          </div>
                        </div>

                        {benefits.length > 0 && (
                          <div style={{ marginTop: "10px" }}>
                            <span className="mb-spec-label" style={{ display: "block", marginBottom: "4px" }}>
                              Covered Policy Benefits
                            </span>
                            <ul className="mb-ul">
                              {benefits.map((bItem, bi) => <li key={bi}>{bItem}</li>)}
                            </ul>
                          </div>
                        )}

                        {d.disclaimer && (
                          <p style={{ marginTop: "8px", fontSize: "12px", color: "#4a7a85" }}>{d.disclaimer}</p>
                        )}

                        {Array.isArray(d.images) && d.images.length > 0 && (
                          <div className="mb-gal-grid">
                            {d.images.map((imgUrl: string, ii: number) => (
                              <div key={ii} className="mb-gal-item">
                                <img src={imgUrl} alt="Insurance visual" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Other Third-Party Agency Services (Forex / eSIM / Passport / Lounge) */}
            {otherAgencyServices.length > 0 && (
              <section className="mb-card">
                <h2 className="mb-section-title">Travel Concierge &amp; Ancillary Services</h2>
                <div className="mb-item-stack">
                  {otherAgencyServices.map((srv) => {
                    const d = srv.details || {};
                    const deliverables: string[] = Array.isArray(d.deliverables)
                      ? d.deliverables
                      : srv.description
                        ? String(srv.description).split(" · ").filter(Boolean)
                        : [];
                    return (
                      <div key={srv._id} className="mb-item-card">
                        <div className="mb-item-head">
                          <div>
                            <p className="mb-item-title">{d.serviceName || srv.title}</p>
                            <p className="mb-item-sub">
                              {[d.serviceCategoryLabel, d.provider, formatShortDate(srv.date)].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          {(srv.referenceCode || Number(srv.sellingPrice) > 0 || singleFallbackTotal > 0) && (
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                              {srv.referenceCode && <span className="mb-ref-chip">Ref: {srv.referenceCode}</span>}
                              {renderServicePriceBadge(srv.sellingPrice)}
                            </div>
                          )}
                        </div>

                        <div className="mb-specs-grid">
                          <div>
                            <span className="mb-spec-label">Category</span>
                            <span className="mb-spec-val">{d.serviceCategoryLabel || "Agency Service"}</span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Validity / Quota</span>
                            <span className="mb-spec-val">{d.validity || "As per Plan"}</span>
                          </div>
                          <div>
                            <span className="mb-spec-label">Fulfilment Mode</span>
                            <span className="mb-spec-val">{d.fulfilmentMode || "Digital / Coordinator"}</span>
                          </div>
                        </div>

                        {deliverables.length > 0 && (
                          <ul className="mb-ul">
                            {deliverables.map((dlItem, di) => <li key={di}>{dlItem}</li>)}
                          </ul>
                        )}

                        {d.notes && (
                          <p style={{ marginTop: "8px", fontSize: "12px", color: "#4a7a85" }}>{d.notes}</p>
                        )}

                        {Array.isArray(d.images) && d.images.length > 0 && (
                          <div className="mb-gal-grid">
                            {d.images.map((imgUrl: string, oi: number) => (
                              <div key={oi} className="mb-gal-item">
                                <img src={imgUrl} alt="Service visual" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Highlights, Inclusions, Exclusions & Policies */}
            {((op.microMeta?.highlights && op.microMeta.highlights.length > 0) ||
              (op.microMeta?.inclusions && op.microMeta.inclusions.length > 0) ||
              (op.microMeta?.exclusions && op.microMeta.exclusions.length > 0) ||
              (op.microMeta?.policies && op.microMeta.policies.length > 0)) && (
              <div className="mb-info-grid">
                {op.microMeta?.highlights && op.microMeta.highlights.length > 0 && (
                  <div className="mb-card">
                    <h3 className="mb-section-title">Key Highlights</h3>
                    <ul className="mb-ul">
                      {op.microMeta.highlights.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
                {op.microMeta?.inclusions && op.microMeta.inclusions.length > 0 && (
                  <div className="mb-card" style={{ borderColor: "#bbf7d0" }}>
                    <h3 className="mb-section-title" style={{ color: "#15803d" }}>Inclusions</h3>
                    <ul className="mb-ul">
                      {op.microMeta.inclusions.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
                {op.microMeta?.exclusions && op.microMeta.exclusions.length > 0 && (
                  <div className="mb-card" style={{ borderColor: "#fecdd3" }}>
                    <h3 className="mb-section-title" style={{ color: "#be123c" }}>Exclusions</h3>
                    <ul className="mb-ul">
                      {op.microMeta.exclusions.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
                {op.microMeta?.policies && op.microMeta.policies.length > 0 && (
                  <div className="mb-card" style={{ borderColor: "#fde68a" }}>
                    <h3 className="mb-section-title" style={{ color: "#92400e" }}>Fare &amp; Cancellation Policies</h3>
                    <ul className="mb-ul">
                      {op.microMeta.policies.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {op.microMeta?.notes && (
              <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "16px", padding: "16px 20px", fontSize: "13px", color: "#78350f" }}>
                <strong style={{ display: "block", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "6px" }}>
                  Important Notes
                </strong>
                {op.microMeta.notes}
              </div>
            )}
          </div>

          {/* Right Sticky Payment Sidebar */}
          <div className="mb-col-side">
            <section className="mb-card">
              <h2 className="mb-section-title">
                {isQuote ? "Quotation Price Breakdown" : "Payment Summary & Checkout"}
              </h2>

              {allQuoteItems.some((item) => item.amount > 0) && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px", paddingBottom: "12px", borderBottom: "1px dashed #d4ecf0", fontSize: "12.5px" }}>
                  {allQuoteItems.map((item, idx) => (
                    <div key={item.id || idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "10px", color: "#1a3a42" }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {idx + 1}. {item.label}
                      </span>
                      <strong style={{ flexShrink: 0, color: "#004d5e" }}>{formatINR(item.amount)}</strong>
                    </div>
                  ))}
                  {pax > 1 && op.sellingPrice > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", color: "#4a7a85", marginTop: "2px" }}>
                      <span>Per Person ({guestSummary})</span>
                      <strong style={{ color: "#007a96" }}>{formatINR(Math.round(op.sellingPrice / pax))} / person</strong>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px", fontSize: "13px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", color: "#4a7a85" }}>
                  <span>Total Amount</span>
                  <strong style={{ color: "#0a1a1f" }}>{formatINR(op.sellingPrice)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "#4a7a85" }}>
                  <span>Total Paid</span>
                  <strong style={{ color: "#15803d" }}>{formatINR(op.totalPaid)}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "8px", borderTop: "1px solid #e7f4f6", fontSize: "15px" }}>
                  <strong style={{ color: "#004d5e" }}>Balance Due</strong>
                  <strong style={{ color: op.pendingAmount > 0 ? "#d97706" : "#15803d" }}>{formatINR(op.pendingAmount)}</strong>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {customerPayments.map((cp) => {
                  const due = Math.max(0, (cp.amount || 0) - (cp.paidAmount || 0));
                  const isPaid = cp.status === "paid" || due <= 0;
                  return (
                    <div key={cp._id} className="mb-pay-row">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                        <div>
                          <p style={{ fontSize: "14px", fontWeight: 700, color: "#0a1a1f", margin: 0 }}>{cp.milestone}</p>
                          <p style={{ fontSize: "12px", color: "#4a7a85", marginTop: "4px" }}>
                            Amount: {formatINR(cp.amount)} · Paid: {formatINR(cp.paidAmount)}
                            {due > 0 ? ` · Due: ${formatINR(due)}` : ""}
                          </p>
                          {cp.dueDate && (
                            <p style={{ fontSize: "11px", color: "#6b8f96", marginTop: "2px" }}>
                              Due Date: {formatShortDate(cp.dueDate)}
                            </p>
                          )}
                        </div>
                        {isPaid && <span className="mb-status-paid">Paid</span>}
                        {!isPaid && cp.financeStatus === "pending_approval" && (
                          <span className="mb-status-pending">Under Verification</span>
                        )}
                      </div>

                      {!isPaid && cp.financeStatus !== "pending_approval" && (
                        <button
                          type="button"
                          onClick={() => handlePayInstallment(cp)}
                          disabled={payingId === cp._id}
                          className="mb-pay-btn"
                        >
                          {payingId === cp._id ? "Opening Razorpay..." : `Pay ${formatINR(due)} Now`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <div className="mb-support-card">
              <strong style={{ color: "#004d5e", display: "block", marginBottom: "4px" }}>Need Assistance?</strong>
              LetsLive Tours Travel Desk<br />
              Phone / WhatsApp: <strong>+91 77700 88299</strong><br />
              Email: <strong>info.letslive@gmail.com</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
