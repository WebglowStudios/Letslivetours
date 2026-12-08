"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { openRazorpayCheckout } from "@/lib/razorpay";
import Navbar from "@/components/Navbar";
import PhoneInput from "@/components/ui/PhoneInput";
import CountrySelect from "@/components/ui/CountrySelect";

interface GroupBookingTraveller {
  name: string;
  age?: number;
  type: "adult" | "child" | "infant";
}

interface GroupBookingSummary {
  hasActiveBooking: boolean;
  bookingId: string;
  bookingCode: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  expectedPax: number;
  billedPax?: number;
  bookedCount: number;
  travellers: GroupBookingTraveller[];
}

interface PackageData {
  _id: string;
  name: string;
  slug: string;
  isCustom?: boolean;
  priceUnit?: string;
  extraPersonPrice?: number;
  adultCount?: number;
  childCount?: number;
  destination?: { name: string };
  isGroupTour: boolean;
  isInternational?: boolean;
  visaIncluded?: boolean;
  flightsIncluded?: boolean;
  trainsIncluded?: boolean;
  hideTrainInfo?: boolean;
  duration?: { nights: number; days: number };
  price: number;
  images: string[];
  description?: string;
  travelDates?: { startDate: string; endDate?: string };
  stays?: any[];
  groupBookingSummary?: GroupBookingSummary | null;
  departures?: {
    _id: string;
    startDate: string;
    endDate?: string;
    price: number;
    totalSlots: number;
    bookedSlots?: number;
  }[];
}

interface PaymentConfig {
  mode: "full" | "partial";
  depositType: "percent" | "fixed";
  depositValue: number;
  depositLabel: string | null;
  balanceDueDays: number;
  depositAmount: number;
  keyId: string;
  groupBookingSummary?: GroupBookingSummary | null;
}

export const calculateAgeFromDob = (dobStr?: string): number | undefined => {
  if (!dobStr) return undefined;
  const birthDate = new Date(dobStr);
  if (isNaN(birthDate.getTime())) return undefined;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age >= 0 ? age : undefined;
};

interface TravellerEntry {
  name: string;
  age: string;
  dob?: string;
  phone: string;
  type: "adult" | "child" | "infant";
  passportNumber?: string;
  passportExpiry?: string;
  issuingCountry?: string;
}

function BookingContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const slug = params.slug as string;

  // Gatekeeper: redirect to login if not authenticated and not continuing as guest (or via direct proposal enquiry link)
  useEffect(() => {
    if (!authLoading && !user && searchParams?.get("guest") !== "true" && !searchParams?.get("enquiryId")) {
      const currentQuery = searchParams?.toString();
      const redirectUrl = `/book/${slug}${currentQuery ? `?${currentQuery}` : ""}`;
      router.push(`/login?redirect=${encodeURIComponent(redirectUrl)}`);
    }
  }, [authLoading, user, searchParams, slug, router]);

  const [pkg, setPkg] = useState<PackageData | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [panCard, setPanCard] = useState("");
  const [travelDate, setTravelDate] = useState(searchParams?.get("travelDate") || "");
  const [departureId, setDepartureId] = useState(searchParams?.get("departureId") || "");
  const [departurePrice, setDeparturePrice] = useState<number | null>(null);
  const [specialRequests, setSpecialRequests] = useState("");
  const [travellers, setTravellers] = useState<TravellerEntry[]>([]);
  const [selectedHotelOptions, setSelectedHotelOptions] = useState<any[]>([]);

  // payment option chosen by user (full, deposit, custom, or new-traveller)
  const [actionMode, setActionMode] = useState<"pay-full" | "pay-partial" | "add-traveller">("pay-full");
  const [payingFor, setPayingFor] = useState<string>("Whole Group");
  const [chosenPayment, setChosenPayment] = useState<"full" | "deposit" | "custom" | "new-traveller">("full");
  const [customSplitAmount, setCustomSplitAmount] = useState("");
  const [joinedExistingBooking, setJoinedExistingBooking] = useState(false);
  const [completedIntent, setCompletedIntent] = useState<"pay-balance" | "add-traveller" | "new-booking">("new-booking");
  const [paidAmountJustPaid, setPaidAmountJustPaid] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [success, setSuccess] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; type: string; value: number; discountAmount: number } | null>(null);
  const [couponError, setCouponError] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);

  // Primary Traveller DOB/Age & Passport
  const [primaryDob, setPrimaryDob] = useState("");
  const [primaryAge, setPrimaryAge] = useState("");
  const [primaryPassport, setPrimaryPassport] = useState("");
  const [primaryPassportExpiry, setPrimaryPassportExpiry] = useState("");
  const [primaryIssuingCountry, setPrimaryIssuingCountry] = useState("India");

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName || "");
      setLastName(user.lastName || "");
      setEmail(user.email || "");
      setPhone(user.phone || "");
    }
  }, [user]);

  // Restore state from sessionStorage if returning as guest
  useEffect(() => {
    if (searchParams?.get("guest") === "true") {
      try {
        const saved = sessionStorage.getItem("pendingBookingData");
        if (saved) {
          const parsed = JSON.parse(saved);
          setFirstName(parsed.firstName || "");
          setLastName(parsed.lastName || "");
          setEmail(parsed.email || "");
          setPhone(parsed.phone || "");
          setPanCard(parsed.panCard || "");
          setTravelDate(parsed.travelDate || "");
          setDepartureId(parsed.departureId || "");
          setSpecialRequests(parsed.specialRequests || "");
          setTravellers(parsed.travellers || []);
          setPrimaryDob(parsed.primaryDob || "");
          setPrimaryAge(parsed.primaryAge || "");
          setPrimaryPassport(parsed.primaryPassport || "");
          setPrimaryPassportExpiry(parsed.primaryPassportExpiry || "");
          setPrimaryIssuingCountry(parsed.primaryIssuingCountry || "India");
          setCouponInput(parsed.couponInput || "");
          setChosenPayment(parsed.chosenPayment || "full");
          setCustomSplitAmount(parsed.customSplitAmount || "");
          if (parsed.actionMode) setActionMode(parsed.actionMode);
          if (parsed.payingFor) setPayingFor(parsed.payingFor);
          if (parsed.selectedHotelOptions && Array.isArray(parsed.selectedHotelOptions)) {
            setSelectedHotelOptions(parsed.selectedHotelOptions);
          }
          // Optionally auto-submit if desired, but user can just review and click submit
          sessionStorage.removeItem("pendingBookingData");
        }
      } catch (err) {
        console.error("Failed to restore booking data", err);
      }
    }
  }, [searchParams]);

  useEffect(() => {
    async function load() {
      try {
        const res = await api.get(`/packages/${slug}`);
        if (res.status === "success" && res.data) {
          const fetchedPkg = res.data;
          setPkg(fetchedPkg);
          
          if (fetchedPkg.isGroupTour && departureId && fetchedPkg.departures) {
            const dep = fetchedPkg.departures.find((d: any) => String(d._id) === departureId);
            if (dep) {
              setTravelDate(dep.startDate.split('T')[0]);
              if (dep.price > 0) setDeparturePrice(dep.price);
            }
          } else if (fetchedPkg.travelDates?.startDate) {
            setTravelDate(fetchedPkg.travelDates.startDate.split('T')[0]);
          }

          // Restore or initialize selected hotel options
          let initialHotels: any[] = [];
          const queryHotels = searchParams?.get("hotels");
          if (queryHotels) {
            try {
              initialHotels = JSON.parse(decodeURIComponent(queryHotels));
            } catch (e) {
              console.error("Failed to parse hotels from query", e);
            }
          }
          if (!initialHotels || initialHotels.length === 0) {
            try {
              const savedPkg = sessionStorage.getItem(`selectedHotelOptions_${fetchedPkg._id}`);
              const savedSlug = sessionStorage.getItem(`selectedHotelOptions_${slug}`);
              if (savedPkg) {
                initialHotels = JSON.parse(savedPkg);
              } else if (savedSlug) {
                initialHotels = JSON.parse(savedSlug);
              }
            } catch (e) {
              console.error("Failed to parse hotels from sessionStorage", e);
            }
          }
          if ((!initialHotels || initialHotels.length === 0) && fetchedPkg.stays && Array.isArray(fetchedPkg.stays)) {
            initialHotels = fetchedPkg.stays.map((stay: any, idx: number) => {
              const opt = stay.options?.find((o: any) => o.isDefault) || stay.options?.[0];
              const rawRating = opt?.rating || stay.rating;
              const parsedRating = rawRating ? parseFloat(String(rawRating)) : NaN;
              return {
                stayIndex: idx,
                stayLocation: stay.stayLocation || "",
                optionId: opt?.optionId || "default",
                hotelName: opt?.name || opt?.hotelName || stay.name || "Standard Hotel",
                hotelRating: Number.isFinite(parsedRating) && parsedRating > 0 ? parsedRating : undefined,
                roomType: opt?.roomType || stay.roomType,
                rooms: opt?.rooms ?? stay.rooms,
                roomCategories: opt?.roomCategories?.length ? opt.roomCategories : stay.roomCategories,
                priceDifferenceApplied: opt?.priceDifference || 0,
              };
            });
          }
          if (initialHotels && initialHotels.length > 0) {
            setSelectedHotelOptions(initialHotels);
          }
          
          // fetch payment config
          const cfgRes = await api.get(`/payments/config/${fetchedPkg._id}`);
          if (cfgRes.status === "success") {
            setPaymentConfig(cfgRes.data);
            const activeSummary = cfgRes.data?.groupBookingSummary || fetchedPkg.groupBookingSummary;
            const rawMode = searchParams?.get("mode");
            const isGroupOrFamily = fetchedPkg.priceUnit === "group" || fetchedPkg.priceUnit === "family";
            const maxGroupPax = Math.max(
              (fetchedPkg.adultCount || 0) + (fetchedPkg.childCount || 0) || 1,
              activeSummary?.billedPax || activeSummary?.expectedPax || 1
            );
            const canAdd = !(
              fetchedPkg.isCustom &&
              activeSummary?.hasActiveBooking &&
              isGroupOrFamily &&
              (activeSummary.bookedCount || 0) >= maxGroupPax &&
              !(fetchedPkg.extraPersonPrice && fetchedPkg.extraPersonPrice > 0)
            );

            if (fetchedPkg.isCustom && activeSummary?.hasActiveBooking) {
              const rem = activeSummary.remainingAmount || 0;
              if (rawMode === "add-traveller" && canAdd) {
                setActionMode("add-traveller");
                setChosenPayment(rem > 0 ? "new-traveller" : "full");
              } else if (rawMode === "pay-partial" && rem > 0) {
                setActionMode("pay-partial");
                setChosenPayment("custom");
              } else if (rawMode === "pay-full" && rem > 0) {
                setActionMode("pay-full");
                setChosenPayment("full");
              } else if (rem > 0) {
                // Default safely to paying the existing balance (never add a phantom traveller by default)
                setActionMode("pay-full");
                setChosenPayment("full");
              } else if (canAdd) {
                setActionMode("add-traveller");
                setChosenPayment("full");
              } else {
                setActionMode("pay-full");
                setChosenPayment("full");
              }
            } else {
              if (rawMode === "pay-partial" && (fetchedPkg.isCustom || cfgRes.data.mode === "partial")) {
                setActionMode("pay-partial");
                setChosenPayment("custom");
              } else if (rawMode === "add-traveller") {
                setActionMode("add-traveller");
                setChosenPayment("full");
              } else {
                setActionMode("pay-full");
                setChosenPayment("full");
              }
            }
          }
        } else {
          setError("Package not found");
        }
      } catch {
        setError("Failed to load package details");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug, departureId]);

  useEffect(() => {
    if (success) {
      const t = setTimeout(() => router.push("/dashboard/bookings"), 3500);
      return () => clearTimeout(t);
    }
  }, [success, router]);

  const addTraveller = (type: "adult" | "child" | "infant") =>
    setTravellers([...travellers, { name: "", age: "", dob: "", phone: "", type, issuingCountry: "India" }]);

  const removeTraveller = (i: number) =>
    setTravellers(travellers.filter((_, idx) => idx !== i));

  const updateTraveller = (i: number, field: keyof TravellerEntry, value: string) => {
    const u = [...travellers];
    u[i] = { ...u[i], [field]: value };
    setTravellers(u);
  };

  const adultsCount = 1 + travellers.filter((t) => t.type === "adult").length;
  const childrenCount = travellers.filter((t) => t.type === "child").length;

  const basePrice = useMemo(() => {
    if (!pkg) return 0;
    return departurePrice !== null ? departurePrice : pkg.price;
  }, [pkg, departurePrice]);

  const hotelUpgradePerPax = useMemo(() => {
    let totalDiff = 0;
    for (const opt of selectedHotelOptions) {
      const diff = Number(opt.priceDifferenceApplied || 0);
      if (!isNaN(diff) && diff !== 0) {
        totalDiff += diff;
      }
    }
    return totalDiff;
  }, [selectedHotelOptions]);

  const hotelUpgradeTotal = useMemo(() => {
    if (!pkg) return 0;
    if (pkg.priceUnit === "group" || pkg.priceUnit === "family") {
      return hotelUpgradePerPax;
    }
    if (pkg.priceUnit === "couple") {
      return hotelUpgradePerPax * Math.max(1, Math.ceil((adultsCount + childrenCount) / 2));
    }
    return hotelUpgradePerPax * (adultsCount + childrenCount);
  }, [pkg, hotelUpgradePerPax, adultsCount, childrenCount]);

  const priceBreakdown = useMemo(() => {
    if (!pkg) return { adultTotal: 0, childTotal: 0, couplesCount: 0, extraPaxTotal: 0, extraPaxCount: 0, includedPax: 0, hotelUpgradeTotal: 0, total: 0 };
    if (pkg.priceUnit === "group" || pkg.priceUnit === "family") {
      const includedPax = (pkg.adultCount || 0) + (pkg.childCount || 0) || 1;
      const totalPax = adultsCount + childrenCount;
      if (totalPax > includedPax && pkg.extraPersonPrice) {
        const extraPaxCount = totalPax - includedPax;
        const extraPaxTotal = extraPaxCount * pkg.extraPersonPrice;
        return { adultTotal: basePrice, childTotal: 0, couplesCount: 0, extraPaxTotal, extraPaxCount, includedPax, hotelUpgradeTotal, total: basePrice + extraPaxTotal + hotelUpgradeTotal };
      }
      return { adultTotal: basePrice, childTotal: 0, couplesCount: 0, extraPaxTotal: 0, extraPaxCount: 0, includedPax, hotelUpgradeTotal, total: basePrice + hotelUpgradeTotal };
    }
    if (pkg.priceUnit === "couple") {
      const couplesCount = Math.max(1, Math.ceil((adultsCount + childrenCount) / 2));
      const adultTotal = basePrice * couplesCount;
      return { adultTotal, childTotal: 0, couplesCount, extraPaxTotal: 0, extraPaxCount: 0, includedPax: 0, hotelUpgradeTotal, total: adultTotal + hotelUpgradeTotal };
    }
    const adultTotal = basePrice * adultsCount;
    const childTotal = basePrice * childrenCount;
    return { adultTotal, childTotal, couplesCount: 0, extraPaxTotal: 0, extraPaxCount: 0, includedPax: 0, hotelUpgradeTotal, total: adultTotal + childTotal + hotelUpgradeTotal };
  }, [pkg, adultsCount, childrenCount, basePrice, hotelUpgradeTotal]);

  const groupSummary = useMemo<GroupBookingSummary | null>(() => {
    if (!pkg?.isCustom) return null;
    return paymentConfig?.groupBookingSummary || pkg.groupBookingSummary || null;
  }, [pkg, paymentConfig]);

  const hasActiveGroupBooking = Boolean(pkg?.isCustom && groupSummary?.hasActiveBooking);
  const isPayingExistingBalance = Boolean(
    hasActiveGroupBooking && (actionMode === "pay-full" || actionMode === "pay-partial")
  );
  const canAddTravellerToGroup = useMemo(() => {
    if (!hasActiveGroupBooking || !pkg || !groupSummary) return true;
    if (pkg.priceUnit === "group" || pkg.priceUnit === "family") {
      const maxIncluded = Math.max(
        (pkg.adultCount || 0) + (pkg.childCount || 0) || 1,
        groupSummary.billedPax || groupSummary.expectedPax || 1
      );
      return (groupSummary.bookedCount || 0) < maxIncluded || Boolean(pkg.extraPersonPrice && pkg.extraPersonPrice > 0);
    }
    return true;
  }, [hasActiveGroupBooking, pkg, groupSummary]);

  const addOneTravellerCost = useMemo(() => {
    if (!pkg) return 0;
    if (!hasActiveGroupBooking || !groupSummary) return basePrice + hotelUpgradePerPax;
    const billedPax = groupSummary.billedPax || groupSummary.bookedCount || 1;
    if (billedPax - groupSummary.bookedCount > 0) return 0;
    if (pkg.priceUnit === "group" || pkg.priceUnit === "family") {
      return pkg.extraPersonPrice && pkg.extraPersonPrice > 0 ? pkg.extraPersonPrice : 0;
    }
    if (pkg.priceUnit === "couple") {
      return groupSummary.bookedCount % 2 === 1 ? 0 : basePrice + hotelUpgradePerPax;
    }
    return basePrice + hotelUpgradePerPax;
  }, [pkg, hasActiveGroupBooking, groupSummary, basePrice, hotelUpgradePerPax]);

  const isDuplicateEnteredTraveller = useMemo(() => {
    if (!hasActiveGroupBooking || actionMode !== "add-traveller" || !groupSummary?.travellers?.length) return false;
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
    const existingNames = new Set(groupSummary.travellers.map((t) => norm(t.name)).filter(Boolean));
    const primaryFull = norm(`${firstName} ${lastName}`);
    if (primaryFull && existingNames.has(primaryFull)) return true;
    return travellers.some((t) => t.name && existingNames.has(norm(t.name)));
  }, [hasActiveGroupBooking, actionMode, groupSummary, firstName, lastName, travellers]);

  const joinAdditionalTotalDelta = useMemo(() => {
    if (isPayingExistingBalance || !hasActiveGroupBooking || !pkg || !groupSummary) return 0;
    const joiningPax = adultsCount + childrenCount;
    if (pkg.priceUnit === "group" || pkg.priceUnit === "family") {
      const includedPax = Math.max((pkg.adultCount || 0) + (pkg.childCount || 0) || 1, groupSummary.billedPax || groupSummary.expectedPax || 1);
      const projected = groupSummary.bookedCount + joiningPax;
      if (projected > includedPax && pkg.extraPersonPrice) {
        return (projected - includedPax) * pkg.extraPersonPrice;
      }
      return 0;
    }
    if (pkg.priceUnit === "couple") {
      const billedCouples = groupSummary.billedPax
        ? Math.max(1, Math.ceil(groupSummary.billedPax / 2))
        : (basePrice > 0 ? Math.max(1, Math.round(groupSummary.totalAmount / basePrice)) : 1);
      const projectedCouples = Math.max(1, Math.ceil((groupSummary.bookedCount + joiningPax) / 2));
      return projectedCouples > billedCouples ? (projectedCouples - billedCouples) * (basePrice + hotelUpgradePerPax) : 0;
    }
    // per-person package
    const billedPax = groupSummary.billedPax
      ? Math.max(1, groupSummary.billedPax)
      : (basePrice > 0 ? Math.max(1, Math.round(groupSummary.totalAmount / basePrice)) : groupSummary.bookedCount);
    const projectedPax = groupSummary.bookedCount + joiningPax;
    return projectedPax > billedPax ? (projectedPax - billedPax) * (basePrice + hotelUpgradePerPax) : 0;
  }, [isPayingExistingBalance, hasActiveGroupBooking, pkg, groupSummary, adultsCount, childrenCount, basePrice, hotelUpgradePerPax]);

  const effectiveGroupTotal = useMemo(() => {
    if (!hasActiveGroupBooking || !groupSummary) return priceBreakdown.total;
    return (groupSummary.totalAmount || 0) + joinAdditionalTotalDelta;
  }, [hasActiveGroupBooking, groupSummary, joinAdditionalTotalDelta, priceBreakdown.total]);

  const remainingGroupBalance = useMemo(() => {
    if (!hasActiveGroupBooking || !groupSummary) return priceBreakdown.total;
    return Math.max(0, effectiveGroupTotal - (groupSummary.paidAmount || 0));
  }, [hasActiveGroupBooking, groupSummary, effectiveGroupTotal, priceBreakdown.total]);

  const depositSharePerSlot = useMemo(() => {
    if (!paymentConfig || paymentConfig.mode !== "partial") return 0;
    const base = hasActiveGroupBooking ? effectiveGroupTotal : priceBreakdown.total;
    return paymentConfig.depositType === "percent"
      ? Math.round((paymentConfig.depositValue / 100) * base)
      : paymentConfig.depositValue;
  }, [paymentConfig, hasActiveGroupBooking, effectiveGroupTotal, priceBreakdown.total]);

  const suggestedDepositForJoining = useMemo(() => {
    if (!paymentConfig || paymentConfig.mode !== "partial") return 0;
    const joiningPax = adultsCount + childrenCount;
    if (!hasActiveGroupBooking) return depositSharePerSlot;
    // Percentage deposits apply to the total (never multiplied per joining pax).
    if (paymentConfig.depositType === "percent") {
      if (joinAdditionalTotalDelta > 0) {
        const addedShare = Math.round((paymentConfig.depositValue / 100) * joinAdditionalTotalDelta);
        const priorRemaining = Math.max(0, (groupSummary?.totalAmount || 0) - (groupSummary?.paidAmount || 0));
        return Math.min(addedShare + priorRemaining, remainingGroupBalance);
      }
      return Math.min(depositSharePerSlot, remainingGroupBalance);
    }
    // Fixed deposits scale with newly added units only when fixed deposit is a per-unit deposit on person/couple plans
    if (pkg?.priceUnit === "person" && paymentConfig.depositValue <= basePrice) {
      return Math.min(paymentConfig.depositValue * Math.max(1, joiningPax), remainingGroupBalance);
    }
    if (pkg?.priceUnit === "couple" && paymentConfig.depositValue <= basePrice) {
      const joiningCouples = Math.max(1, Math.ceil(joiningPax / 2));
      return Math.min(paymentConfig.depositValue * joiningCouples, remainingGroupBalance);
    }
    return Math.min(paymentConfig.depositValue, remainingGroupBalance);
  }, [paymentConfig, adultsCount, childrenCount, hasActiveGroupBooking, depositSharePerSlot, remainingGroupBalance, joinAdditionalTotalDelta, groupSummary, pkg, basePrice]);

  // how much the user will actually pay right now
  const chargeNow = useMemo(() => {
    if (hasActiveGroupBooking) {
      if (actionMode === "pay-full") {
        return remainingGroupBalance;
      }
      if (actionMode === "pay-partial" || chosenPayment === "custom") {
        const parsed = Math.round(Number(customSplitAmount) || 0);
        return Math.min(Math.max(0, parsed), remainingGroupBalance);
      }
      if (chosenPayment === "new-traveller" && joinAdditionalTotalDelta > 0) {
        return Math.min(joinAdditionalTotalDelta, remainingGroupBalance);
      }
      if (chosenPayment === "deposit" && paymentConfig?.mode === "partial") {
        return Math.min(suggestedDepositForJoining, remainingGroupBalance);
      }
      return remainingGroupBalance;
    }

    let finalTotal = priceBreakdown.total;
    if (appliedCoupon) {
      finalTotal -= appliedCoupon.discountAmount;
    }

    if (chosenPayment === "custom" || actionMode === "pay-partial") {
      const parsed = Math.round(Number(customSplitAmount) || 0);
      return Math.min(Math.max(0, parsed), finalTotal);
    }
    if (!paymentConfig || !pkg) return finalTotal;
    if (paymentConfig.mode === "full" || chosenPayment === "full") return finalTotal;
    // partial deposit — scale deposit to actual total
    if (paymentConfig.depositType === "percent") {
      return Math.round((paymentConfig.depositValue / 100) * finalTotal);
    }
    return Math.min(paymentConfig.depositValue, finalTotal);
  }, [hasActiveGroupBooking, actionMode, chosenPayment, customSplitAmount, remainingGroupBalance, joinAdditionalTotalDelta, suggestedDepositForJoining, paymentConfig, priceBreakdown.total, pkg, appliedCoupon]);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setCouponLoading(true);
    setCouponError("");
    try {
      const res = await api.post("/coupons/validate", {
        code: couponInput.trim(),
        packageId: pkg?._id,
        totalAmount: priceBreakdown.total,
      });
      if (res.status === "success") {
        setAppliedCoupon(res.data);
      }
    } catch (err: any) {
      setCouponError(err.response?.data?.message || "Invalid discount code");
      setAppliedCoupon(null);
    } finally {
      setCouponLoading(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError("");
  };

  const fmt = (n: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];

  const handleSubmit = async (e?: React.FormEvent, skipUserCheck = false) => {
    if (e) e.preventDefault();
    if (!pkg) return;
    
    const isGuest = searchParams?.get("guest") === "true" || Boolean(searchParams?.get("enquiryId"));
    if (!user && !isGuest && !skipUserCheck) {
      // Save form state so it's not lost when they return
      const formState = {
        firstName, lastName, email, phone, panCard, travelDate, departureId,
        specialRequests, travellers, primaryDob, primaryAge, primaryPassport, primaryPassportExpiry,
        primaryIssuingCountry, couponInput, chosenPayment, customSplitAmount, selectedHotelOptions,
        actionMode, payingFor,
      };
      sessionStorage.setItem("pendingBookingData", JSON.stringify(formState));

      const currentQuery = searchParams?.toString();
      const redirectUrl = `/book/${slug}${currentQuery ? `?${currentQuery}` : ""}`;
      router.push(`/login?redirect=${encodeURIComponent(redirectUrl)}`);
      return;
    }

    // ── Client-side validation ──────────────────────────────────────────────
    if (!firstName.trim()) { setSubmitError("First name is required."); return; }
    if (!lastName.trim()) { setSubmitError("Last name is required."); return; }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setSubmitError("A valid email address is required."); return; }
    if (!phone.trim()) { setSubmitError("Phone number is required."); return; }
    if (!travelDate) { setSubmitError("Please select a travel date."); return; }

    const totalPax = adultsCount + childrenCount + travellers.filter((t) => t.type === "infant").length;

    if (pkg.isGroupTour && departureId && pkg.departures) {
      const dep = pkg.departures.find((d) => String(d._id) === departureId);
      if (dep) {
        if ((dep as any).status === "sold-out" || (dep as any).status === "cancelled") {
          setSubmitError("This departure is sold out or unavailable.");
          return;
        }
        const slotsRequested = adultsCount + childrenCount;
        if (dep.totalSlots > 0 && (dep.bookedSlots || 0) + slotsRequested > dep.totalSlots) {
          const left = Math.max(0, dep.totalSlots - (dep.bookedSlots || 0));
          setSubmitError(`Only ${left} slot${left === 1 ? "" : "s"} remaining on this group departure.`);
          return;
        }
      }
    }

    if (hasActiveGroupBooking && actionMode === "add-traveller") {
      if (!canAddTravellerToGroup) {
        setSubmitError("This group booking is at maximum included capacity. Contact our team to add extra travellers.");
        return;
      }
      if (isDuplicateEnteredTraveller) {
        setSubmitError("That traveller is already in this booking. Switch to 'Pay Full Balance' or 'Pay Partial Amount' above to pay pending dues instead.");
        return;
      }
    }

    if (!isPayingExistingBalance && pkg.isInternational) {
      if (!panCard.trim()) {
        setSubmitError("PAN Card is required for international packages.");
        return;
      }
      if (travellers.length !== totalPax - 1) {
        setSubmitError(`Please add details for all ${totalPax} travellers (currently ${travellers.length + 1}).`);
        return;
      }
      if (!primaryPassport.trim() || !primaryPassportExpiry || !primaryIssuingCountry.trim()) {
        setSubmitError("Passport details (Number, Expiry, Country) are required for the Primary Traveller.");
        return;
      }
      const missingPassports = travellers.some((t) => !t.passportNumber || !t.passportExpiry || !t.issuingCountry);
      if (missingPassports) {
        setSubmitError("Passport details (Number, Expiry, Country) are required for ALL other travellers.");
        return;
      }
    }
    const isAddingToPaidIncludedSlot = Boolean(
      hasActiveGroupBooking &&
      actionMode === "add-traveller" &&
      joinAdditionalTotalDelta === 0 &&
      remainingGroupBalance === 0
    );

    if (chargeNow <= 0 && !isAddingToPaidIncludedSlot) {
      setSubmitError("Please enter a valid payment amount greater than ₹0.");
      return;
    }
    if (hasActiveGroupBooking && chargeNow > remainingGroupBalance) {
      setSubmitError(`Amount cannot exceed remaining balance of ${fmt(remainingGroupBalance)}.`);
      return;
    }
    // ────────────────────────────────────────────────────────────────────────

    setSubmitError("");
    setSubmitting(true);

    try {
      // Step 1: Create booking / stage balance or traveller intent (no payment yet)
      const bookingPayload = isPayingExistingBalance
        ? {
            package: pkg._id,
            travelDate,
            paymentIntent: "pay-balance",
            forTravellerName: payingFor || "Whole Group",
            primaryTraveller: {
              firstName,
              lastName,
              email,
              phone,
            },
            specialRequests,
            contactPhone: phone,
            contactEmail: email,
          }
        : {
            package: pkg._id,
            travelDate,
            ...(hasActiveGroupBooking ? { paymentIntent: "add-traveller" } : {}),
            travellers: {
              adults: adultsCount,
              children: childrenCount,
              infants: travellers.filter((t) => t.type === "infant").length,
            },
            travellersDetails: [
              {
                name: `${firstName} ${lastName}`.trim(),
                dob: primaryDob || undefined,
                age: primaryAge ? parseInt(primaryAge) : undefined,
                phone,
                type: "adult",
                passportNumber: pkg.isInternational ? primaryPassport : undefined,
                passportExpiry: pkg.isInternational ? primaryPassportExpiry : undefined,
                issuingCountry: pkg.isInternational ? primaryIssuingCountry : undefined,
              },
              ...travellers.map((t) => ({
                name: t.name,
                dob: t.dob || undefined,
                age: t.age ? parseInt(t.age) : undefined,
                phone: t.phone,
                type: t.type,
                passportNumber: t.passportNumber,
                passportExpiry: t.passportExpiry,
                issuingCountry: t.issuingCountry,
              }))
            ],
            primaryTraveller: {
              firstName,
              lastName,
              email,
              phone,
              dob: primaryDob || undefined,
              age: primaryAge ? parseInt(primaryAge) : undefined,
              panCard: panCard || undefined,
            },
            specialRequests,
            contactPhone: phone,
            contactEmail: email,
            couponCode: appliedCoupon?.code,
            departureId: searchParams?.get("departureId") || undefined,
            enquiryId: searchParams?.get("enquiryId") || undefined,
            selectedHotelOptions: selectedHotelOptions.length > 0 ? selectedHotelOptions : undefined,
          };

      const bookingRes = await api.post("/bookings", bookingPayload);

      if (bookingRes.status !== "success" || !bookingRes.data) {
        setSubmitError(bookingRes.message || "Failed to create booking.");
        setSubmitting(false);
        return;
      }

      const createdBooking = bookingRes.data;
      if (bookingRes.addedDirectlyFreeSlot) {
        setJoinedExistingBooking(true);
        setCompletedIntent("add-traveller");
        setPaidAmountJustPaid(0);
        setBookingId(createdBooking.bookingId || createdBooking._id);
        setSuccess(true);
        setSubmitting(false);
        return;
      }

      const isJoining = Boolean(bookingRes.joinedExisting && bookingRes.joinToken);
      const joinToken = bookingRes.joinToken as string | undefined;
      const paymentType = isPayingExistingBalance
        ? (actionMode === "pay-full" ? "balance" : "deposit")
        : ((paymentConfig?.mode === "partial" && chosenPayment === "deposit") ? "deposit" : (hasActiveGroupBooking ? "balance" : "full"));
      const shouldSendCustomAmount = isPayingExistingBalance
        ? actionMode === "pay-partial"
        : (isJoining || chosenPayment === "custom" || actionMode === "pay-partial" || (hasActiveGroupBooking && chargeNow !== remainingGroupBalance));

      // Step 2: Create Razorpay order
      const orderRes = await api.post("/payments/create-order", {
        bookingId: createdBooking._id,
        paymentType,
        ...(shouldSendCustomAmount ? { customAmount: chargeNow } : {}),
        ...(joinToken ? { joinToken } : {}),
      });

      if (orderRes.status !== "success" || !orderRes.data) {
        setSubmitError(orderRes.message || "Could not initiate payment. Please try again.");
        setSubmitting(false);
        return;
      }

      const { orderId, amountPaise, keyId, internalBookingId } = orderRes.data;

      // Step 3: Open Razorpay checkout
      await openRazorpayCheckout({
        key: keyId,
        amount: amountPaise,
        currency: "INR",
        name: "LetsLive Tours",
        description: pkg.name,
        order_id: orderId,
        prefill: { name: `${firstName} ${lastName}`, email, contact: phone },
        theme: { color: "#00AECC" },
        handler: async (response) => {
          // Step 4: Verify on backend
          try {
            await api.post("/payments/verify", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              bookingId: createdBooking._id,
              paymentType,
              amount: chargeNow,
              ...(joinToken ? { joinToken } : {}),
            });
            setJoinedExistingBooking(isJoining);
            setCompletedIntent(isPayingExistingBalance ? "pay-balance" : (isJoining ? "add-traveller" : "new-booking"));
            setPaidAmountJustPaid(chargeNow);
            setBookingId(internalBookingId || createdBooking.bookingId || createdBooking._id);
            setSuccess(true);
          } catch {
            setSubmitError("Payment received but verification failed. Contact support with your payment ID: " + response.razorpay_payment_id);
          }
          setSubmitting(false);
        },
        modal: {
          ondismiss: () => {
            setSubmitError("Payment was cancelled. Your booking has been saved — complete payment from your dashboard.");
            setBookingId(internalBookingId || createdBooking._id);
            setSubmitting(false);
          },
        },
      });
    } catch {
      setSubmitError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  };

  if (loading || authLoading || (!user && searchParams?.get("guest") !== "true" && !searchParams?.get("enquiryId"))) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--iv)" }}>
      <span className="material-symbols-rounded" style={{ fontSize: 36, color: "var(--gn2)", animation: "spin 1s linear infinite" }}>progress_activity</span>
      <style jsx>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (error || !pkg) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--iv)", flexDirection: "column", gap: 16 }}>
      <span className="material-symbols-rounded" style={{ fontSize: 56, color: "var(--ink4)" }}>error_outline</span>
      <h2 className="serif" style={{ fontSize: 24, color: "var(--ink)" }}>{error || "Package not found"}</h2>
      <button onClick={() => router.back()} className="syne" style={{ padding: "10px 24px", background: "var(--gn)", border: "none", borderRadius: 50, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Go Back</button>
    </div>
  );

  if (success) return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--iv)" }}>
      <div style={{ textAlign: "center", maxWidth: 440, padding: 40 }}>
        <div style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(74,194,138,.12)", border: "2px solid rgba(74,194,138,.3)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
          <span className="material-symbols-rounded" style={{ fontSize: 36, color: "#4AC28A" }}>check_circle</span>
        </div>
        <h2 className="serif" style={{ fontSize: 26, fontWeight: 700, color: "var(--ink)", marginBottom: 10 }}>
          {completedIntent === "pay-balance"
            ? "Balance Payment Confirmed!"
            : completedIntent === "add-traveller" || joinedExistingBooking
            ? "Added to Group Booking!"
            : (paymentConfig?.mode === "partial" && (chosenPayment === "deposit" || chosenPayment === "custom")
                ? "Booking Confirmed — Partial Payment Received!"
                : "Booking Confirmed!")}
        </h2>
        <p style={{ fontSize: 14, color: "var(--ink3)", lineHeight: 1.7, marginBottom: 6 }}>Booking ID: <strong style={{ color: "var(--gn)" }}>{bookingId}</strong></p>
        {paidAmountJustPaid > 0 && (
          <p style={{ fontSize: 13.5, color: "#15803d", fontWeight: 700, marginBottom: 6 }}>
            Payment Received: {fmt(paidAmountJustPaid)}
          </p>
        )}
        {(chosenPayment === "deposit" || chosenPayment === "custom" || actionMode === "pay-partial" || (hasActiveGroupBooking && remainingGroupBalance > paidAmountJustPaid)) && (
          <p style={{ fontSize: 13, color: "var(--ink4)", background: "rgba(245,166,35,.08)", border: "1px solid rgba(245,166,35,.2)", borderRadius: 10, padding: "10px 16px", marginTop: 12 }}>
            Balance due <strong>{paymentConfig?.balanceDueDays || 30} days</strong> before travel. Pay the remaining amount anytime from your dashboard or via this shared link.
          </p>
        )}
        <p style={{ fontSize: 12, color: "var(--ink4)", marginTop: 16 }}>Redirecting to your bookings…</p>
      </div>
    </div>
  );

  if (hasActiveGroupBooking && groupSummary && (groupSummary.remainingAmount || 0) <= 0 && !canAddTravellerToGroup) return (
    <section className="book-page-section" style={{ minHeight: "100vh", background: "var(--iv)" }}>
      <Navbar />
      <div className="container book-container" style={{ maxWidth: 680 }}>
        <div className="book-card" style={{ textAlign: "center", padding: "36px 28px" }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "rgba(22,163,74,.12)", border: "2px solid rgba(22,163,74,.25)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
            <span className="material-symbols-rounded" style={{ fontSize: 32, color: "#15803d" }}>verified</span>
          </div>
          <span className="syne" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 1.4, textTransform: "uppercase", color: "#15803d", background: "rgba(22,163,74,.1)", padding: "4px 12px", borderRadius: 999 }}>
            Booking #{groupSummary.bookingCode} • Fully Paid
          </span>
          <h2 className="serif" style={{ fontSize: 24, fontWeight: 700, color: "var(--ink)", margin: "14px 0 8px" }}>
            This Custom Itinerary Is Already Booked & Paid
          </h2>
          <p style={{ fontSize: 13.5, color: "var(--ink3)", lineHeight: 1.6, marginBottom: 20 }}>
            Full payment of <strong>{fmt(groupSummary.totalAmount)}</strong> has been received ({groupSummary.bookedCount} {groupSummary.bookedCount === 1 ? "traveller" : "travellers"} booked).
          </p>
          <div style={{ textAlign: "left", background: "var(--iv)", borderRadius: 14, padding: "14px 16px", border: "1px solid var(--line2)", marginBottom: 22 }}>
            <div className="syne" style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 10 }}>
              Booked Travellers ({groupSummary.bookedCount})
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {groupSummary.travellers.map((t, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "#fff", borderRadius: 8, border: "1px solid var(--line)" }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink)" }}>{idx + 1}. {t.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink3)" }}>
                    {t.age !== undefined && t.age !== null ? `Age: ${t.age} yrs` : t.type}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <button onClick={() => router.push(`/itinerary/${pkg._id}`)} className="syne" style={{ padding: "11px 24px", background: "var(--gn)", border: "none", borderRadius: 50, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
            View Itinerary
          </button>
        </div>
      </div>
    </section>
  );

  return (
    <section className="book-page-section" style={{ minHeight: "100vh", background: "var(--iv)" }}>
      <Navbar />
      <div className="container book-container">
        
        {/* Mobile Trip Header Summary (Visible on <= 900px) */}
        <div className="mobile-trip-summary">
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            {pkg.images?.[0] && (
              <div style={{ width: 68, height: 68, borderRadius: 12, overflow: "hidden", flexShrink: 0 }}>
                <img src={pkg.images[0]} alt={pkg.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <span className="syne" style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.2, textTransform: "uppercase", color: "var(--gn2)" }}>
                {pkg.destination?.name || "Tour Package"}
              </span>
              <h2 className="serif" style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", lineHeight: 1.3, margin: "2px 0 4px", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                {pkg.name}
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11, color: "var(--ink3)" }}>
                {travelDate && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 13, color: "var(--cu)" }}>calendar_today</span>
                    {new Date(travelDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                )}
                <span>•</span>
                <span>
                  {isPayingExistingBalance && groupSummary
                    ? `${groupSummary.bookedCount} Traveller${groupSummary.bookedCount === 1 ? "" : "s"} Booked`
                    : `${adultsCount} Adult${adultsCount > 1 ? "s" : ""}${childrenCount > 0 ? `, ${childrenCount} Child${childrenCount > 1 ? "ren" : ""}` : ""}`}
                </span>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--line)" }}>
            <div>
              <span style={{ fontSize: 10, color: "var(--ink4)", textTransform: "uppercase", letterSpacing: 0.8, fontWeight: 700 }}>Due Today</span>
              <div className="serif" style={{ fontSize: 19, fontWeight: 800, color: "var(--gn)", lineHeight: 1.2 }}>
                {fmt(chargeNow)}
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              {pkg.isInternational && (
                <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 4, background: pkg.visaIncluded ? "var(--gn-gl)" : "rgba(245,166,35,.1)", color: pkg.visaIncluded ? "var(--gn)" : "var(--cu-d)" }}>
                  {pkg.visaIncluded ? "✓ Visa Included" : "⚠ Visa Not Inc."}
                </span>
              )}
              {pkg.flightsIncluded !== undefined && (
                <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 4, background: pkg.flightsIncluded ? "var(--gn-gl)" : "rgba(245,166,35,.1)", color: pkg.flightsIncluded ? "var(--gn)" : "var(--cu-d)" }}>
                  {pkg.flightsIncluded ? "✈ Flights" : "⚠ No Flights"}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="booking-layout">

          {/* ── FORM ── */}
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {hasActiveGroupBooking && groupSummary && (
              <div className="book-card" style={{ background: "linear-gradient(135deg, rgba(0,174,204,0.06), rgba(22,163,74,0.04))", border: "1.5px solid rgba(0,174,204,0.28)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 20, color: "var(--gn)" }}>group</span>
                    <div>
                      <div className="syne" style={{ fontSize: 12.5, fontWeight: 800, color: "var(--ink)", textTransform: "uppercase", letterSpacing: 0.6 }}>
                        Booking #{groupSummary.bookingCode} • {groupSummary.bookedCount} {groupSummary.bookedCount === 1 ? "Traveller" : "Travellers"} Booked
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink3)", marginTop: 2 }}>
                        {isPayingExistingBalance
                          ? "Paying toward existing booking balance (no new traveller will be added)"
                          : "Adding a new traveller to this booking (updates group total & passenger count)"}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "var(--ink4)" }}>Remaining Balance</div>
                    <div className="serif" style={{ fontSize: 20, fontWeight: 800, color: (groupSummary.remainingAmount || 0) > 0 ? "var(--gn)" : "#15803d" }}>
                      {fmt(isPayingExistingBalance ? (groupSummary.remainingAmount || 0) : remainingGroupBalance)}
                    </div>
                  </div>
                </div>

                {/* Joined Travellers List with Name & Age */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                  {groupSummary.travellers.map((t, idx) => (
                    <div key={idx} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#fff", padding: "6px 12px", borderRadius: 999, border: "1px solid rgba(15,23,42,0.1)", fontSize: 12.5 }}>
                      <span style={{ width: 18, height: 18, borderRadius: "50%", background: "var(--gn-gl)", color: "var(--gn)", fontSize: 10.5, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                        {idx + 1}
                      </span>
                      <span style={{ fontWeight: 700, color: "var(--ink)" }}>{t.name}</span>
                      <span style={{ fontSize: 11, color: "var(--ink4)", fontWeight: 600 }}>
                        {t.age !== undefined && t.age !== null ? `• ${t.age} yrs` : `• ${t.type || "adult"}`}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: "var(--ink3)", borderTop: "1px dashed rgba(0,174,204,0.25)", paddingTop: 10, marginBottom: 14 }}>
                  <span>Package Total: <strong style={{ color: "var(--ink)" }}>{fmt(effectiveGroupTotal)}</strong></span>
                  <span>Already Paid: <strong style={{ color: "#15803d" }}>-{fmt(groupSummary.paidAmount)}</strong></span>
                  <span>Remaining Due: <strong style={{ color: "var(--cu-d)" }}>{fmt(remainingGroupBalance)}</strong></span>
                </div>

                {/* 3 Separate CTA Action Switcher */}
                <div style={{ borderTop: "1px solid rgba(0,174,204,0.18)", paddingTop: 12 }}>
                  <div className="syne" style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.2, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 8 }}>
                    Choose What You Want To Do
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 8 }}>
                    <button
                      type="button"
                      disabled={(groupSummary.remainingAmount || 0) <= 0}
                      onClick={() => { setActionMode("pay-full"); setChosenPayment("full"); setSubmitError(""); }}
                      style={{
                        textAlign: "left", padding: "11px 13px", borderRadius: 12, cursor: (groupSummary.remainingAmount || 0) <= 0 ? "not-allowed" : "pointer",
                        border: `2px solid ${actionMode === "pay-full" ? "var(--cu)" : "var(--line2)"}`,
                        background: actionMode === "pay-full" ? "rgba(245,166,35,0.08)" : "#fff",
                        opacity: (groupSummary.remainingAmount || 0) <= 0 ? 0.55 : 1,
                      }}
                    >
                      <div className="syne" style={{ fontSize: 11.5, fontWeight: 800, color: "var(--ink)", marginBottom: 2 }}>
                        Pay Full Balance
                      </div>
                      <div style={{ fontSize: 11, color: "var(--ink3)" }}>
                        {(groupSummary.remainingAmount || 0) > 0
                          ? `Clear ${fmt(groupSummary.remainingAmount)} left`
                          : "Already paid in full"}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={(groupSummary.remainingAmount || 0) <= 0}
                      onClick={() => { setActionMode("pay-partial"); setChosenPayment("custom"); setSubmitError(""); }}
                      style={{
                        textAlign: "left", padding: "11px 13px", borderRadius: 12, cursor: (groupSummary.remainingAmount || 0) <= 0 ? "not-allowed" : "pointer",
                        border: `2px solid ${actionMode === "pay-partial" ? "var(--gn2)" : "var(--line2)"}`,
                        background: actionMode === "pay-partial" ? "rgba(0,174,204,0.07)" : "#fff",
                        opacity: (groupSummary.remainingAmount || 0) <= 0 ? 0.55 : 1,
                      }}
                    >
                      <div className="syne" style={{ fontSize: 11.5, fontWeight: 800, color: "var(--ink)", marginBottom: 2 }}>
                        Pay Partial / Custom
                      </div>
                      <div style={{ fontSize: 11, color: "var(--ink3)" }}>
                        {(groupSummary.remainingAmount || 0) > 0
                          ? "Pay any amount; rest stays pending"
                          : "No pending balance left"}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!canAddTravellerToGroup}
                      onClick={() => {
                        setActionMode("add-traveller");
                        setChosenPayment(addOneTravellerCost > 0 && (groupSummary.remainingAmount || 0) > 0 ? "new-traveller" : "full");
                        setSubmitError("");
                      }}
                      style={{
                        textAlign: "left", padding: "11px 13px", borderRadius: 12, cursor: !canAddTravellerToGroup ? "not-allowed" : "pointer",
                        border: `2px solid ${actionMode === "add-traveller" ? "var(--gn)" : "var(--line2)"}`,
                        background: actionMode === "add-traveller" ? "rgba(0,77,94,0.06)" : "#fff",
                        opacity: !canAddTravellerToGroup ? 0.55 : 1,
                      }}
                    >
                      <div className="syne" style={{ fontSize: 11.5, fontWeight: 800, color: "var(--gn)", marginBottom: 2 }}>
                        + Add a Traveller
                      </div>
                      <div style={{ fontSize: 11, color: "var(--ink3)" }}>
                        {!canAddTravellerToGroup
                          ? "Group capacity reached"
                          : addOneTravellerCost > 0
                          ? `Adds new traveller (+${fmt(addOneTravellerCost)})`
                          : "Fills included group slot"}
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}
            {submitError && (
              <div style={{ padding: "12px 16px", background: "rgba(220,53,69,.08)", border: "1px solid rgba(220,53,69,.2)", borderRadius: 12, fontSize: 13, color: "#dc3545", display: "flex", alignItems: "center", gap: 8 }}>
                <span className="material-symbols-rounded" style={{ fontSize: 18 }}>error</span>{submitError}
              </div>
            )}

            {isPayingExistingBalance && groupSummary ? (
              <>
                {/* Paying Pending Balance Window (does NOT add any traveller) */}
                <div className="book-card">
                  <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>payments</span>
                    {actionMode === "pay-full" ? "Pay Full Remaining Balance" : "Pay Partial / Custom Balance Amount"}
                  </h3>

                  <div style={{ marginBottom: 16 }}>
                    <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 8 }}>
                      Payment Applied Toward
                    </label>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => setPayingFor("Whole Group")}
                        style={{
                          padding: "7px 14px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer",
                          border: `1.5px solid ${payingFor === "Whole Group" ? "var(--gn)" : "var(--line2)"}`,
                          background: payingFor === "Whole Group" ? "var(--gn-gl)" : "#fff",
                          color: payingFor === "Whole Group" ? "var(--gn)" : "var(--ink3)",
                        }}
                      >
                        Whole Group (#{groupSummary.bookingCode})
                      </button>
                      {groupSummary.travellers.map((t, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setPayingFor(t.name);
                            const parts = t.name.trim().split(/\s+/);
                            if (parts.length > 0 && (!firstName || (user && firstName === user.firstName))) {
                              setFirstName(parts[0]);
                              setLastName(parts.slice(1).join(" ") || "-");
                            }
                          }}
                          style={{
                            padding: "7px 14px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer",
                            border: `1.5px solid ${payingFor === t.name ? "var(--gn)" : "var(--line2)"}`,
                            background: payingFor === t.name ? "var(--gn-gl)" : "#fff",
                            color: payingFor === t.name ? "var(--gn)" : "var(--ink3)",
                          }}
                        >
                          {idx + 1}. {t.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {actionMode === "pay-full" ? (
                    <div style={{ padding: "16px 18px", borderRadius: 14, background: "rgba(22,163,74,0.06)", border: "1.5px solid rgba(22,163,74,0.25)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                      <div>
                        <div className="syne" style={{ fontSize: 13, fontWeight: 800, color: "var(--ink)" }}>Full Remaining Balance Due</div>
                        <p style={{ fontSize: 12, color: "var(--ink3)", marginTop: 3 }}>
                          Clears the remaining {fmt(remainingGroupBalance)} on Booking #{groupSummary.bookingCode}. No new traveller is added.
                        </p>
                      </div>
                      <div className="serif" style={{ fontSize: 22, fontWeight: 800, color: "#15803d" }}>
                        {fmt(remainingGroupBalance)}
                      </div>
                    </div>
                  ) : (
                    <div style={{ padding: "16px 18px", borderRadius: 14, background: "rgba(0,174,204,0.05)", border: "1.5px solid rgba(0,174,204,0.28)" }}>
                      <label className="syne" style={{ display: "block", fontSize: 10, fontWeight: 700, letterSpacing: 1.4, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 8 }}>
                        Enter Amount to Pay Now (₹1 – {fmt(remainingGroupBalance)})
                      </label>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                        <span style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)" }}>₹</span>
                        <input
                          type="number"
                          min={1}
                          max={remainingGroupBalance}
                          value={customSplitAmount}
                          onChange={(e) => setCustomSplitAmount(e.target.value)}
                          placeholder={`Enter amount up to ${remainingGroupBalance}`}
                          style={{ flex: 1, padding: "12px 14px", background: "#fff", border: "1.5px solid var(--gn2)", borderRadius: 10, fontSize: 16, fontWeight: 800, color: "var(--ink)", outline: "none" }}
                        />
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                        {[
                          ...(basePrice > 0 && basePrice < remainingGroupBalance ? [{ label: `1 Share (${fmt(basePrice)})`, val: basePrice }] : []),
                          ...(remainingGroupBalance >= 2000 ? [{ label: `50% (${fmt(Math.round(remainingGroupBalance / 2))})`, val: Math.round(remainingGroupBalance / 2) }] : []),
                          ...(paymentConfig?.mode === "partial" && suggestedDepositForJoining > 0 && suggestedDepositForJoining < remainingGroupBalance
                            ? [{ label: `Deposit (${fmt(suggestedDepositForJoining)})`, val: suggestedDepositForJoining }]
                            : []),
                          { label: `Full Balance (${fmt(remainingGroupBalance)})`, val: remainingGroupBalance },
                        ].map((preset, pi) => (
                          <button
                            key={pi}
                            type="button"
                            onClick={() => setCustomSplitAmount(String(preset.val))}
                            style={{
                              padding: "5px 11px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: "pointer",
                              border: "1px solid var(--line2)", background: "#fff", color: "var(--gn)",
                            }}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink3)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, paddingTop: 8, borderTop: "1px dashed rgba(0,174,204,0.22)" }}>
                        <span>Paying Now: <strong style={{ color: "var(--gn)" }}>{fmt(chargeNow)}</strong></span>
                        <span>Will Stay Pending: <strong style={{ color: "var(--cu-d)" }}>{fmt(Math.max(0, remainingGroupBalance - chargeNow))}</strong></span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Payer Contact Details (no duplicate PAN / Passport / Travellers required) */}
                <div className="book-card">
                  <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>receipt_long</span>
                    Payer Receipt Details
                  </h3>
                  <p style={{ fontSize: 12, color: "var(--ink4)", marginBottom: 16 }}>
                    Traveller passports and passenger details are already saved on Booking #{groupSummary.bookingCode}. Enter contact details for your payment receipt.
                  </p>
                  <div className="book-form-grid">
                    {[
                      { label: "First Name *", val: firstName, set: setFirstName, type: "text", ph: "Debjani", req: true },
                      { label: "Last Name *", val: lastName, set: setLastName, type: "text", ph: "Sarkar", req: true },
                      { label: "Email *", val: email, set: setEmail, type: "email", ph: "email@example.com", req: true },
                    ].map((f, i) => (
                      <div key={i} className="form-field">
                        <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>{f.label}</label>
                        <input type={f.type} required={f.req} value={f.val} onChange={(e) => f.set(e.target.value)} placeholder={f.ph}
                          style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", boxSizing: "border-box" }} />
                      </div>
                    ))}
                    <div className="form-field">
                      <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>Phone *</label>
                      <PhoneInput value={phone} onChange={setPhone} placeholder="98765 43210" style={{ padding: "4px 4px", borderRadius: 12, border: "1.5px solid var(--line2)", background: "var(--iv)", minHeight: 48, width: "100%", boxSizing: "border-box" }} />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                {hasActiveGroupBooking && actionMode === "add-traveller" && (
                  <div style={{ padding: "12px 16px", borderRadius: 12, background: isDuplicateEnteredTraveller ? "rgba(220,53,69,0.08)" : "rgba(0,174,204,0.06)", border: `1px solid ${isDuplicateEnteredTraveller ? "rgba(220,53,69,0.28)" : "rgba(0,174,204,0.25)"}`, fontSize: 12.5, color: isDuplicateEnteredTraveller ? "#b91c1c" : "var(--ink2)" }}>
                    {isDuplicateEnteredTraveller ? (
                      <div>
                        <strong>{`${firstName} ${lastName}`.trim()}</strong> is already booked on #{groupSummary?.bookingCode}. To pay pending dues without adding a duplicate traveller, switch to <strong>Pay Full Balance</strong> or <strong>Pay Partial / Custom</strong> above.
                      </div>
                    ) : (
                      <div>
                        Enter the <strong>new traveller&apos;s</strong> details below to add them to Booking #{groupSummary?.bookingCode}.
                        {firstName && groupSummary?.travellers?.some((t) => t.name.toLowerCase().startsWith(firstName.toLowerCase())) && (
                          <button
                            type="button"
                            onClick={() => { setFirstName(""); setLastName(""); }}
                            style={{ marginLeft: 8, background: "none", border: "none", color: "var(--gn)", fontWeight: 700, textDecoration: "underline", cursor: "pointer", padding: 0, fontSize: 12 }}
                          >
                            Clear prefilled name
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

            {/* Primary Traveller */}
            <div className="book-card">
              <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 18, display: "flex", alignItems: "center", gap: 8 }}>
                <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>person</span>
                {hasActiveGroupBooking ? "New Traveller Details" : "Primary Traveller"}
              </h3>
              <div className="book-form-grid">
                {[
                  { label: "First Name *", val: firstName, set: setFirstName, type: "text", ph: "John", req: true },
                  { label: "Last Name *", val: lastName, set: setLastName, type: "text", ph: "Doe", req: true },
                  { label: "Email *", val: email, set: setEmail, type: "email", ph: "john@email.com", req: true },
                ].map((f, i) => (
                  <div key={i} className="form-field">
                    <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>{f.label}</label>
                    <input type={f.type} required={f.req} value={f.val} onChange={(e) => f.set(e.target.value)} placeholder={f.ph}
                      style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", boxSizing: "border-box" }} />
                  </div>
                ))}
                <div className="form-field">
                  <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>Phone *</label>
                  <PhoneInput value={phone} onChange={setPhone} placeholder="98765 43210" style={{ padding: "4px 4px", borderRadius: 12, border: "1.5px solid var(--line2)", background: "var(--iv)", minHeight: 48, width: "100%", boxSizing: "border-box" }} />
                </div>
                <div className="form-field">
                  <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>Date of Birth</label>
                  <input
                    type="date"
                    max={new Date().toISOString().split("T")[0]}
                    value={primaryDob}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPrimaryDob(val);
                      const calc = calculateAgeFromDob(val);
                      if (calc !== undefined) setPrimaryAge(String(calc));
                    }}
                    style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", boxSizing: "border-box" }}
                  />
                </div>
                <div className="form-field">
                  <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>Age (Yrs)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    placeholder="e.g. 29"
                    value={primaryAge}
                    onChange={(e) => setPrimaryAge(e.target.value)}
                    style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", boxSizing: "border-box" }}
                  />
                </div>
                {pkg.isInternational && (
                  <>
                    <div className="form-field">
                      <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>PAN Card * (Required)</label>
                      <input type="text" required value={panCard} onChange={(e) => setPanCard(e.target.value.toUpperCase())} placeholder="ABCDE1234F" style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", textTransform: "uppercase", boxSizing: "border-box" }} />
                    </div>
                    <div className="form-field-full" style={{ height: 1, background: "var(--line)", margin: "8px 0" }} />
                    <div className="form-field-full">
                      <p className="syne" style={{ fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, color: "var(--ink3)", marginBottom: 4 }}>Primary Traveller Passport</p>
                    </div>
                    <div className="form-field">
                      <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>Passport Number *</label>
                      <input type="text" required={pkg.isInternational} value={primaryPassport} onChange={(e) => setPrimaryPassport(e.target.value)} placeholder="Z1234567" style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", boxSizing: "border-box" }} />
                    </div>
                    <div className="form-field">
                      <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>Passport Expiry *</label>
                      <input type="date" required={pkg.isInternational} value={primaryPassportExpiry} onChange={(e) => setPrimaryPassportExpiry(e.target.value)} style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", boxSizing: "border-box" }} />
                    </div>
                    <div className="form-field">
                      <label className="syne" style={{ display: "block", fontSize: 9.5, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 6 }}>Issuing Country *</label>
                      <CountrySelect
                        value={primaryIssuingCountry}
                        onChange={(val) => setPrimaryIssuingCountry(val)}
                        required={pkg.isInternational}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Travel Date */}
            <div className="book-card">
              <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 18, display: "flex", alignItems: "center", gap: 8 }}>
                <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>calendar_today</span>Travel Date
              </h3>
              {(() => {
                const isDateLocked = !!searchParams?.get("travelDate") || !!departureId || !!pkg?.travelDates?.startDate;
                return (
                  <>
                    <input type="date" required min={tomorrow} value={travelDate} onChange={(e) => setTravelDate(e.target.value)}
                      disabled={isDateLocked}
                      style={{ width: "100%", padding: "13px 16px", background: isDateLocked ? "var(--line)" : "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: isDateLocked ? "var(--ink3)" : "var(--ink)", outline: "none", cursor: isDateLocked ? "not-allowed" : "auto", boxSizing: "border-box" }} />
                    {isDateLocked && (
                      <p style={{ fontSize: 11, color: "var(--gn2)", marginTop: 8, fontWeight: 600 }}>
                        ✓ Date locked in for your selected itinerary.
                      </p>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Additional Travellers */}
            <div className="book-card">
              <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
                <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>groups</span>Additional Travellers
              </h3>
              <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
                {(["adult", "child", "infant"] as const).map((type) => (
                  <button key={type} type="button" onClick={() => addTraveller(type)} className="syne"
                    style={{ padding: "7px 14px", background: type === "adult" ? "var(--gn-gl)" : type === "child" ? "rgba(245,166,35,.08)" : "rgba(0,174,204,.08)", border: `1px solid ${type === "adult" ? "var(--line2)" : type === "child" ? "rgba(245,166,35,.2)" : "rgba(0,174,204,.2)"}`, borderRadius: 8, fontSize: 11, fontWeight: 700, color: type === "adult" ? "var(--gn)" : type === "child" ? "var(--cu-d)" : "var(--gn2)", cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}>
                    + {type === "adult" ? "Adult" : type === "child" ? "Child (2-11)" : "Infant (0-2)"}
                  </button>
                ))}
              </div>
              {travellers.length === 0 ? (
                <p style={{ fontSize: 12, color: "var(--ink4)", textAlign: "center", padding: "16px 0" }}>No additional travellers added. Primary traveller is already counted.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {travellers.map((t, i) => (
                    <div key={i} className="traveller-item-card">
                      <div className="traveller-main-row">
                        <span className="syne" style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: t.type === "adult" ? "var(--gn)" : t.type === "child" ? "var(--cu-d)" : "var(--gn2)", padding: "4px 8px", background: t.type === "adult" ? "var(--gn-gl)" : t.type === "child" ? "rgba(245,166,35,.1)" : "rgba(0,174,204,.1)", borderRadius: 6, flexShrink: 0 }}>{t.type}</span>
                        <input type="text" placeholder="Full name *" value={t.name} onChange={(e) => updateTraveller(i, "name", e.target.value)} style={{ flex: "1 1 120px", minWidth: 100, padding: "8px 12px", background: "#fff", border: "1px solid var(--line2)", borderRadius: 8, fontSize: 13, outline: "none", boxSizing: "border-box" }} />
                        <div className="traveller-dob-box">
                          <span className="syne" style={{ fontSize: 10.5, fontWeight: 700, color: "var(--ink3)", textTransform: "uppercase" }}>DOB:</span>
                          <input
                            type="date"
                            max={new Date().toISOString().split("T")[0]}
                            value={t.dob || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              const calcAge = calculateAgeFromDob(val);
                              const u = [...travellers];
                              u[i] = {
                                ...u[i],
                                dob: val,
                                age: calcAge !== undefined ? String(calcAge) : "",
                              };
                              setTravellers(u);
                            }}
                            title="Date of Birth (Optional)"
                            aria-label="Date of Birth (Optional)"
                            style={{
                              padding: "3px 4px",
                              background: "transparent",
                              border: "none",
                              fontSize: 12,
                              outline: "none",
                              color: t.dob ? "var(--ink)" : "var(--ink4)",
                            }}
                          />
                          {t.age ? (
                            <span
                              title="Auto-calculated age"
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: "var(--gn)",
                                background: "var(--gn-gl)",
                                padding: "2px 8px",
                                borderRadius: 6,
                                whiteSpace: "nowrap",
                                border: "1px solid var(--line2)",
                              }}
                            >
                              Age: {t.age} yrs
                            </span>
                          ) : (
                            <span style={{ fontSize: 10, color: "var(--ink4)", whiteSpace: "nowrap" }}>
                              (Optional)
                            </span>
                          )}
                        </div>
                        <button type="button" onClick={() => removeTraveller(i)} style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(220,53,69,.08)", border: "none", cursor: "pointer", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <span className="material-symbols-rounded" style={{ fontSize: 16, color: "#dc3545" }}>close</span>
                        </button>
                      </div>
                      
                      {pkg.isInternational && (
                        <div className="traveller-passport-grid">
                          <input type="text" placeholder="Passport No *" value={t.passportNumber || ""} onChange={(e) => updateTraveller(i, "passportNumber", e.target.value)} style={{ padding: "8px 12px", background: "#fff", border: "1px solid var(--line2)", borderRadius: 8, fontSize: 12, outline: "none", boxSizing: "border-box", width: "100%" }} />
                          <div style={{ position: "relative", width: "100%" }}>
                            <input type="date" value={t.passportExpiry || ""} onChange={(e) => updateTraveller(i, "passportExpiry", e.target.value)} style={{ width: "100%", padding: "8px 12px", background: "#fff", border: "1px solid var(--line2)", borderRadius: 8, fontSize: 12, outline: "none", color: t.passportExpiry ? "inherit" : "transparent", boxSizing: "border-box" }} />
                            {!t.passportExpiry && <span style={{ position: "absolute", left: 12, top: 9, fontSize: 12, color: "#999", pointerEvents: "none" }}>Expiry *</span>}
                          </div>
                          <CountrySelect
                            value={t.issuingCountry || "India"}
                            onChange={(val) => updateTraveller(i, "issuingCountry", val)}
                            compact
                            required={pkg.isInternational}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Special Requests */}
            <div className="book-card">
              <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
                <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>edit_note</span>Special Requests
              </h3>
              <textarea value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} placeholder="Dietary needs, accessibility requirements, special occasions…" rows={3}
                style={{ width: "100%", padding: "13px 16px", background: "var(--iv)", border: "1.5px solid var(--line2)", borderRadius: 12, fontSize: 14, color: "var(--ink)", outline: "none", resize: "vertical", boxSizing: "border-box" }} />
            </div>

            {/* Selected Accommodations Review */}
            {selectedHotelOptions.length > 0 && (
              <div className="book-card">
                <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>hotel</span>Selected Accommodations ({selectedHotelOptions.length})
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {selectedHotelOptions.map((opt, i) => {
                    const fallbackStay = pkg?.stays?.[opt.stayIndex ?? i];
                    const cats = (opt.roomCategories?.length ? opt.roomCategories : fallbackStay?.roomCategories) || [];
                    const explicitRooms = Number(opt.rooms ?? fallbackStay?.rooms);
                    const totalRooms = cats.length > 0
                      ? (cats.some((rc: any) => Number(rc?.rooms) > 0)
                          ? cats.reduce((s: number, rc: any) => s + (Number(rc?.rooms) > 0 ? Number(rc.rooms) : 1), 0)
                          : (Number.isFinite(explicitRooms) && explicitRooms > 0
                              ? explicitRooms
                              : cats.length))
                      : (Number.isFinite(explicitRooms) && explicitRooms > 0 ? explicitRooms : null);
                    const roomLabel = cats.length > 0
                      ? cats.map((rc: any) => `${rc.rooms ? `${rc.rooms}× ` : ""}${rc.roomType || "Standard Room"}`).join(" | ")
                      : (opt.roomType || fallbackStay?.roomType || "");
                    return (
                    <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", background: "var(--iv)", borderRadius: 12, fontSize: 13, border: "1px solid var(--line2)", flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, color: "var(--ink)" }}>
                          {opt.stayLocation && opt.stayLocation.trim() !== (opt.hotelName || "").trim()
                            ? `${opt.stayLocation}: ${opt.hotelName}`
                            : opt.hotelName}
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--ink3)", marginTop: 2, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          {Number.isFinite(Number(opt.hotelRating)) && Number(opt.hotelRating) > 0 && (
                            <span style={{ color: "var(--cu)", fontWeight: 700 }}>{Number(opt.hotelRating)}★</span>
                          )}
                          {(totalRooms || roomLabel) && (
                            <span>
                              {totalRooms ? `${totalRooms} ${totalRooms === 1 ? "Room" : "Rooms"}` : "Room"}
                              {roomLabel ? `: ${roomLabel}` : ""}
                            </span>
                          )}
                        </div>
                      </div>
                      <div>
                        {opt.priceDifferenceApplied > 0 ? (
                          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--cu-d)", background: "rgba(245,166,35,0.15)", padding: "3px 10px", borderRadius: 50, whiteSpace: "nowrap" }}>
                            +₹{opt.priceDifferenceApplied.toLocaleString()} / pax
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, fontWeight: 700, color: "#059669", background: "rgba(16,185,129,0.12)", padding: "3px 10px", borderRadius: 50, whiteSpace: "nowrap" }}>
                            Included (Default)
                          </span>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Payment option selector — shown for custom packages, partial packages, or adding travellers to active group bookings */}
            {!isPayingExistingBalance && (paymentConfig?.mode === "partial" || hasActiveGroupBooking || pkg.isCustom) && (
              <div className="book-card">
                <h3 className="syne" style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: "var(--ink3)", marginBottom: 18, display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="material-symbols-rounded" style={{ fontSize: 18, color: "var(--gn2)" }}>payments</span>Payment Option
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {/* New Traveller Cost Only option when adding a traveller to an existing booking that also has prior balance */}
                  {hasActiveGroupBooking && actionMode === "add-traveller" && joinAdditionalTotalDelta > 0 && remainingGroupBalance > joinAdditionalTotalDelta && (
                    <label className="pay-option-label" style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "16px 18px", border: `2px solid ${chosenPayment === "new-traveller" ? "var(--gn2)" : "var(--line2)"}`, borderRadius: 14, cursor: "pointer", background: chosenPayment === "new-traveller" ? "rgba(0,174,204,.04)" : "#fff", transition: "all .2s" }}>
                      <input type="radio" name="payOpt" value="new-traveller" checked={chosenPayment === "new-traveller"} onChange={() => setChosenPayment("new-traveller")} style={{ marginTop: 3, accentColor: "var(--gn2)" }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="syne" style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>
                          Pay Only New Traveller(s) Cost
                        </div>
                        <p style={{ fontSize: 12, color: "var(--ink3)", lineHeight: 1.5 }}>
                          Pay {fmt(joinAdditionalTotalDelta)} for the newly added traveller{adultsCount + childrenCount > 1 ? "s" : ""}; the existing group&apos;s {fmt(remainingGroupBalance - joinAdditionalTotalDelta)} pending balance stays separate.
                        </p>
                      </div>
                      <div className="serif pay-option-amount" style={{ fontSize: 18, fontWeight: 700, color: "var(--gn)", flexShrink: 0 }}>
                        {fmt(joinAdditionalTotalDelta)}
                      </div>
                    </label>
                  )}

                  {/* Deposit / Share option */}
                  {paymentConfig?.mode === "partial" && (!hasActiveGroupBooking || suggestedDepositForJoining < remainingGroupBalance) && (
                    <label className="pay-option-label" style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "16px 18px", border: `2px solid ${chosenPayment === "deposit" ? "var(--gn2)" : "var(--line2)"}`, borderRadius: 14, cursor: "pointer", background: chosenPayment === "deposit" ? "rgba(0,174,204,.04)" : "#fff", transition: "all .2s" }}>
                      <input type="radio" name="payOpt" value="deposit" checked={chosenPayment === "deposit"} onChange={() => setChosenPayment("deposit")} style={{ marginTop: 3, accentColor: "var(--gn2)" }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="syne" style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>
                          {hasActiveGroupBooking
                            ? (adultsCount + childrenCount > 1
                                ? `Pay Group Share (${adultsCount + childrenCount} × ${fmt(depositSharePerSlot)})`
                                : (paymentConfig.depositLabel || `Pay Your Share — ${fmt(suggestedDepositForJoining)} now`))
                            : (paymentConfig.depositLabel || `Pay Deposit — ${fmt(suggestedDepositForJoining)} now`)}
                        </div>
                        <p style={{ fontSize: 12, color: "var(--ink3)", lineHeight: 1.5 }}>
                          {hasActiveGroupBooking
                            ? `Deducts directly from the remaining group balance (${fmt(remainingGroupBalance)}). Remaining balance due ${paymentConfig.balanceDueDays} days before travel.`
                            : `Reserve your spot with a ${paymentConfig.depositType === "percent" ? `${paymentConfig.depositValue}%` : fmt(paymentConfig.depositValue)} deposit. Pay the balance ${paymentConfig.balanceDueDays} days before travel.`}
                        </p>
                      </div>
                      <div className="serif pay-option-amount" style={{ fontSize: 18, fontWeight: 700, color: "var(--gn)", flexShrink: 0 }}>
                        {fmt(suggestedDepositForJoining)}
                      </div>
                    </label>
                  )}

                  {/* Full / Full Remaining Balance option */}
                  <label className="pay-option-label" style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "16px 18px", border: `2px solid ${chosenPayment === "full" ? "var(--gn2)" : "var(--line2)"}`, borderRadius: 14, cursor: "pointer", background: chosenPayment === "full" ? "rgba(0,174,204,.04)" : "#fff", transition: "all .2s" }}>
                    <input type="radio" name="payOpt" value="full" checked={chosenPayment === "full"} onChange={() => setChosenPayment("full")} style={{ marginTop: 3, accentColor: "var(--gn2)" }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="syne" style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>
                        {hasActiveGroupBooking ? "Pay Full Group Remaining Balance" : "Pay Full Amount Now"}
                      </div>
                      <p style={{ fontSize: 12, color: "var(--ink3)", lineHeight: 1.5 }}>
                        {hasActiveGroupBooking
                          ? `${fmt(groupSummary?.paidAmount || 0)} has already been paid. Paying ${fmt(remainingGroupBalance)} completes the entire group booking.`
                          : "Pay the complete package price in one go. No balance due later."}
                      </p>
                    </div>
                    <div className="serif pay-option-amount" style={{ fontSize: 18, fontWeight: 700, color: "var(--gn)", flexShrink: 0 }}>
                      {fmt(hasActiveGroupBooking ? remainingGroupBalance : (priceBreakdown.total - (appliedCoupon ? appliedCoupon.discountAmount : 0)))}
                    </div>
                  </label>

                  {/* Custom partial option — available for any user on custom itineraries or shared bookings */}
                  {(pkg.isCustom || hasActiveGroupBooking) && (hasActiveGroupBooking ? remainingGroupBalance : priceBreakdown.total) > 1 && (
                    <label className="pay-option-label" style={{ display: "flex", alignItems: "flex-start", gap: 14, padding: "16px 18px", border: `2px solid ${chosenPayment === "custom" ? "var(--gn2)" : "var(--line2)"}`, borderRadius: 14, cursor: "pointer", background: chosenPayment === "custom" ? "rgba(0,174,204,.04)" : "#fff", transition: "all .2s" }}>
                      <input type="radio" name="payOpt" value="custom" checked={chosenPayment === "custom"} onChange={() => setChosenPayment("custom")} style={{ marginTop: 3, accentColor: "var(--gn2)" }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="syne" style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>
                          Pay Partial / Custom Amount
                        </div>
                        <p style={{ fontSize: 12, color: "var(--ink3)", lineHeight: 1.5, marginBottom: chosenPayment === "custom" ? 10 : 0 }}>
                          Enter the exact amount you want to pay right now (up to {fmt(hasActiveGroupBooking ? remainingGroupBalance : priceBreakdown.total)}). The rest remains pending.
                        </p>
                        {chosenPayment === "custom" && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontWeight: 700, color: "var(--ink)" }}>₹</span>
                            <input
                              type="number"
                              min={1}
                              max={hasActiveGroupBooking ? remainingGroupBalance : priceBreakdown.total}
                              value={customSplitAmount}
                              onChange={(e) => setCustomSplitAmount(e.target.value)}
                              placeholder={`e.g. ${suggestedDepositForJoining || Math.round((hasActiveGroupBooking ? remainingGroupBalance : priceBreakdown.total) / 2)}`}
                              style={{ flex: 1, padding: "9px 12px", background: "#fff", border: "1.5px solid var(--gn2)", borderRadius: 10, fontSize: 14, fontWeight: 700, color: "var(--ink)", outline: "none" }}
                            />
                          </div>
                        )}
                      </div>
                    </label>
                  )}
                </div>
              </div>
            )}
              </>
            )}
          </form>

          {/* ── SIDEBAR ── */}
          <div className="book-sidebar">
            <div className="book-card book-sidebar-card">
              {pkg.images?.[0] && <div style={{ height: 160, borderRadius: 12, overflow: "hidden", marginBottom: 14 }}><img src={pkg.images[0]} alt={pkg.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></div>}
              <h3 className="serif" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", lineHeight: 1.3, marginBottom: 6 }}>{pkg.name}</h3>
              {pkg.destination && <p style={{ fontSize: 12, color: "var(--ink3)", display: "flex", alignItems: "center", gap: 4, marginBottom: 14 }}><span className="material-symbols-rounded" style={{ fontSize: 13, color: "var(--cu)" }}>location_on</span>{pkg.destination.name}</p>}
              
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
                {pkg.isInternational && (
                  <div style={{ display: "inline-block", background: pkg.visaIncluded ? "var(--gn-gl)" : "rgba(245,166,35,.1)", padding: "4px 8px", borderRadius: 4 }}>
                    <span className="syne" style={{ fontSize: 10, fontWeight: 700, color: pkg.visaIncluded ? "var(--gn)" : "var(--cu-d)", textTransform: "uppercase", letterSpacing: 1 }}>
                      {pkg.visaIncluded ? "✓ Visa Included" : "⚠ Visa Not Included"}
                    </span>
                  </div>
                )}
                {pkg.flightsIncluded !== undefined && (
                  <div style={{ display: "inline-block", background: pkg.flightsIncluded ? "var(--gn-gl)" : "rgba(245,166,35,.1)", padding: "4px 8px", borderRadius: 4 }}>
                    <span className="syne" style={{ fontSize: 10, fontWeight: 700, color: pkg.flightsIncluded ? "var(--gn)" : "var(--cu-d)", textTransform: "uppercase", letterSpacing: 1 }}>
                      {pkg.flightsIncluded ? "✈ Flights Included" : "⚠ Flights Not Included"}
                    </span>
                  </div>
                )}
                {!pkg.hideTrainInfo && pkg.trainsIncluded !== undefined && (!pkg.isInternational || pkg.trainsIncluded) && (
                  <div style={{ display: "inline-block", background: pkg.trainsIncluded ? "var(--gn-gl)" : "rgba(245,166,35,.1)", padding: "4px 8px", borderRadius: 4 }}>
                    <span className="syne" style={{ fontSize: 10, fontWeight: 700, color: pkg.trainsIncluded ? "var(--gn)" : "var(--cu-d)", textTransform: "uppercase", letterSpacing: 1 }}>
                      {pkg.trainsIncluded ? "🚆 Trains Included" : "⚠ Trains Not Included"}
                    </span>
                  </div>
                )}
              </div>

              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, marginBottom: 14 }}>
                <div className="syne" style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", color: "var(--ink4)", marginBottom: 10 }}>
                  {isPayingExistingBalance ? "Balance Summary" : "Price Breakdown"}
                </div>
                {isPayingExistingBalance && groupSummary ? (
                  <>
                    <div style={{ fontSize: 12.5, color: "var(--ink3)", marginBottom: 8 }}>
                      Paying toward <strong>{payingFor}</strong> on Booking #{groupSummary.bookingCode}
                    </div>
                  </>
                ) : hasActiveGroupBooking && groupSummary ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--ink3)", marginBottom: 5 }}>
                      <span>Existing Group Total ({groupSummary.bookedCount} booked)</span>
                      <span style={{ fontWeight: 600, color: "var(--ink)" }}>{fmt(groupSummary.totalAmount)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--gn)", marginBottom: 5 }}>
                      <span>+ Adding {adultsCount + childrenCount} New Traveller{adultsCount + childrenCount > 1 ? "s" : ""}</span>
                      <span style={{ fontWeight: 700 }}>+{fmt(joinAdditionalTotalDelta)}</span>
                    </div>
                  </>
                ) : pkg.priceUnit === "group" || pkg.priceUnit === "family" ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--ink3)", marginBottom: 5 }}>
                      <span>{pkg.priceUnit === "family" ? "Family Total" : "Group Total"} (up to {priceBreakdown.includedPax || 1} pax)</span>
                      <span style={{ fontWeight: 600, color: "var(--ink)" }}>{fmt(basePrice)}</span>
                    </div>
                    {priceBreakdown.extraPaxCount > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--ink3)", marginBottom: 5 }}>
                        <span>Extra Persons ({priceBreakdown.extraPaxCount} × {fmt(pkg.extraPersonPrice || 0)})</span>
                        <span style={{ fontWeight: 600, color: "var(--ink)" }}>{fmt(priceBreakdown.extraPaxTotal)}</span>
                      </div>
                    )}
                  </>
                ) : pkg.priceUnit === "couple" ? (
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--ink3)", marginBottom: 5 }}>
                    <span>Couples ({priceBreakdown.couplesCount} × {fmt(basePrice)})</span>
                    <span style={{ fontWeight: 600, color: "var(--ink)" }}>{fmt(priceBreakdown.adultTotal)}</span>
                  </div>
                ) : (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--ink3)", marginBottom: 5 }}>
                      <span>Adults ({adultsCount} × {fmt(basePrice)})</span>
                      <span style={{ fontWeight: 600, color: "var(--ink)" }}>{fmt(priceBreakdown.adultTotal)}</span>
                    </div>
                    {childrenCount > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--ink3)", marginBottom: 5 }}>
                        <span>Children ({childrenCount} × {fmt(basePrice)})</span>
                        <span style={{ fontWeight: 600, color: "var(--ink)" }}>{fmt(priceBreakdown.childTotal)}</span>
                      </div>
                    )}
                  </>
                )}
                {hotelUpgradeTotal > 0 && !isPayingExistingBalance && !hasActiveGroupBooking && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: "var(--cu-d)", marginBottom: 5, background: "rgba(245,166,35,0.08)", padding: "4px 8px", borderRadius: 6 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <span className="material-symbols-rounded" style={{ fontSize: 15 }}>hotel</span>
                      Hotel Upgrades
                    </span>
                    <span style={{ fontWeight: 700 }}>+{fmt(hotelUpgradeTotal)}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 10, borderTop: "1px solid var(--line)" }}>
                  <span className="syne" style={{ fontSize: 11, fontWeight: 700, color: "var(--ink)" }}>Package Total</span>
                  <span className="serif" style={{ fontSize: 20, fontWeight: 700, color: "var(--ink)", textDecoration: appliedCoupon ? "line-through" : "none", opacity: appliedCoupon ? 0.5 : 1 }}>
                    {fmt(hasActiveGroupBooking ? effectiveGroupTotal : priceBreakdown.total)}
                  </span>
                </div>
                {hasActiveGroupBooking && groupSummary && (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 6, fontSize: 12.5, color: "#15803d" }}>
                      <span className="syne" style={{ fontWeight: 700 }}>Paid by {groupSummary.bookedCount} {groupSummary.bookedCount === 1 ? "traveller" : "travellers"}</span>
                      <span style={{ fontWeight: 800 }}>-{fmt(groupSummary.paidAmount)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 8, marginTop: 6, borderTop: "1px dashed var(--line)" }}>
                      <span className="syne" style={{ fontSize: 12, fontWeight: 800, color: "var(--ink)" }}>Remaining Balance</span>
                      <span className="serif" style={{ fontSize: 20, fontWeight: 800, color: "var(--gn)" }}>{fmt(remainingGroupBalance)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 4, fontSize: 12, color: "var(--ink3)" }}>
                      <span>Paying Now</span>
                      <strong style={{ color: "var(--cu-d)" }}>{fmt(chargeNow)}</strong>
                    </div>
                  </>
                )}
                {appliedCoupon && (
                  <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 5 }}>
                    <span className="syne" style={{ fontSize: 11, fontWeight: 700, color: "var(--gn2)" }}>Discount ({appliedCoupon.code})</span>
                    <span className="serif" style={{ fontSize: 18, fontWeight: 700, color: "var(--gn2)" }}>-{fmt(appliedCoupon.discountAmount)}</span>
                  </div>
                )}
                {appliedCoupon && (
                  <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 10 }}>
                    <span className="syne" style={{ fontSize: 13, fontWeight: 800, color: "var(--ink)" }}>Final Total</span>
                    <span className="serif" style={{ fontSize: 22, fontWeight: 800, color: "var(--gn)" }}>{fmt(priceBreakdown.total - appliedCoupon.discountAmount)}</span>
                  </div>
                )}
                {(() => {
                  const baseAfterDiscount = hasActiveGroupBooking
                    ? remainingGroupBalance
                    : (priceBreakdown.total - (appliedCoupon ? appliedCoupon.discountAmount : 0));
                  const leftAfterNow = Math.max(0, baseAfterDiscount - chargeNow);
                  if (leftAfterNow <= 0) return null;
                  return (
                    <div style={{ marginTop: 10, padding: "10px 12px", background: "rgba(245,166,35,.08)", border: "1px solid rgba(245,166,35,.2)", borderRadius: 10, fontSize: 12, color: "var(--cu-d)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span>Due now</span>
                        <strong>{fmt(chargeNow)}</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", color: "var(--ink4)" }}>
                        <span>Balance after this ({paymentConfig?.balanceDueDays || 30}d before travel)</span>
                        <strong>{fmt(leftAfterNow)}</strong>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Discount Code Input */}
              {!hasActiveGroupBooking && <div style={{ marginBottom: 16 }}>
                {!appliedCoupon ? (
                  <div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        type="text"
                        placeholder="Discount code"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        className="syne"
                        style={{ flex: 1, minWidth: 0, padding: "10px 14px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 13, outline: "none", textTransform: "uppercase", boxSizing: "border-box" }}
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={couponLoading || !couponInput.trim()}
                        className="syne"
                        style={{ padding: "10px 16px", background: "var(--ink2)", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: (couponLoading || !couponInput.trim()) ? "not-allowed" : "pointer", whiteSpace: "nowrap" }}
                      >
                        {couponLoading ? "…" : "Apply"}
                      </button>
                    </div>
                    {couponError && <p style={{ color: "#e11d48", fontSize: 12, marginTop: 6 }}>{couponError}</p>}
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(41,196,216,.1)", border: "1px dashed var(--gn2)", padding: "10px 14px", borderRadius: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="material-symbols-rounded" style={{ fontSize: 16, color: "var(--gn2)" }}>sell</span>
                      <span className="syne" style={{ fontSize: 13, fontWeight: 700, color: "var(--gn2)" }}>{appliedCoupon.code} applied</span>
                    </div>
                    <button type="button" onClick={removeCoupon} style={{ background: "none", border: "none", color: "var(--ink4)", cursor: "pointer", fontSize: 12, textDecoration: "underline" }}>Remove</button>
                  </div>
                )}
              </div>}

              <button type="button" disabled={submitting} onClick={handleSubmit} className="syne"
                style={{ width: "100%", padding: 15, background: submitting ? "var(--ink4)" : "var(--gn)", border: "none", borderRadius: 50, color: "#fff", fontSize: 15, fontWeight: 700, cursor: submitting ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, boxShadow: "0 6px 20px rgba(0,77,94,.2)", transition: "var(--tr)" }}>
                <span className="material-symbols-rounded" style={{ fontSize: 18 }}>{submitting ? "hourglass_empty" : "lock"}</span>
                {submitting
                  ? "Processing…"
                  : isPayingExistingBalance
                  ? `Pay ${fmt(chargeNow)} Balance`
                  : hasActiveGroupBooking
                  ? (chargeNow <= 0 && remainingGroupBalance === 0
                      ? "Add Traveller to Booking (₹0 due)"
                      : `Pay ${fmt(chargeNow)} & Add Traveller`)
                  : `Pay ${fmt(chargeNow)} & Confirm`}
              </button>

              <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
                {[{ icon: "lock", t: "Secure" }, { icon: "cached", t: "Free cancel" }, { icon: "support_agent", t: "24/7" }].map((b, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 10, color: "var(--ink4)" }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 14, color: "var(--gn3)" }}>{b.icon}</span>{b.t}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .book-page-section {
          padding: 100px 0 80px;
        }
        .book-container {
          width: 100%;
          max-width: 1360px;
          margin: 0 auto;
          padding: 0 48px;
          box-sizing: border-box;
        }
        .booking-layout {
          display: grid;
          grid-template-columns: 1fr 380px;
          gap: 32px;
          align-items: start;
          width: 100%;
          min-width: 0;
        }
        .book-card {
          background: #ffffff;
          border-radius: var(--r-xl);
          border: 1px solid var(--line);
          padding: 28px;
          box-sizing: border-box;
          width: 100%;
          min-width: 0;
        }
        .book-sidebar {
          position: sticky;
          top: 84px;
          width: 100%;
          min-width: 0;
        }
        .book-sidebar-card {
          box-shadow: var(--sh);
          padding: 24px;
        }
        .book-form-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
          width: 100%;
          min-width: 0;
        }
        .form-field-full {
          grid-column: 1 / -1;
        }
        .mobile-trip-summary {
          display: none;
          background: #ffffff;
          border-radius: 18px;
          border: 1px solid var(--line);
          padding: 16px;
          margin-bottom: 20px;
          box-shadow: 0 4px 20px rgba(0, 77, 94, 0.06);
          box-sizing: border-box;
          width: 100%;
        }
        .traveller-item-card {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 12px;
          background: var(--iv);
          border-radius: 12px;
          border: 1px solid var(--line);
          box-sizing: border-box;
          width: 100%;
        }
        .traveller-main-row {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          width: 100%;
        }
        .traveller-dob-box {
          display: flex;
          align-items: center;
          gap: 6px;
          background: #ffffff;
          padding: 5px 10px;
          border-radius: 8px;
          border: 1px solid var(--line2);
          flex-shrink: 0;
        }
        .traveller-passport-grid {
          display: grid;
          grid-template-columns: 1.2fr 1fr 1fr;
          gap: 8px;
          width: 100%;
          margin-top: 4px;
          box-sizing: border-box;
        }

        @media (max-width: 900px) {
          .book-page-section {
            padding: 76px 0 50px !important;
          }
          .book-container {
            padding: 0 16px !important;
          }
          .booking-layout {
            grid-template-columns: 1fr !important;
            gap: 20px !important;
          }
          .book-sidebar {
            position: static !important;
            top: auto !important;
          }
          .mobile-trip-summary {
            display: block !important;
          }
        }

        @media (max-width: 640px) {
          .book-card {
            padding: 18px 16px !important;
            border-radius: 18px !important;
          }
          .book-form-grid {
            grid-template-columns: 1fr !important;
            gap: 12px !important;
          }
          .traveller-main-row {
            flex-direction: column;
            align-items: stretch;
            gap: 8px;
          }
          .traveller-main-row > span {
            align-self: flex-start;
          }
          .traveller-dob-box {
            width: 100%;
            justify-content: space-between;
          }
          .traveller-passport-grid {
            grid-template-columns: 1fr !important;
            gap: 8px !important;
          }
          .pay-option-label {
            flex-direction: column !important;
            gap: 10px !important;
          }
          .pay-option-amount {
            align-self: flex-end !important;
          }
          /* iOS input auto-zoom prevention: inputs must be 16px font-size */
          input, select, textarea {
            font-size: 16px !important;
          }
        }
      `}</style>
    </section>
  );
}

export default function BookPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--iv)" }}><span className="material-symbols-rounded" style={{ fontSize: 36, color: "var(--gn2)", animation: "spin 1s linear infinite" }}>progress_activity</span></div>}>
      <BookingContent />
    </Suspense>
  );
}
