"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { openRazorpayCheckout } from "@/lib/razorpay";

interface PublicMicroResponse {
  operation: {
    _id: string;
    operationId: string;
    operationCategory?: string;
    microServiceTypes?: string[];
    customer?: { name?: string; email?: string; phone?: string; pax?: number };
    customers?: Array<{ name?: string; email?: string; phone?: string; pax?: number }>;
    destination?: string;
    travelDates?: { start?: string; end?: string };
    sellingPrice: number;
    totalPaid: number;
    pendingAmount: number;
    status: string;
    microMeta?: {
      bookingMode?: string;
      title?: string;
      travellers?: Array<{ id?: string; name?: string; type?: string; age?: number; idNumber?: string }>;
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

export default function PublicMicroBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading your travel proposal...
        </div>
      }
    >
      <PublicMicroBookingContent />
    </Suspense>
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
      <div className="min-h-screen flex items-center justify-center bg-[#f0f9fb] p-6">
        <div className="bg-white rounded-2xl shadow-sm border border-[#d4ecf0] px-8 py-6 text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-4 border-[#00AECC] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-semibold text-[#004d5e]">Loading your LetsLive itinerary...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f0f9fb] p-6">
        <div className="bg-white rounded-2xl shadow-md border border-red-200 max-w-md w-full p-8 text-center space-y-3">
          <h1 className="text-lg font-bold text-slate-900">Link Unavailable</h1>
          <p className="text-sm text-slate-600">{error || "We could not find this booking or quotation."}</p>
          <p className="text-xs text-slate-400">
            Need help? Call or WhatsApp +91 77700 88299 · info.letslive@gmail.com
          </p>
        </div>
      </div>
    );
  }

  const { operation: op, transports, accommodations, activities, customerPayments } = data;
  const leadName = op.customers?.[0]?.name || op.customer?.name || "Valued Guest";
  const pax = op.customers?.[0]?.pax || op.customer?.pax || 1;
  const travellers = op.microMeta?.travellers || [];
  const isQuote = op.microMeta?.bookingMode === "quote" || op.status === "planning";

  const flights = transports.filter((t) => t.type === "flight");
  const trains = transports.filter((t) => t.type === "train");
  const groundTransports = transports.filter((t) => t.type !== "flight" && t.type !== "train");

  // Group flights by optionGroup when alternatives exist
  const flightGroups = flights.reduce<Record<string, any[]>>((acc, fl) => {
    const grp = fl.optionGroup || "Primary Itinerary";
    if (!acc[grp]) acc[grp] = [];
    acc[grp].push(fl);
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-[#f0f9fb] text-slate-800 pb-14">
      {/* Top Brand Banner */}
      <div className="bg-gradient-to-r from-[#004d5e] via-[#00697e] to-[#00AECC] text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-7 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#b8f0f8]">
                LetsLive Tours
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/15 border border-white/25">
                {isQuote ? "Quotation Proposal" : "Booking Confirmation"}
              </span>
              <span className="font-mono text-[11px] font-bold bg-black/20 px-2 py-0.5 rounded">
                {op.operationId}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold leading-snug">
              {op.microMeta?.title || op.destination || op.operationId}
            </h1>
            <p className="text-xs sm:text-sm text-[#d8f6fa]">
              Prepared for <strong>{leadName}</strong> · {pax} {pax === 1 ? "Guest" : "Guests"} · Travel Date:{" "}
              <strong>{formatShortDate(op.travelDates?.start)}</strong>
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-xl px-4 py-3 text-right min-w-[175px]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#b8f0f8]">
              {op.pendingAmount > 0 ? "Balance Payable" : "Total Value"}
            </p>
            <p className="text-2xl font-extrabold text-white mt-0.5">
              {formatINR(op.pendingAmount > 0 ? op.pendingAmount : op.sellingPrice)}
            </p>
            <p className="text-[11px] text-[#d8f6fa] mt-0.5">
              Total: {formatINR(op.sellingPrice)} · Paid: {formatINR(op.totalPaid)}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-6 space-y-6">
        {toast && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm font-semibold flex items-center justify-between">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Hero & Gallery Media */}
        {(op.microMeta?.heroImage || (op.microMeta?.galleryImages && op.microMeta.galleryImages.length > 0)) && (
          <section className="space-y-3">
            {op.microMeta?.heroImage && (
              <div className="rounded-2xl overflow-hidden border border-[#d4ecf0] shadow-xs bg-white">
                <img
                  src={op.microMeta.heroImage}
                  alt={op.microMeta?.title || "Trip cover"}
                  className="w-full h-56 sm:h-72 object-cover"
                />
              </div>
            )}
            {op.microMeta?.galleryImages && op.microMeta.galleryImages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {op.microMeta.galleryImages.map((imgUrl, gIdx) => (
                  <div key={gIdx} className="rounded-xl overflow-hidden border border-[#d4ecf0] bg-white h-28">
                    <img src={imgUrl} alt={`Gallery ${gIdx + 1}`} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Travellers Roster */}
        {travellers.length > 0 && (
          <section className="bg-white rounded-2xl border border-[#d4ecf0] p-5 shadow-2xs">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#004d5e] mb-3">
              Guest &amp; Traveller Details ({travellers.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {travellers.map((t, idx) => (
                <div
                  key={t.id || idx}
                  className="rounded-xl bg-[#f7fcfd] border border-[#d4ecf0] px-3.5 py-2.5 text-xs"
                >
                  <p className="font-bold text-slate-900">{t.name || `Guest ${idx + 1}`}</p>
                  <p className="text-slate-500 capitalize mt-0.5">
                    {t.type || "Adult"}
                    {t.age ? ` · ${t.age} yrs` : ""}
                    {t.idNumber ? ` · ID: ${t.idNumber}` : ""}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Flights Section */}
        {flights.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#004d5e]">
              Flight Schedule {Object.keys(flightGroups).length > 1 ? "& Options" : ""}
            </h2>
            {Object.entries(flightGroups).map(([groupName, groupItems]) => {
              const grpTotal = groupItems.reduce((s, item) => s + (Number(item.sellingPrice) || 0), 0);
              return (
                <div key={groupName} className="bg-white rounded-2xl border border-[#d4ecf0] overflow-hidden shadow-2xs">
                  {Object.keys(flightGroups).length > 1 && (
                    <div className="px-5 py-2.5 bg-[#e6f7fa] border-b border-[#d4ecf0] flex items-center justify-between text-xs font-bold text-[#004d5e]">
                      <span>{groupName}</span>
                      <span>Option Fare: {formatINR(grpTotal)}</span>
                    </div>
                  )}
                  <div className="divide-y divide-slate-100">
                    {groupItems.map((fl) => {
                      const d = fl.details || {};
                      const leg = (fl.legs && fl.legs[0]) || {};
                      const from = d.from || leg.from || "—";
                      const to = d.to || leg.to || "—";
                      const airline = d.airline || fl.airline || leg.airline || "Airline";
                      const flightNo = d.flightNumber || fl.flightNumber || leg.flightNumber || "";
                      const pnr = d.pnr || fl.pnr || fl.referenceCode || "";
                      const schedule = d.schedule || `${leg.departureTime || ""} → ${leg.arrivalTime || ""}`.trim();
                      return (
                        <div key={fl._id} className="p-5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              {fl.logoUrl && (
                                <img
                                  src={fl.logoUrl}
                                  alt={airline}
                                  className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5"
                                />
                              )}
                              <div>
                                <p className="text-sm font-bold text-slate-900">
                                  {airline} {flightNo}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {formatShortDate(fl.serviceDate || leg.date)} · {d.stops || "Flight"}
                                  {d.duration ? ` · ${d.duration}` : ""}
                                </p>
                              </div>
                            </div>
                            {pnr && (
                              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#f0f9fb] text-[#00697e] border border-[#cde8ed]">
                                PNR: {pnr}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3 text-xs">
                            <div>
                              <span className="text-[10px] font-bold uppercase text-slate-400 block">Route</span>
                              <span className="font-semibold text-slate-800">{from} → {to}</span>
                            </div>
                            <div>
                              <span className="text-[10px] font-bold uppercase text-slate-400 block">Timing</span>
                              <span className="font-semibold text-slate-800">{schedule || "As per e-ticket"}</span>
                            </div>
                            <div>
                              <span className="text-[10px] font-bold uppercase text-slate-400 block">Baggage &amp; Fare</span>
                              <span className="font-semibold text-slate-800">
                                {[d.baggage, d.cabinClass, d.fareRule].filter(Boolean).join(" · ") || "Standard"}
                              </span>
                            </div>
                          </div>

                          {d.layover && (
                            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                              Layover: {d.layover}
                            </p>
                          )}

                          {Array.isArray(d.points) && d.points.length > 0 && (
                            <ul className="list-disc pl-5 text-xs text-slate-600 space-y-0.5">
                              {d.points.map((pt: string, pIdx: number) => (
                                <li key={pIdx}>{pt}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Trains & Ground Transfers */}
        {(trains.length > 0 || groundTransports.length > 0) && (
          <section className="bg-white rounded-2xl border border-[#d4ecf0] p-5 space-y-3 shadow-2xs">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#004d5e]">
              Trains, Transfers, Bus &amp; Ferry
            </h2>
            <div className="space-y-3">
              {[...trains, ...groundTransports].map((tr) => {
                const d = tr.details || {};
                const leg = (tr.legs && tr.legs[0]) || {};
                const transferLegs: any[] = Array.isArray(d.legs) && d.legs.length > 0 ? d.legs : [];
                return (
                  <div key={tr._id} className="rounded-xl bg-[#f8fcfd] border border-[#dceef2] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-slate-900 text-sm">{d.title || tr.title}</p>
                      {(d.pnr || tr.referenceCode) && (
                        <span className="font-mono text-[11px] font-bold text-[#00697e] bg-white px-2 py-0.5 rounded border border-[#cde8ed]">
                          Ref: {d.pnr || tr.referenceCode}
                        </span>
                      )}
                    </div>
                    {transferLegs.length > 0 ? (
                      <div className="space-y-1.5">
                        {transferLegs.map((tl, lIdx) => (
                          <div key={lIdx} className="bg-white rounded-lg border border-slate-200/80 px-3 py-2">
                            <p className="font-semibold text-slate-800">
                              {lIdx + 1}. {tl.from || "Pickup"} → {tl.to || "Drop"}
                              {tl.transferType ? ` · ${tl.transferType}` : ""}
                              {tl.vehicleType ? ` (${tl.vehicleType})` : ""}
                            </p>
                            {Array.isArray(tl.stops) && tl.stops.length > 0 && (
                              <p className="text-[11px] text-slate-500 mt-0.5">Stops: {tl.stops.join(" → ")}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-600">
                        {formatShortDate(tr.serviceDate || leg.date)} ·{" "}
                        {(d.from || d.pickup || leg.from || "—")} → {(d.to || d.drop || leg.to || "—")}
                      </p>
                    )}
                    {(d.coachBerth || d.travelClass || d.vehicleType || d.seatOrTicket) && (
                      <p className="text-slate-500">
                        {[d.travelClass, d.coachBerth, d.vehicleType, d.seatOrTicket].filter(Boolean).join(" · ")}
                      </p>
                    )}
                    {Array.isArray(d.detailPoints) && d.detailPoints.length > 0 && (
                      <ul className="list-disc pl-5 text-slate-600 space-y-0.5">
                        {d.detailPoints.map((pt: string, pIdx: number) => <li key={pIdx}>{pt}</li>)}
                      </ul>
                    )}
                    {Array.isArray(d.images) && d.images.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {d.images.map((imgUrl: string, iIdx: number) => (
                          <img key={iIdx} src={imgUrl} alt="Transfer photo" className="w-full h-24 object-cover rounded-lg border border-slate-200" />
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
          <section className="bg-white rounded-2xl border border-[#d4ecf0] p-5 space-y-3 shadow-2xs">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#004d5e]">
              Hotel &amp; Stay Details
            </h2>
            <div className="space-y-3">
              {accommodations.map((acc) => {
                const d = acc.details || {};
                const roomCats: any[] = Array.isArray(d.roomCategories) ? d.roomCategories : [];
                const stayOpts: any[] = d.hasOptions && Array.isArray(d.options) ? d.options : [];
                return (
                  <div key={acc._id} className="rounded-xl bg-[#f8fcfd] border border-[#dceef2] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 text-sm">
                          {acc.name} {acc.area ? `· ${acc.area}` : ""}
                        </p>
                        {d.rating && <span className="text-[11px] font-semibold text-amber-600">{d.rating}</span>}
                      </div>
                      {acc.confirmationNumber && (
                        <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Conf #: {acc.confirmationNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600">
                      Check-In: <strong>{d.checkIn || formatShortDate(acc.checkIn)}</strong> · Check-Out:{" "}
                      <strong>{d.checkOut || formatShortDate(acc.checkOut)}</strong>
                      {d.nights ? ` (${d.nights} Nights)` : ""}
                    </p>
                    <p className="text-slate-500">
                      {roomCats.length > 0
                        ? roomCats.map((c) => `${c.rooms}x ${c.roomType}`).join(" · ")
                        : (acc.roomCategory || d.roomCategories || "Standard Room")}{" "}
                      · {acc.mealPlan || d.mealPlan || "EP"}
                    </p>
                    {d.showRemarkToCustomer && d.remark && (
                      <p className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                        {d.remark}
                      </p>
                    )}
                    {stayOpts.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase text-[#004d5e]">Available Hotel Options</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {stayOpts.map((opt: any, oIdx: number) => (
                            <div key={opt.optionId || oIdx} className="bg-white border border-[#cde8ed] rounded-lg p-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900">{opt.name || "Hotel Option"}</span>
                                <span className={`font-bold ${opt.isDefault ? "text-emerald-700" : "text-[#00697e]"}`}>
                                  {opt.isDefault ? "Base Included" : `+${formatINR(opt.priceDifference || 0)}`}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {[opt.roomType, opt.rating].filter(Boolean).join(" · ")}
                              </p>
                              {opt.remark && <p className="text-[11px] text-slate-600 mt-1">{opt.remark}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {Array.isArray(d.images) && d.images.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {d.images.map((imgUrl: string, iIdx: number) => (
                          <img key={iIdx} src={imgUrl} alt="Hotel photo" className="w-full h-24 object-cover rounded-lg border border-slate-200" />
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
        {activities.length > 0 && (
          <section className="bg-white rounded-2xl border border-[#d4ecf0] p-5 space-y-3 shadow-2xs">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#004d5e]">
              Activities &amp; Sightseeing
            </h2>
            <div className="space-y-3">
              {activities.map((act) => {
                const d = act.details || {};
                const actItems: any[] = Array.isArray(d.activityItems) ? d.activityItems : [];
                const incList: string[] = Array.isArray(d.inclusionsList) ? d.inclusionsList : [];
                return (
                  <div key={act._id} className="rounded-xl bg-[#f8fcfd] border border-[#dceef2] p-4 text-xs space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-slate-900 text-sm">{act.title}</p>
                      {act.referenceCode && (
                        <span className="font-mono text-[11px] font-bold text-[#00697e] bg-white px-2 py-0.5 rounded border border-[#cde8ed]">
                          Pass: {act.referenceCode}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600">
                      {d.date || formatShortDate(act.date)} {d.timeSlot ? `· ${d.timeSlot}` : ""}{" "}
                      {d.venue ? `· ${d.venue}` : ""}
                    </p>
                    {actItems.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {actItems.map((item, idx2) => {
                          const thumb = item.image || (Array.isArray(item.images) && item.images[0]);
                          return (
                            <div key={idx2} className="bg-white rounded-lg border border-slate-200 p-2.5 flex items-start gap-2.5">
                              {thumb && (
                                <img src={thumb} alt={item.title} className="w-16 h-16 rounded-md object-cover shrink-0 border border-slate-100" />
                              )}
                              <div>
                                <p className="font-bold text-slate-900">{item.title}</p>
                                {item.description && <p className="text-slate-500 mt-0.5">{item.description}</p>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {incList.length > 0 ? (
                      <ul className="list-disc pl-5 text-slate-600 space-y-0.5">
                        {incList.map((pt, iIdx) => <li key={iIdx}>{pt}</li>)}
                      </ul>
                    ) : (d.inclusions || act.description) ? (
                      <p className="text-slate-500">{d.inclusions || act.description}</p>
                    ) : null}
                    {Array.isArray(d.images) && d.images.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {d.images.map((imgUrl: string, iIdx: number) => (
                          <img key={iIdx} src={imgUrl} alt="Activity photo" className="w-full h-24 object-cover rounded-lg border border-slate-200" />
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
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {op.microMeta?.highlights && op.microMeta.highlights.length > 0 && (
              <div className="bg-white rounded-2xl border border-[#d4ecf0] p-5 text-xs space-y-2 shadow-2xs">
                <h3 className="font-extrabold uppercase tracking-wider text-[#004d5e]">Key Highlights</h3>
                <ul className="list-disc pl-5 text-slate-700 space-y-1">
                  {op.microMeta.highlights.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            )}
            {op.microMeta?.inclusions && op.microMeta.inclusions.length > 0 && (
              <div className="bg-white rounded-2xl border border-emerald-200 p-5 text-xs space-y-2 shadow-2xs">
                <h3 className="font-extrabold uppercase tracking-wider text-emerald-700">Inclusions</h3>
                <ul className="list-disc pl-5 text-slate-700 space-y-1">
                  {op.microMeta.inclusions.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            )}
            {op.microMeta?.exclusions && op.microMeta.exclusions.length > 0 && (
              <div className="bg-white rounded-2xl border border-rose-200 p-5 text-xs space-y-2 shadow-2xs">
                <h3 className="font-extrabold uppercase tracking-wider text-rose-700">Exclusions</h3>
                <ul className="list-disc pl-5 text-slate-700 space-y-1">
                  {op.microMeta.exclusions.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            )}
            {op.microMeta?.policies && op.microMeta.policies.length > 0 && (
              <div className="bg-white rounded-2xl border border-amber-200 p-5 text-xs space-y-2 shadow-2xs">
                <h3 className="font-extrabold uppercase tracking-wider text-amber-800">Fare &amp; Cancellation Policies</h3>
                <ul className="list-disc pl-5 text-slate-700 space-y-1">
                  {op.microMeta.policies.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Payment Schedule & Online Razorpay Checkout */}
        <section className="bg-white rounded-2xl border border-[#d4ecf0] p-5 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#004d5e]">
              Payment Summary &amp; Online Checkout
            </h2>
            <span className="text-xs font-bold text-slate-700">
              Total Billed: {formatINR(op.sellingPrice)} · Paid: {formatINR(op.totalPaid)} · Due:{" "}
              <span className={op.pendingAmount > 0 ? "text-amber-700" : "text-emerald-700"}>
                {formatINR(op.pendingAmount)}
              </span>
            </span>
          </div>

          <div className="space-y-2.5">
            {customerPayments.map((cp) => {
              const due = Math.max(0, (cp.amount || 0) - (cp.paidAmount || 0));
              const isPaid = cp.status === "paid" || due <= 0;
              return (
                <div
                  key={cp._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 bg-slate-50/70"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{cp.milestone}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Amount: {formatINR(cp.amount)} · Paid: {formatINR(cp.paidAmount)}
                      {due > 0 ? ` · Remaining: ${formatINR(due)}` : ""}
                      {cp.dueDate ? ` · Due: ${formatShortDate(cp.dueDate)}` : ""}
                    </p>
                  </div>
                  <div>
                    {isPaid ? (
                      <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                        Paid
                      </span>
                    ) : cp.financeStatus === "pending_approval" ? (
                      <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                        Payment Under Verification
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handlePayInstallment(cp)}
                        disabled={payingId === cp._id}
                        className="px-4 py-2 rounded-xl bg-[#00AECC] hover:bg-[#0094b0] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {payingId === cp._id ? "Opening Razorpay..." : `Pay ${formatINR(due)} Now`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {op.microMeta?.notes && (
          <section className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
            <strong className="uppercase tracking-wider text-[10px] block mb-1">Important Notes</strong>
            {op.microMeta.notes}
          </section>
        )}

        <footer className="text-center text-xs text-slate-500 pt-2">
          LetsLive Tours · Support: +91 77700 88299 · info.letslive@gmail.com · www.letslivetours.com
        </footer>
      </div>
    </div>
  );
}
