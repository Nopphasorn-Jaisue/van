"use client";

import React, { useState, useEffect } from "react";
import AppShell from "@/components/AppShell";
import DashboardLoader from "@/components/DashboardLoader";
import { getExecutiveReportData } from "@/app/actions/executive";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Route,
  Gauge,
  Users,
  ChevronLeft,
  ChevronRight,
  Printer,
  Navigation,
  MapPin,
  Map,
  LayoutList,
  Search
} from "lucide-react";

interface ReportData {
  kpis: {
    totalTrips: number;
    totalDistance: number;
    avgDistance: number | string;
    uniqueRequesters: number;
    totalPassengers: number;
  };
  longestTrip: { id: string; destination: string; distance: number; date: string } | null;
  shortestTrip: { id: string; destination: string; distance: number; date: string } | null;
  distanceBreakdown: { short: number; medium: number; long: number };
  topTraveler: { name: string; count: number };
  topDestination: { name: string; count: number };
  tableRows: {
    id: string;
    date: string;
    requesterName: string;
    destination: string;
    objective: string;
    driverName: string;
    distance: number;
  }[];
}

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

export default function ExecutiveReportsPage() {
  const [selectedMonth, setSelectedMonth] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  const [facultyName, setFacultyName] = useState("คณะเทคโนโลยีสารสนเทศและการสื่อสาร");
  const [data, setData] = useState<ReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tableSearch, setTableSearch] = useState("");

  useEffect(() => {
    setSelectedMonth(THAI_MONTHS[new Date().getMonth()]);
    setSelectedYear((new Date().getFullYear() + 543).toString());
  }, []);

  useEffect(() => {
    if (!selectedMonth || !selectedYear) return;
    const cacheKey = `cached_exec_report_${selectedMonth}_${selectedYear}`;
    let hydrated = false;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.data) {
          setData(parsed.data);
          if (parsed.facultyName) setFacultyName(parsed.facultyName);
          setIsLoading(false);
          hydrated = true;
        }
      }
    } catch {}

    async function loadData() {
      if (!hydrated) setIsLoading(true);
      try {
        const res = await getExecutiveReportData(selectedMonth, selectedYear);
        if (res.success && res.data) {
          setData(res.data);
          if (res.facultyName) setFacultyName(res.facultyName);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ data: res.data, facultyName: res.facultyName }));
          } catch {}
        } else {
          console.error("Failed to load report", res.error);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [selectedMonth, selectedYear]);

  const handlePrint = () => {
    window.print();
  };

  const handlePrevMonth = () => {
    let mIdx = THAI_MONTHS.indexOf(selectedMonth);
    let y = parseInt(selectedYear, 10);
    if (mIdx === 0) {
      mIdx = 11;
      y -= 1;
    } else {
      mIdx -= 1;
    }
    setSelectedMonth(THAI_MONTHS[mIdx]);
    setSelectedYear(y.toString());
  };

  const handleNextMonth = () => {
    let mIdx = THAI_MONTHS.indexOf(selectedMonth);
    let y = parseInt(selectedYear, 10);
    if (mIdx === 11) {
      mIdx = 0;
      y += 1;
    } else {
      mIdx += 1;
    }
    setSelectedMonth(THAI_MONTHS[mIdx]);
    setSelectedYear(y.toString());
  };

  const totalBreakdown =
    (data?.distanceBreakdown.short || 0) +
    (data?.distanceBreakdown.medium || 0) +
    (data?.distanceBreakdown.long || 0);
  const getPct = (val: number) => (totalBreakdown === 0 ? 0 : Math.round((val / totalBreakdown) * 100));

  const filteredRows = (data?.tableRows || []).filter((r) => {
    if (!tableSearch.trim()) return true;
    const q = tableSearch.toLowerCase();
    return (
      r.id.toLowerCase().includes(q) ||
      r.requesterName.toLowerCase().includes(q) ||
      r.destination.toLowerCase().includes(q) ||
      (r.objective || "").toLowerCase().includes(q) ||
      (r.driverName || "").toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="max-w-[1400px] w-full mx-auto space-y-6 pb-16 print:max-w-none print:m-0 print:p-0">
        {/* Flat Header Card (No Gradient, No Shadow, Unified Background) */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-[#311171] shrink-0">
              <BarChart3 size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-[#311171] text-xs font-bold">
                  รายงานเชิงบริหาร
                </span>
                <span className="text-xs font-bold text-gray-500">{facultyName}</span>
              </div>
              <h1 className="text-2xl font-black text-gray-900 mt-1">
                รายงานการใช้รถตู้ประจำเดือน {selectedMonth} {selectedYear}
              </h1>
              <p className="text-sm text-gray-500 mt-0.5">
                สรุปสถิติภารกิจการเดินทาง ระยะทางสะสม และจุดหมายปลายทางของบุคลากรในคณะ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 px-3 py-2 rounded-xl">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <div className="flex items-center gap-2 font-black text-xs text-gray-900 min-w-[125px] justify-center">
                <CalendarDays size={15} className="text-[#311171]" />
                <span>
                  {selectedMonth} {selectedYear}
                </span>
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-700 transition-colors cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center justify-center gap-2 bg-[#311171] hover:bg-[#240c55] text-white font-bold text-xs py-3 px-4 rounded-xl transition-colors cursor-pointer"
            >
              <Printer size={15} />
              พิมพ์รายงาน
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="bg-white border border-gray-200 rounded-2xl">
            <DashboardLoader text="กำลังโหลดข้อมูลรายงานประจำเดือน..." />
          </div>
        ) : (
          <div className="space-y-6">
            {/* 4 Flat KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs font-bold text-gray-500">ภารกิจที่อนุมัติเดินทาง</span>
                  <div className="w-9 h-9 rounded-lg bg-purple-50 border border-purple-200 text-[#311171] flex items-center justify-center">
                    <CheckCircle2 size={18} />
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-gray-900">{data?.kpis.totalTrips || 0}</span>
                    <span className="text-xs font-bold text-gray-500">เที่ยว</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">ในรอบเดือน {selectedMonth}</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs font-bold text-gray-500">ระยะทางรวมทั้งหมด</span>
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center">
                    <Route size={18} />
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-gray-900">
                      {data?.kpis.totalDistance.toLocaleString() || 0}
                    </span>
                    <span className="text-xs font-bold text-gray-500">กิโลเมตร</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">คำนวณจากบันทึกเลขไมล์จริง</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs font-bold text-gray-500">ระยะทางเฉลี่ยต่อทริป</span>
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                    <Gauge size={18} />
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-gray-900">{data?.kpis.avgDistance || 0}</span>
                    <span className="text-xs font-bold text-gray-500">กม./เที่ยว</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">ค่าเฉลี่ยต่อรอบภารกิจ</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs font-bold text-gray-500">บุคลากรที่ขอใช้รถ</span>
                  <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
                    <Users size={18} />
                  </div>
                </div>
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-gray-900">{data?.kpis.uniqueRequesters || 0}</span>
                    <span className="text-xs font-bold text-gray-500">คน</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    ผู้โดยสารสะสม {data?.kpis.totalPassengers || 0} คน-ครั้ง
                  </p>
                </div>
              </div>
            </div>

            {/* 4-Card Analytical Highlights (Same White Flat Background, No Gradients, Icon-Only) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Highlight 1: Longest Trip */}
              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-gray-500">ทริปที่เดินทางไกลที่สุด</span>
                  <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-200 text-[#311171] flex items-center justify-center">
                    <Navigation size={16} />
                  </div>
                </div>
                {data?.longestTrip ? (
                  <div>
                    <p className="text-base font-black text-gray-900 truncate" title={data.longestTrip.destination}>
                      {data.longestTrip.destination}
                    </p>
                    <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-gray-100">
                      <span className="text-xs text-gray-500">
                        {new Date(data.longestTrip.date).toLocaleDateString("th-TH", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                      <span className="text-sm font-black text-[#311171]">
                        {data.longestTrip.distance.toLocaleString()} กม.
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs font-bold text-gray-400 py-3">ไม่มีข้อมูลในเดือนนี้</p>
                )}
              </div>

              {/* Highlight 2: Shortest Trip */}
              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-gray-500">ทริปที่เดินทางใกล้ที่สุด</span>
                  <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-200 text-emerald-700 flex items-center justify-center">
                    <MapPin size={16} />
                  </div>
                </div>
                {data?.shortestTrip ? (
                  <div>
                    <p className="text-base font-black text-gray-900 truncate" title={data.shortestTrip.destination}>
                      {data.shortestTrip.destination}
                    </p>
                    <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-gray-100">
                      <span className="text-xs text-gray-500">
                        {new Date(data.shortestTrip.date).toLocaleDateString("th-TH", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                      <span className="text-sm font-black text-emerald-700">
                        {data.shortestTrip.distance.toLocaleString()} กม.
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs font-bold text-gray-400 py-3">ไม่มีข้อมูลในเดือนนี้</p>
                )}
              </div>

              {/* Highlight 3: Top Traveler */}
              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-gray-500">บุคลากรที่ขอใช้รถสูงสุด</span>
                  <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-200 text-blue-700 flex items-center justify-center">
                    <Users size={16} />
                  </div>
                </div>
                {data?.topTraveler.count ? (
                  <div>
                    <p className="text-base font-black text-gray-900 truncate" title={data.topTraveler.name}>
                      {data.topTraveler.name}
                    </p>
                    <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-gray-100">
                      <span className="text-xs text-gray-500">ความถี่การใช้รถ</span>
                      <span className="text-sm font-black text-blue-700">{data.topTraveler.count} ครั้ง</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs font-bold text-gray-400 py-3">ไม่มีข้อมูลในเดือนนี้</p>
                )}
              </div>

              {/* Highlight 4: Top Destination */}
              <div className="bg-white rounded-2xl p-5 border border-gray-200 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-gray-500">จุดหมายปลายทางยอดนิยม</span>
                  <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-200 text-amber-700 flex items-center justify-center">
                    <Map size={16} />
                  </div>
                </div>
                {data?.topDestination.count ? (
                  <div>
                    <p className="text-base font-black text-gray-900 truncate" title={data.topDestination.name}>
                      {data.topDestination.name}
                    </p>
                    <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-gray-100">
                      <span className="text-xs text-gray-500">จำนวนเที่ยวเดินทาง</span>
                      <span className="text-sm font-black text-amber-700">{data.topDestination.count} เที่ยว</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs font-bold text-gray-400 py-3">ไม่มีข้อมูลในเดือนนี้</p>
                )}
              </div>
            </div>

            {/* Distance Range Breakdown (Flat Card) */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200">
              <div className="flex items-center gap-2 mb-5">
                <Route size={18} className="text-[#311171]" />
                <h3 className="text-sm font-black text-gray-900">
                  สัดส่วนระยะทางของภารกิจ (Distance Range Breakdown)
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-gray-700">ระยะใกล้ (&lt; 50 กม.)</span>
                    <span className="text-[#311171]">
                      {data?.distanceBreakdown.short || 0} ทริป ({getPct(data?.distanceBreakdown.short || 0)}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#311171] rounded-full"
                      style={{ width: `${getPct(data?.distanceBreakdown.short || 0)}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-gray-700">ระยะปานกลาง (50 - 200 กม.)</span>
                    <span className="text-amber-700">
                      {data?.distanceBreakdown.medium || 0} ทริป ({getPct(data?.distanceBreakdown.medium || 0)}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{ width: `${getPct(data?.distanceBreakdown.medium || 0)}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-gray-700">ระยะไกล (&gt; 200 กม.)</span>
                    <span className="text-rose-700">
                      {data?.distanceBreakdown.long || 0} ทริป ({getPct(data?.distanceBreakdown.long || 0)}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-600 rounded-full"
                      style={{ width: `${getPct(data?.distanceBreakdown.long || 0)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Monthly Trips Table (Flat Card) */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="p-5 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                    <LayoutList size={18} className="text-[#311171]" />
                    ตารางบันทึกการเดินทางประจำเดือน {selectedMonth} {selectedYear}
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    รายการเดินทางที่ได้รับอนุมัติทั้งหมด ({filteredRows.length} รายการ)
                  </p>
                </div>

                <div className="relative w-full sm:w-64 print:hidden">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="ค้นหาในตาราง..."
                    className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:outline-none focus:border-[#311171]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-gray-600 text-xs font-bold border-b border-gray-200">
                      <th className="py-3.5 px-5">รหัสคำขอ</th>
                      <th className="py-3.5 px-5">วันที่เดินทาง</th>
                      <th className="py-3.5 px-5">ผู้ขอใช้รถ</th>
                      <th className="py-3.5 px-5">จุดหมายปลายทาง</th>
                      <th className="py-3.5 px-5 max-w-[220px]">วัตถุประสงค์</th>
                      <th className="py-3.5 px-5">พนักงานขับรถ</th>
                      <th className="py-3.5 px-5 text-right">ระยะทาง</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 text-gray-800 text-xs">
                    {filteredRows.map((row) => (
                      <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-3.5 px-5 font-bold text-[#311171]">#{row.id}</td>
                        <td className="py-3.5 px-5 font-medium">
                          {new Date(row.date).toLocaleDateString("th-TH", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td className="py-3.5 px-5 font-bold text-gray-900">{row.requesterName}</td>
                        <td className="py-3.5 px-5 font-medium">{row.destination}</td>
                        <td className="py-3.5 px-5 max-w-[220px] truncate text-gray-600" title={row.objective}>
                          {row.objective || "-"}
                        </td>
                        <td className="py-3.5 px-5 font-medium">{row.driverName}</td>
                        <td className="py-3.5 px-5 text-right font-black text-gray-900">
                          {row.distance.toLocaleString()} กม.
                        </td>
                      </tr>
                    ))}
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-gray-400 font-bold">
                          ไม่มีข้อมูลการเดินทางในเดือนนี้
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
