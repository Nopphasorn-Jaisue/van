"use client";

import React, { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import DashboardLoader from "@/components/DashboardLoader";
import {
  Check,
  Clock,
  Calendar,
  MapPin,
  Users,
  CheckCircle2,
  Loader2,
  X,
  UserPlus,
  CheckSquare,
  XSquare,
  Wallet,
  CarFront,
  Navigation,
  Search,
  FileText,
  Phone,
  Building2,
  Printer,
  Filter
} from "lucide-react";
import type { SystemBooking } from "@/lib/booking-system-types";
import { getAuthUser } from "@/app/actions/auth";

function formatDate(dateText: string) {
  if (!dateText) return "-";
  return new Date(dateText).toLocaleString("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function DeanDashboardPage() {
  const [allFacultyBookings, setAllFacultyBookings] = useState<SystemBooking[]>([]);
  const [activeTab, setActiveTab] = useState<"WAITING_EXEC" | "APPROVED" | "REJECTED" | "ALL">("WAITING_EXEC");
  const [searchQuery, setSearchQuery] = useState("");
  const [facultyName, setFacultyName] = useState("คณะต้นสังกัด");
  const [stats, setStats] = useState({
    pendingExec: 0,
    inFaculty: 0,
    outFaculty: 0,
    approved: 0,
    rejected: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [hasFaculty, setHasFaculty] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Confirm Approve Modal State
  const [approvingBooking, setApprovingBooking] = useState<SystemBooking | null>(null);

  // Reject Modal State
  const [rejectingBooking, setRejectingBooking] = useState<SystemBooking | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const loadApprovals = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [user, response] = await Promise.all([
        getAuthUser(),
        fetch("/api/bookings")
      ]);
      if (!user?.faculty?.nameTh) {
        setIsLoading(false);
        setHasFaculty(false);
        setAllFacultyBookings([]);
        return;
      }
      setHasFaculty(true);
      const deanFaculty = user.faculty.nameTh;
      setFacultyName(deanFaculty);

      if (response.ok) {
        const data = await response.json();
        const allBookings: SystemBooking[] = data.bookings || [];

        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        let pendingExec = 0;
        let inFaculty = 0;
        let outFaculty = 0;
        let approved = 0;
        let rejected = 0;

        allBookings.forEach((b) => {
          if (b.status === "WAITING_EXEC") {
            pendingExec++;
          }
          const bookingDate = new Date(b.submittedAt || b.startAt);
          if (bookingDate.getMonth() === currentMonth && bookingDate.getFullYear() === currentYear) {
            if (b.requesterFaculty === deanFaculty) {
              inFaculty++;
            } else {
              outFaculty++;
            }

            if (b.status === "APPROVED" || b.status === "COMPLETED") {
              approved++;
            } else if (b.status === "REJECTED") {
              rejected++;
            }
          }
        });

        const nextStats = { pendingExec, inFaculty, outFaculty, approved, rejected };
        setStats(nextStats);
        setAllFacultyBookings(allBookings);
        try {
          sessionStorage.setItem(
            "cached_exec_dashboard",
            JSON.stringify({ facultyName: deanFaculty, stats: nextStats, bookings: allBookings })
          );
        } catch {}
      }
    } catch (err) {
      console.error("Failed to load approvals:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let hydrated = false;
    try {
      const cached = sessionStorage.getItem("cached_exec_dashboard");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.facultyName) setFacultyName(parsed.facultyName);
        if (parsed.stats) setStats(parsed.stats);
        if (Array.isArray(parsed.bookings)) {
          setAllFacultyBookings(parsed.bookings);
          setIsLoading(false);
          hydrated = true;
        }
      }
    } catch {}
    loadApprovals(hydrated);
  }, []);

  const handleApproveConfirm = async () => {
    if (!approvingBooking) return;
    setProcessingId(approvingBooking.id);
    try {
      await fetch(`/api/bookings/${approvingBooking.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "APPROVED", reason: "อนุมัติโดยคณบดี" }),
      });
      setApprovingBooking(null);
      await loadApprovals();
    } catch (error) {
      console.error("Failed to approve:", error);
      alert("เกิดข้อผิดพลาดในการอนุมัติ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectingBooking) return;
    if (!rejectReason.trim()) {
      alert("กรุณาระบุเหตุผลที่ไม่อนุมัติ");
      return;
    }

    setProcessingId(rejectingBooking.id);
    try {
      await fetch(`/api/bookings/${rejectingBooking.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "REJECTED", rejectReason: rejectReason }),
      });
      setRejectingBooking(null);
      setRejectReason("");
      await loadApprovals();
    } catch (error) {
      console.error("Failed to reject:", error);
      alert("เกิดข้อผิดพลาดในการปฏิเสธ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setProcessingId(null);
    }
  };

  const filteredBookings = allFacultyBookings.filter((b) => {
    const matchesTab =
      activeTab === "ALL"
        ? true
        : activeTab === "APPROVED"
        ? b.status === "APPROVED" || b.status === "COMPLETED"
        : b.status === activeTab;

    if (!matchesTab) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      b.id.toLowerCase().includes(q) ||
      (b.requester || "").toLowerCase().includes(q) ||
      (b.destination || "").toLowerCase().includes(q) ||
      (b.purpose || "").toLowerCase().includes(q)
    );
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "WAITING_EXEC":
        return {
          label: "รอคณบดีอนุมัติ",
          cls: "bg-amber-50 text-amber-800 border-amber-200",
          icon: <Clock size={13} />,
        };
      case "WAITING_ADMIN":
        return {
          label: "รอแอดมินคณะตรวจสอบ",
          cls: "bg-gray-100 text-gray-700 border-gray-200",
          icon: <Clock size={13} />,
        };
      case "APPROVED":
      case "COMPLETED":
        return {
          label: "อนุมัติแล้ว",
          cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
          icon: <CheckCircle2 size={13} />,
        };
      case "REJECTED":
        return {
          label: "ไม่อนุมัติ",
          cls: "bg-rose-50 text-rose-700 border-rose-200",
          icon: <XSquare size={13} />,
        };
      default:
        return {
          label: status,
          cls: "bg-gray-100 text-gray-700 border-gray-200",
          icon: <FileText size={13} />,
        };
    }
  };

  return (
    <AppShell>
      <div className="max-w-[1400px] w-full mx-auto space-y-6 pb-16">
        {/* Page Header (Flat, Unified Background, Icon-only) */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-[#311171] shrink-0">
              <Building2 size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-[#311171] text-xs font-bold">
                  สำหรับคณบดี / ผู้บริหาร
                </span>
                <span className="text-xs font-bold text-gray-500">{facultyName}</span>
              </div>
              <h1 className="text-2xl font-black text-gray-900 mt-1">
                พิจารณาอนุมัติคำขอใช้รถตู้ราชการ
              </h1>
              <p className="text-sm text-gray-500 mt-0.5">
                ตรวจสอบรายละเอียดภารกิจ งบประมาณ และอนุมัติการเดินทางของบุคลากรในสังกัด
              </p>
            </div>
          </div>

          <div className="relative w-full md:w-72">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขคำขอ, ผู้ขอ, สถานที่..."
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:outline-none focus:border-[#311171]"
            />
          </div>
        </div>

        {!hasFaculty && (
          <div className="bg-rose-50 text-rose-800 p-4 rounded-2xl border border-rose-200 flex items-center gap-3 text-sm font-bold">
            <XSquare size={18} className="text-rose-600 shrink-0" />
            <span>ไม่พบข้อมูลคณะต้นสังกัดของคุณ ระบบไม่สามารถแสดงคำขอที่ต้องอนุมัติได้</span>
          </div>
        )}

        {/* 5 Flat KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("WAITING_EXEC")}
            className={`text-left bg-white p-5 rounded-2xl border transition-colors cursor-pointer ${
              activeTab === "WAITING_EXEC" ? "border-[#311171]" : "border-gray-200 hover:border-gray-300"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-500">รอคณบดีอนุมัติ</span>
              <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                <Clock size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-gray-900">{stats.pendingExec}</span>
              <span className="text-xs font-bold text-gray-500">รายการ</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ALL")}
            className={`text-left bg-white p-5 rounded-2xl border transition-colors cursor-pointer ${
              activeTab === "ALL" ? "border-[#311171]" : "border-gray-200 hover:border-gray-300"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-500">ขอโดยบุคลากรในคณะ</span>
              <div className="w-9 h-9 rounded-lg bg-purple-50 border border-purple-200 text-[#311171] flex items-center justify-center">
                <Users size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-gray-900">{stats.inFaculty}</span>
              <span className="text-xs font-bold text-gray-500">ครั้ง (เดือนนี้)</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ALL")}
            className="text-left bg-white p-5 rounded-2xl border border-gray-200 hover:border-gray-300 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-500">ขอยืมจากนอกคณะ</span>
              <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center">
                <UserPlus size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-gray-900">{stats.outFaculty}</span>
              <span className="text-xs font-bold text-gray-500">ครั้ง (เดือนนี้)</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("APPROVED")}
            className={`text-left bg-white p-5 rounded-2xl border transition-colors cursor-pointer ${
              activeTab === "APPROVED" ? "border-[#311171]" : "border-gray-200 hover:border-gray-300"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-500">อนุมัติแล้วเดือนนี้</span>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <CheckSquare size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-gray-900">{stats.approved}</span>
              <span className="text-xs font-bold text-gray-500">รายการ</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("REJECTED")}
            className={`text-left bg-white p-5 rounded-2xl border transition-colors cursor-pointer ${
              activeTab === "REJECTED" ? "border-[#311171]" : "border-gray-200 hover:border-gray-300"
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-500">ไม่อนุมัติเดือนนี้</span>
              <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
                <XSquare size={18} />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-gray-900">{stats.rejected}</span>
              <span className="text-xs font-bold text-gray-500">รายการ</span>
            </div>
          </button>
        </div>

        {/* Filter Tabs Bar */}
        <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[#311171]" />
            <span className="text-sm font-black text-gray-900">รายการคำขอใช้รถ</span>
            <span className="px-2 py-0.5 rounded-md bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700">
              {filteredBookings.length} รายการ
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "WAITING_EXEC", label: `รอคณบดีอนุมัติ (${stats.pendingExec})` },
              { id: "APPROVED", label: "อนุมัติแล้ว" },
              { id: "REJECTED", label: "ไม่อนุมัติ" },
              { id: "ALL", label: "ทั้งหมด" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#311171] text-white border-[#311171]"
                    : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bookings List */}
        <div className="space-y-4">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-gray-200">
              <DashboardLoader text="กำลังโหลดข้อมูลคำขอใช้รถ..." />
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 bg-white rounded-2xl border border-gray-200 text-center px-4">
              <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-400 mb-3">
                <CheckCircle2 size={24} />
              </div>
              <h3 className="text-base font-black text-gray-900">ไม่พบรายการคำขอในหมวดหมู่นี้</h3>
              <p className="text-gray-500 mt-1 text-xs font-medium">
                {activeTab === "WAITING_EXEC"
                  ? "ไม่มีคำขอค้างรอคณบดีอนุมัติในขณะนี้"
                  : "สามารถเลือกแท็บอื่นเพื่อดูประวัติคำขอทั้งหมดได้"}
              </p>
            </div>
          ) : (
            filteredBookings.map((booking) => {
              const badge = getStatusBadge(booking.status);
              const isWaitingExec = booking.status === "WAITING_EXEC";

              return (
                <div
                  key={booking.id}
                  className="bg-white rounded-2xl p-6 border border-gray-200 flex flex-col lg:flex-row gap-6 items-start lg:items-center"
                >
                  <div className="flex-1 w-full space-y-4">
                    {/* Card Top Metadata */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${badge.cls}`}>
                          {badge.icon}
                          {badge.label}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-gray-50 border border-gray-200 text-gray-700">
                          รหัสคำขอ: #{booking.id}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-50 border border-purple-200 text-[#311171]">
                          {booking.tripType || "ในจังหวัดพะเยา"}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => window.open(`/executive/approvals/${booking.id}/print`, "_blank")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700 transition-colors cursor-pointer"
                      >
                        <Printer size={13} />
                        ดูใบขออนุญาต A4
                      </button>
                    </div>

                    {/* Objective & Requester */}
                    <div>
                      <h3 className="text-lg font-black text-gray-900 leading-snug">
                        {booking.purpose}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-gray-600 mt-1.5">
                        <span className="text-[#311171]">ผู้ขอ: {booking.requester}</span>
                        <span>สังกัด: {booking.requesterFaculty}</span>
                        {booking.phone && booking.phone !== "-" && (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={12} /> {booking.phone}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 4-Column Structured Detail Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <div className="flex gap-3 items-start">
                        <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                          <Calendar size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-gray-500">กำหนดการเดินทาง</p>
                          <p className="text-xs font-black text-gray-900 mt-0.5">{formatDate(booking.startAt)}</p>
                          <p className="text-[11px] text-gray-600">ถึง {formatDate(booking.endAt)}</p>
                        </div>
                      </div>

                      <div className="flex gap-3 items-start">
                        <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                          <MapPin size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-gray-500">สถานที่ปลายทาง</p>
                          <p className="text-xs font-black text-gray-900 mt-0.5 truncate" title={booking.destination}>
                            {booking.destination}
                          </p>
                          <p className="text-[11px] text-gray-600 flex items-center gap-1 mt-0.5">
                            <Users size={11} /> ผู้โดยสาร {booking.passengers} คน
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-3 items-start">
                        <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                          <Wallet size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-gray-500">แหล่งงบประมาณ</p>
                          <p className="text-xs font-black text-gray-900 mt-0.5">{booking.budgetSource || "งบประมาณคณะ"}</p>
                          <p className="text-[11px] text-gray-600 flex items-center gap-1 mt-0.5">
                            <Navigation size={11} /> {booking.tripType || "ในจังหวัดพะเยา"}
                          </p>
                        </div>
                      </div>

                      <div className="flex gap-3 items-start">
                        <div className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                          <CarFront size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-gray-500">รถและคนขับที่จัดสรร</p>
                          <p className="text-xs font-black text-gray-900 mt-0.5">{booking.assignedVanPlate || "รถตู้ประจำคณะ"}</p>
                          <p className="text-[11px] text-gray-600 mt-0.5 truncate">
                            คนขับ: {booking.assignedDriverName || "พนักงานขับรถประจำคณะ"}
                          </p>
                        </div>
                      </div>
                    </div>

                    {booking.status === "REJECTED" && booking.rejectReason && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                        เหตุผลที่ไม่อนุมัติ: {booking.rejectReason}
                      </div>
                    )}
                  </div>

                  {/* Action Column */}
                  {isWaitingExec && (
                    <div className="w-full lg:w-44 shrink-0 flex flex-row lg:flex-col gap-2.5 border-t lg:border-t-0 lg:border-l border-gray-200 pt-4 lg:pt-0 lg:pl-6">
                      <button
                        type="button"
                        disabled={processingId === booking.id}
                        onClick={() => setApprovingBooking(booking)}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm transition-colors cursor-pointer"
                      >
                        {processingId === booking.id ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <>
                            <Check size={16} />
                            อนุมัติคำขอ
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={processingId === booking.id}
                        onClick={() => setRejectingBooking(booking)}
                        className="flex-1 bg-white hover:bg-rose-50 text-rose-600 disabled:opacity-50 font-black py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-sm transition-colors border border-rose-200 cursor-pointer"
                      >
                        <X size={16} />
                        ไม่อนุมัติ
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Confirm Approve Modal (Flat, No Shadows) */}
      {approvingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50">
          <div className="bg-white rounded-2xl w-full max-w-md border border-gray-200 overflow-hidden">
            <div className="p-5 border-b border-gray-200 bg-gray-50 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 size={20} />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">ยืนยันการอนุมัติคำขอใช้รถ</h3>
                <p className="text-xs font-bold text-gray-500">รหัสคำขอ #{approvingBooking.id}</p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                <p className="font-black text-gray-900 text-sm">{approvingBooking.purpose}</p>
                <p className="text-gray-600 font-bold">ผู้ขอ: {approvingBooking.requester}</p>
                <p className="text-gray-600 font-bold">ปลายทาง: {approvingBooking.destination}</p>
                <p className="text-gray-600 font-bold">วันเวลา: {formatDate(approvingBooking.startAt)} - {formatDate(approvingBooking.endAt)}</p>
              </div>
              <p className="text-gray-500 font-medium">
                เมื่อกดยืนยัน ระบบจะเปลี่ยนสถานะคำขอเป็นอนุมัติและแจ้งเตือนผู้ขอใช้รถและพนักงานขับรถทันที
              </p>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex gap-2.5 justify-end">
              <button
                type="button"
                onClick={() => setApprovingBooking(null)}
                disabled={processingId !== null}
                className="px-4 py-2 rounded-xl font-bold text-xs text-gray-700 bg-white border border-gray-200 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleApproveConfirm}
                disabled={processingId !== null}
                className="px-5 py-2 rounded-xl font-bold text-xs bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {processingId === approvingBooking.id ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Check size={15} />
                )}
                ยืนยันอนุมัติ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal (Flat, No Shadows) */}
      {rejectingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50">
          <div className="bg-white rounded-2xl w-full max-w-md border border-gray-200 overflow-hidden">
            <div className="p-5 border-b border-gray-200 bg-gray-50 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                <XSquare size={20} />
              </div>
              <div>
                <h3 className="text-base font-black text-gray-900">ไม่อนุมัติคำขอใช้รถ</h3>
                <p className="text-xs font-bold text-gray-500">รหัสคำขอ #{rejectingBooking.id}</p>
              </div>
            </div>

            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  ระบุเหตุผลที่ไม่อนุมัติ <span className="text-rose-600">*</span>
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm focus:border-rose-500 outline-none resize-none h-24"
                  placeholder="เช่น รถตู้ไม่ว่าง, อยู่นอกเหนือเขตพื้นที่ให้บริการ, ข้อมูลไม่ครบถ้วน..."
                />
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex gap-2.5 justify-end">
              <button
                type="button"
                onClick={() => {
                  setRejectingBooking(null);
                  setRejectReason("");
                }}
                className="px-4 py-2 rounded-xl font-bold text-xs text-gray-700 bg-white border border-gray-200 hover:bg-gray-100 transition-colors cursor-pointer"
                disabled={processingId !== null}
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleReject}
                disabled={!rejectReason.trim() || processingId !== null}
                className="px-5 py-2 rounded-xl font-bold text-xs bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {processingId === rejectingBooking.id ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <X size={15} />
                )}
                ยืนยันไม่อนุมัติ
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
