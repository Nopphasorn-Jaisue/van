"use client";

import { useEffect, useState, useTransition, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { verifyLineSession, linkLineAccount } from "@/app/actions/line-auth";
import { 
  Car, 
  CheckCircle2, 
  Link as LinkIcon, 
  AlertCircle, 
  Loader2, 
  ShieldCheck, 
  ArrowRight, 
  UserCheck,
  User,
  Sparkles
} from "lucide-react";

interface LineProfile {
  userId: string;
  displayName: string;
  pictureUrl?: string;
  statusMessage?: string;
}

function LiffContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect") || "";

  const [isLoading, setIsLoading] = useState(true);
  const [liffError, setLiffError] = useState<string | null>(null);
  const [profile, setProfile] = useState<LineProfile | null>(null);
  const [isLinked, setIsLinked] = useState<boolean | null>(null);
  const [linkedUser, setLinkedUser] = useState<any>(null);
  const [emailInput, setEmailInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const liffId = process.env.NEXT_PUBLIC_LIFF_ID;

  useEffect(() => {
    async function initLiff() {
      try {
        // หากยังไม่มี LIFF ID หรือเปิดผ่าน Browser ปกติ
        if (!liffId) {
          console.warn("[LIFF] NEXT_PUBLIC_LIFF_ID not set. Running in Preview / Dev Mode.");
          setProfile({
            userId: "U_DEMO_LINE_USER_" + Math.random().toString(36).substring(7),
            displayName: "บัญชี LINE ผู้ใช้งาน",
            pictureUrl: undefined, // ไม่ใช้รูปบุคคล AI ใช้ไอคอนระบบแทน
          });
          setIsLoading(false);
          return;
        }

        const liff = (await import("@line/liff")).default;
        await liff.init({ liffId });

        if (!liff.isLoggedIn()) {
          liff.login();
          return;
        }

        const lineProfile = await liff.getProfile();
        setProfile({
          userId: lineProfile.userId,
          displayName: lineProfile.displayName,
          pictureUrl: lineProfile.pictureUrl,
          statusMessage: lineProfile.statusMessage,
        });

        // ตรวจสอบว่าเคยผูกบัญชีหรือยัง
        const res = await verifyLineSession(lineProfile.userId);
        if (res.success && res.linked && res.user) {
          setIsLinked(true);
          setLinkedUser(res.user);
          const targetRole = res.user.role;
          // Auto Redirect หลังจาก 1.5 วินาที
          setTimeout(() => {
            navigateAfterLogin(targetRole);
          }, 1500);
        } else {
          setIsLinked(false);
        }
      } catch (err: any) {
        console.error("[LIFF] Init Error:", err);
        setLiffError(err?.message || "ไม่สามารถเชื่อมต่อกับระบบ LINE LIFF ได้");
      } finally {
        setIsLoading(false);
      }
    }

    initLiff();
  }, [liffId]);

  const navigateAfterLogin = (role: string) => {
    if (redirectTarget) {
      router.push(redirectTarget);
      return;
    }

    switch (role) {
      case "USER":
        router.push("/user/calendar");
        break;
      case "DRIVER":
        router.push("/driver/dashboard");
        break;
      case "EXECUTIVE":
        router.push("/executive/dashboard");
        break;
      case "FACULTY_ADMIN":
        router.push("/faculty-admin/dashboard");
        break;
      case "SUPER_ADMIN":
        router.push("/super-admin/dashboard");
        break;
      default:
        router.push("/");
    }
  };

  const handleLinkAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.userId || !emailInput.trim()) return;

    setLinkError(null);
    startTransition(async () => {
      try {
        const res = await linkLineAccount({
          lineUserId: profile.userId,
          email: emailInput.trim(),
          lineDisplayName: profile.displayName,
        });

        if (res.success && res.linked && res.user) {
          setIsLinked(true);
          setLinkedUser(res.user);
          const targetRole = res.user.role;
          setTimeout(() => {
            navigateAfterLogin(targetRole);
          }, 1500);
        } else {
          setLinkError(res.error || "ไม่สามารถผูกบัญชีได้");
        }
      } catch (err: any) {
        setLinkError(err?.message || "เกิดข้อผิดพลาดในการเชื่อมต่อ");
      }
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#F7F3FF] via-[#FCFAFF] to-white text-slate-800 flex flex-col justify-between p-4 sm:p-6 font-sans relative overflow-hidden">
      {/* Decorative background glows */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-purple-300/25 rounded-full blur-3xl pointer-events-none -mr-24 -mt-24"></div>
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-indigo-200/20 rounded-full blur-3xl pointer-events-none -ml-24 -mb-24"></div>

      {/* Top Header Navbar */}
      <header className="relative z-10 flex items-center justify-between py-3 px-4 rounded-2xl bg-white/90 backdrop-blur-md border border-purple-100/90 shadow-sm shadow-purple-900/5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-700 to-indigo-600 flex items-center justify-center shadow-md shadow-purple-600/20">
            <Car className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 tracking-wide flex items-center gap-1.5">
              <span>UP VAN BOOKING</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-purple-100 text-purple-700 font-semibold">LINE</span>
            </h1>
            <p className="text-[11px] font-medium text-purple-700">ระบบจองรถตู้ • มหาวิทยาลัยพะเยา</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-[11px] font-semibold text-emerald-700">LINE LIFF</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 flex flex-col justify-center max-w-md w-full mx-auto my-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-4 text-center py-12">
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-4 border-purple-200 border-t-purple-600 animate-spin"></div>
              <Car className="w-6 h-6 text-purple-600 absolute inset-0 m-auto" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-slate-800">กำลังตรวจสอบข้อมูล LINE...</h3>
              <p className="text-xs text-slate-500 mt-1">กรุณารอสักครู่ ระบบกำลังเข้าสู่ระบบให้อัตโนมัติ</p>
            </div>
          </div>
        ) : liffError ? (
          <div className="bg-red-50 border border-red-200 rounded-3xl p-6 text-center space-y-3 shadow-lg shadow-red-500/5">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <h3 className="font-semibold text-red-800">ไม่สามารถเชื่อมต่อ LINE LIFF ได้</h3>
            <p className="text-xs text-red-600/90 leading-relaxed">{liffError}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-3 px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl transition shadow-md shadow-red-500/20"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : isLinked && linkedUser ? (
          /* Case A: Already Linked - Auto Login Success */
          <div className="bg-white/95 backdrop-blur-md border border-purple-100 rounded-3xl p-6 sm:p-7 text-center space-y-5 shadow-xl shadow-purple-900/5">
            {/* Avatar & Icon */}
            <div className="relative w-20 h-20 mx-auto">
              {profile?.pictureUrl ? (
                <img
                  src={profile.pictureUrl}
                  alt="Profile"
                  className="w-20 h-20 rounded-full object-cover border-2 border-purple-300 shadow-md"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-purple-700 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-purple-500/20">
                  <User className="w-10 h-10 text-white" />
                </div>
              )}
              <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-1.5 border-2 border-white shadow-sm">
                <CheckCircle2 className="w-4 h-4 text-white" />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100/80 text-purple-800 text-xs font-semibold border border-purple-200">
                <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                บทบาท: {linkedUser.role}
              </div>
              <h2 className="text-xl font-bold text-slate-900 pt-1">ยินดีต้อนรับ, {linkedUser.name}</h2>
              <p className="text-xs text-slate-500">{linkedUser.facultyName || "มหาวิทยาลัยพะเยา"}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
              <span className="font-medium">เข้าสู่ระบบสำเร็จ กำลังพาคุณไปยังหน้าหลัก...</span>
            </div>

            <button
              onClick={() => navigateAfterLogin(linkedUser.role)}
              className="w-full py-3.5 bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-800 hover:to-indigo-700 text-white font-semibold text-sm rounded-2xl shadow-lg shadow-purple-600/25 flex items-center justify-center gap-2 transition active:scale-[0.99]"
            >
              <span>เข้าสู่หน้าหลักทันที</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* Case B: Not Linked Yet - Show Account Linking Form */
          <div className="bg-white/95 backdrop-blur-md border border-purple-100 rounded-3xl p-6 sm:p-7 space-y-5 shadow-xl shadow-purple-900/5">
            {/* Header Profile Info - Clean & Professional without AI person face */}
            <div className="flex items-center gap-3.5 pb-4 border-b border-purple-100/80">
              {profile?.pictureUrl ? (
                <img
                  src={profile.pictureUrl}
                  alt="Profile"
                  className="w-12 h-12 rounded-full object-cover border-2 border-purple-200 shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-purple-500/20">
                  <User className="w-6 h-6 text-white" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium text-slate-400">บัญชี LINE ที่ใช้งาน</p>
                <h4 className="text-sm font-bold text-slate-800 truncate">{profile?.displayName || "LINE Account"}</h4>
              </div>
              <div className="p-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-100">
                <LinkIcon className="w-4 h-4" />
              </div>
            </div>

            {/* Title Section */}
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <span>ผูกบัญชีกับมหาวิทยาลัยพะเยา</span>
                <Sparkles className="w-4 h-4 text-purple-600" />
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                กรอกอีเมลมหาวิทยาลัยพะเยาของคุณ เพื่อเชื่อมต่อบัญชีเข้ากับ LINE เพียงครั้งเดียว เพื่อเปิดใช้งานและรับการแจ้งเตือนอัตโนมัติ
              </p>
            </div>

            {linkError && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{linkError}</span>
              </div>
            )}

            <form onSubmit={handleLinkAccount} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  อีเมลมหาวิทยาลัย (@up.ac.th หรืออีเมลที่ลงทะเบียนไว้)
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="เช่น 66012555@up.ac.th หรือชื่อของคุณ@up.ac.th"
                    className="w-full px-4 py-3 bg-purple-50/30 border border-purple-200/80 rounded-2xl text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition"
                  />
                </div>
              </div>

              {/* Quick suggestion tags from DB */}
              <div className="space-y-2">
                <p className="text-[11px] font-medium text-slate-500">เลือกตัวอย่างบัญชีเพื่อทดสอบผูก:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "👤 บุคลากร (66024648@up.ac.th)", email: "66024648@up.ac.th" },
                    { label: "🚗 พนักงานขับรถ (66012555@up.ac.th)", email: "66012555@up.ac.th" },
                    { label: "🛠️ แอดมินคณะ (sakranan0863@gmail.com)", email: "sakranan0863@gmail.com" },
                    { label: "👔 คณบดี (nopphasorn1907@gmail.com)", email: "nopphasorn1907@gmail.com" },
                  ].map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setEmailInput(item.email)}
                      className="text-[11px] font-medium px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200/70 transition"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending || !emailInput.trim()}
                className="w-full py-3.5 bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-800 hover:to-indigo-700 disabled:opacity-50 text-white font-semibold text-sm rounded-2xl shadow-lg shadow-purple-600/25 flex items-center justify-center gap-2 transition active:scale-[0.99]"
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังผูกบัญชี...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>ยืนยันการผูกบัญชี LINE</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Bottom Footer */}
      <footer className="relative z-10 text-center py-2.5 text-[11px] text-purple-900/50 font-medium border-t border-purple-100/70">
        มหาวิทยาลัยพะเยา • University of Phayao Van System
      </footer>
    </div>
  );
}

export default function LiffPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-b from-[#F7F3FF] via-[#FCFAFF] to-white flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3 text-slate-800">
            <div className="w-10 h-10 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin"></div>
            <p className="text-xs text-purple-700 font-medium">กำลังโหลดระบบ LINE LIFF...</p>
          </div>
        </div>
      }
    >
      <LiffContent />
    </Suspense>
  );
}
