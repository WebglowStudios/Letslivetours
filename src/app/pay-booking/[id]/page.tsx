"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { openRazorpayCheckout } from "@/lib/razorpay";

interface TravellerSummary {
  name: string;
  type: "adult" | "child" | "infant";
  age?: number;
}

interface BookingPayDetails {
  _id: string;
  bookingId: string;
  bookingStatus: string;
  paymentStatus: string;
  paymentFinanceStatus?: string;
  packageName: string;
  packageSlug?: string;
  duration?: string | { nights?: number; days?: number };
  travelDate?: string;
  returnDate?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  travellers: { adults: number; children: number; infants: number };
  travellerNames: TravellerSummary[];
  totalAmount: number;
  paidAmount: number;
  pendingFinanceAmount?: number;
  remainingAmount: number;
  suggestedAmount: number;
  keyId: string;
}

function PayBookingContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const bookingId = params?.id as string;
  const token = searchParams?.get("token") || "";

  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState<BookingPayDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [paidFully, setPaidFully] = useState(false);
  const [recentPaidAmount, setRecentPaidAmount] = useState<number | null>(null);
  const [editingAmount, setEditingAmount] = useState(false);
  const [amountInput, setAmountInput] = useState("");

  const fetchDetails = useCallback(async () => {
    if (!bookingId || !token) {
      setError("Invalid payment link. Please request a fresh link from your LetsLive travel advisor.");
      setLoading(false);
      return;
    }

    try {
      const res = await api.get(
        `/payments/public-booking/${bookingId}/details?token=${encodeURIComponent(token)}`
      );
      if (res.status === "success" && res.data) {
        const data: BookingPayDetails = res.data;
        setDetails(data);
        setAmountInput(data.suggestedAmount > 0 ? String(data.suggestedAmount) : "");
        const hasPendingFinance = (data.pendingFinanceAmount || 0) > 0;
        if (data.paymentStatus === "paid" || (data.remainingAmount <= 0 && !hasPendingFinance)) {
          setPaidFully(true);
        }
      } else {
        setError(res.message || "Could not load booking details.");
      }
    } catch (err: any) {
      setError(err?.message || "Invalid or expired payment link.");
    } finally {
      setLoading(false);
    }
  }, [bookingId, token]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  // Poll / re-check on window focus in case user switches back from a UPI app
  useEffect(() => {
    if (!bookingId || !token || paidFully) return;

    const prevPaid = details?.paidAmount ?? 0;
    const checkStatus = () => {
      api
        .get(`/payments/public-booking/${bookingId}/details?token=${encodeURIComponent(token)}`)
        .then((res) => {
          if (res.status === "success" && res.data) {
            const next: BookingPayDetails = res.data;
            if (next.paidAmount > prevPaid || next.remainingAmount <= 0) {
              setDetails(next);
              setRecentPaidAmount(next.paidAmount - prevPaid > 0 ? next.paidAmount - prevPaid : null);
              const hasPendingFinance = (next.pendingFinanceAmount || 0) > 0;
              if (next.paymentStatus === "paid" || (next.remainingAmount <= 0 && !hasPendingFinance)) {
                setPaidFully(true);
              } else {
                setAmountInput(String(next.remainingAmount));
              }
              setPaying(false);
            }
          }
        })
        .catch(() => {});
    };

    const onFocus = () => {
      if (document.visibilityState === "visible") checkStatus();
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const interval = paying ? setInterval(checkStatus, 3000) : null;

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      if (interval) clearInterval(interval);
    };
  }, [bookingId, token, paying, paidFully, details?.paidAmount]);

  const handlePayNow = async () => {
    if (!details || !token) return;
    setActionError(null);
    const payAmount = editingAmount ? Math.round(Number(amountInput)) : details.suggestedAmount;

    if (isNaN(payAmount) || payAmount <= 0) {
      setActionError("Please enter a valid amount greater than ₹0.");
      return;
    }
    if (payAmount > details.remainingAmount) {
      setActionError(`Amount cannot exceed the remaining balance of ₹${details.remainingAmount.toLocaleString("en-IN")}.`);
      return;
    }

    setPaying(true);
    try {
      const orderRes = await api.post(`/payments/public-booking/${bookingId}/create-order`, {
        token,
        customAmount: payAmount,
      });
      if (orderRes.status !== "success" || !orderRes.data) {
        setActionError(orderRes.message || "Could not start payment. Please try again.");
        setPaying(false);
        return;
      }

      const { orderId, amountPaise, keyId } = orderRes.data;

      await openRazorpayCheckout({
        key: keyId || details.keyId,
        amount: amountPaise,
        currency: "INR",
        name: "LetsLive Tours",
        description: `${details.packageName} (${details.bookingId})`,
        order_id: orderId,
        prefill: {
          name: details.customerName || "",
          email: details.customerEmail || "",
          contact: details.customerPhone || "",
        },
        theme: { color: "#00AECC" },
        modal: {
          ondismiss: () => setPaying(false),
        },
        handler: async (response) => {
          try {
            const verifyRes = await api.post(`/payments/public-booking/${bookingId}/verify`, {
              token,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              amount: payAmount,
            });
            const updated: BookingPayDetails | undefined = verifyRes?.data;
            if (updated) {
              setDetails(updated);
              setRecentPaidAmount(payAmount);
              const hasPendingFin = (updated.pendingFinanceAmount || 0) > 0;
              if (updated.paymentStatus === "paid" || (updated.remainingAmount <= 0 && !hasPendingFin)) {
                setPaidFully(true);
              } else {
                setAmountInput(String(updated.remainingAmount));
                setEditingAmount(false);
              }
            } else {
              setPaidFully(true);
              setRecentPaidAmount(payAmount);
            }
          } catch (verifyErr: any) {
            setActionError(
              verifyErr?.message ||
                `Payment (${response.razorpay_payment_id}) was received, but confirmation verification needs review. Please contact +91 77700 88466.`
            );
          } finally {
            setPaying(false);
          }
        },
      });
    } catch (err: any) {
      setActionError(err?.message || "Failed to open Razorpay payment gateway. Please try again.");
      setPaying(false);
    }
  };

  const formatDate = (val?: string) => {
    if (!val) return "TBD";
    const d = new Date(val);
    if (isNaN(d.getTime())) return "TBD";
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };

  const formatDuration = (dur?: string | { nights?: number; days?: number } | null) => {
    if (!dur) return "";
    if (typeof dur === "string") return dur;
    if (typeof dur === "object") {
      const n = dur.nights ?? 0;
      const d = dur.days ?? 0;
      return n > 0 || d > 0 ? `${n}N / ${d}D` : "";
    }
    return String(dur);
  };

  const formattedDuration = formatDuration(details?.duration);

  const payButtonAmount = editingAmount ? Math.round(Number(amountInput || 0)) : (details?.suggestedAmount || 0);
  const isCustomAmountInvalid = Boolean(
    editingAmount && details && (isNaN(payButtonAmount) || payButtonAmount <= 0 || payButtonAmount > details.remainingAmount)
  );
  const isUnderVerification = Boolean(
    details && details.remainingAmount <= 0 && (details.pendingFinanceAmount || 0) > 0 && details.paymentStatus !== "paid"
  );

  return (
    <>
      <style dangerouslySetInnerHTML={{
        __html: `
        .paybook-page {
          min-height: 100vh;
          background: linear-gradient(180deg, #effbfc 0%, #f8fafc 100%);
          display: flex;
          flex-direction: column;
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          padding: 2rem 1rem;
        }
        .paybook-wrap {
          width: 100%;
          max-width: 560px;
          margin: auto;
          background: #ffffff;
          border-radius: 22px;
          box-shadow: 0 14px 44px rgba(0, 77, 94, 0.12);
          border: 1px solid #e2e8f0;
          overflow: hidden;
        }
        .paybook-header {
          background: linear-gradient(135deg, #004d5e 0%, #00aecc 100%);
          padding: 1.75rem 2rem;
          color: #ffffff;
          text-align: center;
        }
        .paybook-brand {
          font-size: 0.78rem;
          text-transform: uppercase;
          letter-spacing: 0.12em;
          font-weight: 700;
          opacity: 0.9;
          margin-bottom: 0.35rem;
        }
        .paybook-title {
          font-size: 1.5rem;
          font-weight: 700;
          margin: 0;
        }
        .paybook-sub {
          font-size: 0.92rem;
          opacity: 0.92;
          margin: 0.4rem 0 0 0;
        }
        .paybook-body {
          padding: 1.75rem 2rem 2rem 2rem;
        }
        .paybook-section {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          padding: 1.15rem 1.25rem;
          margin-bottom: 1.15rem;
        }
        .paybook-kicker {
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #64748b;
          margin: 0 0 0.5rem 0;
        }
        .paybook-pkg {
          font-size: 1.2rem;
          font-weight: 700;
          color: #0f172a;
          margin: 0 0 0.35rem 0;
        }
        .paybook-meta {
          font-size: 0.95rem;
          color: #334155;
          line-height: 1.55;
        }
        .paybook-pill-row {
          display: flex;
          flex-wrap: wrap;
          gap: 0.45rem;
          margin-top: 0.65rem;
        }
        .paybook-pill {
          background: #e0f7fa;
          color: #004d5e;
          font-size: 0.84rem;
          font-weight: 600;
          padding: 0.3rem 0.65rem;
          border-radius: 999px;
        }
        .paybook-trav-list {
          margin: 0;
          padding: 0;
          list-style: none;
          display: flex;
          flex-direction: column;
          gap: 0.45rem;
        }
        .paybook-trav-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.95rem;
          color: #1e293b;
          background: #ffffff;
          padding: 0.55rem 0.85rem;
          border-radius: 10px;
          border: 1px solid #e2e8f0;
        }
        .paybook-trav-tag {
          font-size: 0.78rem;
          font-weight: 600;
          color: #475569;
          text-transform: capitalize;
        }
        .paybook-amounts {
          background: #f0fdfa;
          border: 1.5px solid #99f6e4;
          border-radius: 14px;
          padding: 1.25rem;
          margin-bottom: 1.25rem;
        }
        .paybook-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.98rem;
          color: #334155;
          margin-bottom: 0.6rem;
        }
        .paybook-row:last-child {
          margin-bottom: 0;
        }
        .paybook-row.highlight {
          margin-top: 0.75rem;
          padding-top: 0.75rem;
          border-top: 1px dashed #5eead4;
        }
        .paybook-due-label {
          font-size: 1.12rem;
          font-weight: 700;
          color: #0f172a;
        }
        .paybook-due-val {
          font-size: 1.65rem;
          font-weight: 800;
          color: #004d5e;
        }
        .paybook-btn {
          width: 100%;
          padding: 1rem 1.25rem;
          background: #00aecc;
          color: #ffffff;
          border: none;
          border-radius: 14px;
          font-size: 1.2rem;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(0, 174, 204, 0.28);
          transition: background-color 0.2s, transform 0.1s;
        }
        .paybook-btn:hover {
          background: #0095b0;
        }
        .paybook-btn:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }
        .paybook-link-btn {
          background: none;
          border: none;
          color: #0284c7;
          font-size: 0.85rem;
          font-weight: 600;
          cursor: pointer;
          text-decoration: underline;
          padding: 0;
          margin-top: 0.5rem;
        }
        .paybook-status {
          text-align: center;
          padding: 2rem 0.5rem;
        }
        .paybook-icon {
          width: 68px;
          height: 68px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 1rem auto;
          font-size: 2rem;
          font-weight: 700;
        }
        .paybook-icon.loading { background: #e0f7fa; color: #00aecc; }
        .paybook-icon.error { background: #fee2e2; color: #dc2626; }
        .paybook-icon.success { background: #dcfce7; color: #16a34a; }
        .paybook-footer {
          text-align: center;
          font-size: 0.8rem;
          color: #64748b;
          margin-top: 1rem;
          line-height: 1.5;
        }
        `
      }} />

      <div className="paybook-page">
        <div className="paybook-wrap">
          <div className="paybook-header">
            <div className="paybook-brand">LetsLive Tours</div>
            <h1 className="paybook-title">Review Booking & Pay</h1>
            <p className="paybook-sub">All your trip details are pre-filled — simply check &amp; pay securely</p>
          </div>

          <div className="paybook-body">
            {loading ? (
              <div className="paybook-status">
                <div className="paybook-icon loading">...</div>
                <p style={{ color: "#475569", fontSize: "1rem", margin: 0 }}>
                  Loading your booking summary...
                </p>
              </div>
            ) : error ? (
              <div className="paybook-status">
                <div className="paybook-icon error">!</div>
                <h2 style={{ fontSize: "1.25rem", color: "#0f172a", margin: "0 0 0.5rem 0" }}>
                  Unable to Load Link
                </h2>
                <p style={{ color: "#64748b", fontSize: "0.95rem", margin: 0 }}>{error}</p>
              </div>
            ) : paidFully && details ? (
              <div className="paybook-status">
                <div className="paybook-icon success">✓</div>
                <h2 style={{ fontSize: "1.35rem", color: "#0f172a", margin: "0 0 0.5rem 0" }}>
                  Payment Confirmed!
                </h2>
                <p style={{ color: "#475569", fontSize: "1rem", lineHeight: 1.6, margin: "0 0 1.25rem 0" }}>
                  Thank you, <strong>{details.customerName}</strong>! Your payment for{" "}
                  <strong>{details.packageName}</strong> ({details.bookingId}) is complete.
                  Our team has sent a confirmation email and will take care of everything from here.
                </p>
                <div className="paybook-section" style={{ textAlign: "left" }}>
                  <div className="paybook-row">
                    <span>Booking Reference</span>
                    <strong>{details.bookingId}</strong>
                  </div>
                  <div className="paybook-row">
                    <span>Total Paid</span>
                    <strong style={{ color: "#15803d" }}>
                      ₹{details.paidAmount.toLocaleString("en-IN")}
                    </strong>
                  </div>
                </div>
              </div>
            ) : isUnderVerification && details ? (
              <div className="paybook-status">
                <div className="paybook-icon loading">⏳</div>
                <h2 style={{ fontSize: "1.3rem", color: "#0f172a", margin: "0 0 0.5rem 0" }}>
                  Payment Under Verification
                </h2>
                <p style={{ color: "#475569", fontSize: "0.98rem", lineHeight: 1.6, margin: 0 }}>
                  An offline/bank payment of{" "}
                  <strong>₹{(details.pendingFinanceAmount || 0).toLocaleString("en-IN")}</strong> for{" "}
                  <strong>{details.packageName}</strong> ({details.bookingId}) is currently awaiting confirmation by our accounts team. No additional payment is needed right now.
                </p>
              </div>
            ) : details ? (
              <div>
                {actionError && (
                  <div
                    style={{
                      background: "#fef2f2",
                      border: "1px solid #fecaca",
                      color: "#b91c1c",
                      padding: "0.85rem 1rem",
                      borderRadius: "12px",
                      fontSize: "0.92rem",
                      marginBottom: "1rem",
                      fontWeight: 600,
                    }}
                  >
                    {actionError}
                  </div>
                )}
                {recentPaidAmount !== null && recentPaidAmount > 0 && (
                  <div
                    style={{
                      background: "#dcfce7",
                      border: "1px solid #86efac",
                      color: "#166534",
                      padding: "0.9rem 1rem",
                      borderRadius: "12px",
                      fontSize: "0.95rem",
                      marginBottom: "1rem",
                      fontWeight: 600,
                    }}
                  >
                    ✓ Payment of ₹{recentPaidAmount.toLocaleString("en-IN")} received! Remaining balance: ₹
                    {details.remainingAmount.toLocaleString("en-IN")}.
                  </div>
                )}

                {/* Trip Summary */}
                <div className="paybook-section">
                  <p className="paybook-kicker">Trip Details</p>
                  <h2 className="paybook-pkg">{details.packageName}</h2>
                  <div className="paybook-meta">
                    <div>
                      <strong>Booking Ref:</strong> {details.bookingId}
                    </div>
                    <div>
                      <strong>Travel Date:</strong> {formatDate(details.travelDate)}
                      {details.returnDate ? ` → ${formatDate(details.returnDate)}` : ""}
                    </div>
                  </div>
                  <div className="paybook-pill-row">
                    <span className="paybook-pill">
                      {details.travellers.adults} Adult{details.travellers.adults > 1 ? "s" : ""}
                      {details.travellers.children > 0 ? `, ${details.travellers.children} Child` : ""}
                      {details.travellers.infants > 0 ? `, ${details.travellers.infants} Infant` : ""}
                    </span>
                    {formattedDuration && <span className="paybook-pill">{formattedDuration}</span>}
                  </div>
                </div>

                {/* Guest & Travellers */}
                <div className="paybook-section">
                  <p className="paybook-kicker">Primary Contact &amp; Travellers</p>
                  <div className="paybook-meta" style={{ marginBottom: details.travellerNames.length > 0 ? "0.75rem" : 0 }}>
                    <strong>{details.customerName}</strong>
                    {details.customerPhone ? ` · ${details.customerPhone}` : ""}
                    {details.customerEmail ? (
                      <div style={{ fontSize: "0.88rem", color: "#475569" }}>{details.customerEmail}</div>
                    ) : null}
                  </div>
                  {details.travellerNames.length > 0 && (
                    <ul className="paybook-trav-list">
                      {details.travellerNames.map((t, idx) => (
                        <li key={idx} className="paybook-trav-item">
                          <span>
                            {idx + 1}. {t.name}
                            {t.age !== undefined ? ` (${t.age} yrs)` : ""}
                          </span>
                          <span className="paybook-trav-tag">{t.type}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Amount Breakdown */}
                <div className="paybook-amounts">
                  <div className="paybook-row">
                    <span>Total Package Cost</span>
                    <strong>₹{details.totalAmount.toLocaleString("en-IN")}</strong>
                  </div>
                  {details.paidAmount > 0 && (
                    <div className="paybook-row">
                      <span>Already Paid</span>
                      <strong style={{ color: "#15803d" }}>
                        -₹{details.paidAmount.toLocaleString("en-IN")}
                      </strong>
                    </div>
                  )}
                  {(details.pendingFinanceAmount || 0) > 0 && (
                    <div className="paybook-row">
                      <span>Pending Finance Approval</span>
                      <strong style={{ color: "#b45309" }}>
                        -₹{(details.pendingFinanceAmount || 0).toLocaleString("en-IN")}
                      </strong>
                    </div>
                  )}
                  <div className="paybook-row">
                    <span>Remaining Balance</span>
                    <strong>₹{details.remainingAmount.toLocaleString("en-IN")}</strong>
                  </div>
                  <div className="paybook-row highlight">
                    <span className="paybook-due-label">Payable Now</span>
                    <span className="paybook-due-val">
                      ₹{Math.max(0, payButtonAmount).toLocaleString("en-IN")}
                    </span>
                  </div>

                  {!editingAmount ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAmountInput(String(details.suggestedAmount));
                        setEditingAmount(true);
                      }}
                      className="paybook-link-btn"
                    >
                      Pay a different amount (up to ₹{details.remainingAmount.toLocaleString("en-IN")})
                    </button>
                  ) : (
                    <div style={{ marginTop: "0.75rem" }}>
                      <label
                        style={{
                          display: "block",
                          fontSize: "0.82rem",
                          fontWeight: 600,
                          color: "#334155",
                          marginBottom: "0.35rem",
                        }}
                      >
                        Enter amount to pay now (₹)
                      </label>
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <input
                          type="number"
                          min={1}
                          max={details.remainingAmount}
                          value={amountInput}
                          onChange={(e) => {
                            setAmountInput(e.target.value);
                            setActionError(null);
                          }}
                          style={{
                            flex: 1,
                            padding: "0.7rem 0.85rem",
                            borderRadius: "10px",
                            border: isCustomAmountInvalid ? "1.5px solid #dc2626" : "1px solid #cbd5e1",
                            fontSize: "1.1rem",
                            fontWeight: 700,
                            color: "#0f172a",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setAmountInput(String(details.suggestedAmount));
                            setEditingAmount(false);
                            setActionError(null);
                          }}
                          style={{
                            padding: "0.7rem 0.9rem",
                            borderRadius: "10px",
                            border: "1px solid #cbd5e1",
                            background: "#ffffff",
                            fontSize: "0.85rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Reset
                        </button>
                      </div>
                      {isCustomAmountInvalid && (
                        <p style={{ color: "#dc2626", fontSize: "0.82rem", fontWeight: 600, margin: "0.4rem 0 0 0" }}>
                          Enter an amount between ₹1 and ₹{details.remainingAmount.toLocaleString("en-IN")}.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handlePayNow}
                  disabled={paying || payButtonAmount <= 0 || payButtonAmount > details.remainingAmount}
                  className="paybook-btn"
                >
                  {paying
                    ? "Opening Secure Payment..."
                    : `Pay ₹${Math.max(0, payButtonAmount).toLocaleString("en-IN")} Securely`}
                </button>

                <div className="paybook-footer">
                  100% Secure Payment via Razorpay (UPI, Cards, NetBanking)
                  <br />
                  Need help? Call LetsLive Tours on <strong>+91 77700 88466</strong>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

export default function PayBookingPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#effbfc", color: "#475569", fontFamily: "Inter, sans-serif" }}>
          Loading payment summary...
        </div>
      }
    >
      <PayBookingContent />
    </Suspense>
  );
}
