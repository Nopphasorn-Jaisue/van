"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import DashboardLoader from "@/components/DashboardLoader";
import {
  User,
  Mail,
  Building2,
  ShieldCheck,
  CheckSquare,
  BarChart3,
  FileText,
  ChevronRight
} from "lucide-react";
import { getAuthUser } from "@/app/actions/auth";

interface ProfileUser {
  name: string;
  email: string;
  faculty: string;
  role: string;
}

export default function ExecutiveProfilePage() {
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let hydrated = false;
    try {
      const cached = sessionStorage.getItem("cached_auth_user");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.name || parsed.email) {
          setUser({
            name: parsed.name || "ผู้บริหารคณะ",
            email: parsed.email || "-",
            faculty: parsed.facultyName || "คณะเทคโนโลยีสารสนเทศและการสื่อสาร",
            role: "คณบดี / ผู้บริหารคณะ (Executive)",
          });
          setIsLoading(false);
          hydrated = true;
        }
      }
    } catch {}

    const fetchUser = async () => {
      try {
        const dbUser = await getAuthUser();

        if (dbUser) {
          setUser({
            name: dbUser.name || "ไม่มีชื่อ",
            email: dbUser.email || "ไม่มีอีเมล",
            faculty: dbUser.faculty?.nameTh || "ไม่ระบุคณะ",
            role: dbUser.role === "EXECUTIVE" ? "คณบดี / ผู้บริหารคณะ (Executive)" : dbUser.role,
          });
        } else if (!hydrated) {
          setUser({
            name: "รศ.ดร. ฐิติรัตน์ เชี่ยวสุวรรณ",
            email: "thitirat.ch@up.ac.th",
            faculty: "คณะเทคโนโลยีสารสนเทศและการสื่อสาร",
            role: "คณบดี / ผู้บริหารคณะ (Executive)",
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchUser();
  }, []);

  if (isLoading || !user) {
    return (
      <AppShell>
        <div className="max-w-[1000px] w-full mx-auto bg-white border border-gray-200 rounded-2xl">
          <DashboardLoader text="กำลังโหลดข้อมูลบัญชีผู้ใช้..." />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-[1000px] w-full mx-auto space-y-6 pb-16">
        {/* Flat Page Header */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-[#311171] shrink-0">
            <User size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-purple-50 border border-purple-200 text-[#311171] text-xs font-bold">
                ข้อมูลบัญชีผู้บริหาร
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                เชื่อมต่อ Microsoft 365
              </span>
            </div>
            <h1 className="text-2xl font-black text-gray-900 mt-1">บัญชีผู้ใช้และขอบเขตอำนาจอนุมัติ</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              รายละเอียดข้อมูลผู้บริหาร สังกัดคณะ และสิทธิ์การพิจารณาอนุมัติคำขอใช้รถตู้ราชการ
            </p>
          </div>
        </div>

        {/* Account Details Grid (Flat White Card, Crisp Borders, Icon-Only) */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100">
            <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#311171]" />
              ข้อมูลประจำตัวผู้บริหาร
            </h2>
            <span className="text-xs font-bold text-gray-400">ซิงค์ข้อมูลจากระบบมหาวิทยาลัย</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                <User size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-500">ชื่อ - นามสกุล</p>
                <p className="text-sm font-black text-gray-900 mt-0.5 truncate">{user.name}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                <Mail size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-500">อีเมลมหาวิทยาลัย (UP Mail)</p>
                <p className="text-sm font-black text-gray-900 mt-0.5 truncate">{user.email}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                <Building2 size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-500">หน่วยงาน / คณะต้นสังกัด</p>
                <p className="text-sm font-black text-[#311171] mt-0.5 truncate">{user.faculty}</p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-emerald-700 shrink-0">
                <ShieldCheck size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-500">ระดับสิทธิ์ในระบบ</p>
                <p className="text-sm font-black text-gray-900 mt-0.5 truncate">{user.role}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Executive Duties & Quick Access (Flat White Card) */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
          <div className="pb-3 border-b border-gray-100">
            <h2 className="text-base font-black text-gray-900 flex items-center gap-2">
              <FileText size={18} className="text-[#311171]" />
              ขอบเขตอำนาจหน้าที่และเมนูสำหรับคณบดี
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Link
              href="/executive/dashboard"
              className="p-4 rounded-xl bg-gray-50 hover:bg-purple-50/50 border border-gray-200 hover:border-[#311171] flex items-center justify-between gap-4 transition-colors"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                  <CheckSquare size={18} />
                </div>
                <div>
                  <p className="text-sm font-black text-gray-900">พิจารณาอนุมัติคำขอใช้รถตู้</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    อนุมัติหรือปฏิเสธคำขอเดินทางราชการและคำขอที่ผ่านการกลั่นกรองจากแอดมินคณะ
                  </p>
                </div>
              </div>
              <ChevronRight size={18} className="text-gray-400 shrink-0" />
            </Link>

            <Link
              href="/executive/reports"
              className="p-4 rounded-xl bg-gray-50 hover:bg-purple-50/50 border border-gray-200 hover:border-[#311171] flex items-center justify-between gap-4 transition-colors"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-[#311171] shrink-0">
                  <BarChart3 size={18} />
                </div>
                <div>
                  <p className="text-sm font-black text-gray-900">รายงานสถิติการใช้รถประจำเดือน</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    ติดตามระยะทางสะสม ความถี่การเดินทาง และพิมพ์รายงานสรุปประจำเดือน
                  </p>
                </div>
              </div>
              <ChevronRight size={18} className="text-gray-400 shrink-0" />
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
