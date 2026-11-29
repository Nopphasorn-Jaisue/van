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
  ExternalLink,
  UserCheck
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
        // ถ้ายังไม่ได้ตั้งค่า LIFF ID ให้เปิด Dev Test Mode
        if (!liffId) {
          console.warn("[LIFF] NEXT_PUBLIC_LIFF_ID not set. Running in Preview / Dev Mode.");
          setProfile({
            userId: "U_DEMO_LINE_USER_" + Math.random().toString(36).substring(7),
            displayName: "LINE User (Dev Mode)",
            pictureUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80",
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
    <div className="min-h-screen bg-slate-900 text-white flex flex-col justify-between p-4 sm:p-6 font-sans">
      {/* Top Header */}
      <div className="flex items-center justify-between py-2 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-purple-500/20">
            <Car className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white tracking-wide">UP VAN BOOKING</h1>
            <p className="text-[10px] text-purple-300">ระบบจองรถตู้มหาวิทยาลัยพะเยา</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span className="text-[11px] font-medium text-emerald-300">LINE LIFF</span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col justify-center max-w-md w-full mx-auto my-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-4 text-center py-12">
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin"></div>
              <Car className="w-6 h-6 text-purple-400 absolute inset-0 m-auto" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-white">กำลังตรวจสอบข้อมูล LINE...</h3>
              <p className="text-xs text-slate-400 mt-1">กรุณารอสักครู่ ระบบกำลังเข้าสู่ระบบให้อัตโนมัติ</p>
            </div>
          </div>
        ) : liffError ? (
          <div className="bg-red-950/40 border border-red-800/60 rounded-2xl p-5 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
            <h3 className="font-semibold text-red-200">ไม่สามารถเชื่อมต่อ LINE LIFF ได้</h3>
            <p className="text-xs text-red-300/80 leading-relaxed">{liffError}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-3 px-4 py-2 bg-red-600 hover:bg-red-500 text-xs font-semibold rounded-xl transition"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        ) : isLinked && linkedUser ? (
          /* Case A: Already Linked - Auto Login Success */
          <div className="bg-slate-800/60 backdrop-blur-md border border-slate-700/80 rounded-3xl p-6 text-center space-y-5 shadow-xl">
            <div className="relative w-20 h-20 mx-auto">
              <img
                src={profile?.pictureUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"}
                alt="Profile"
                className="w-20 h-20 rounded-full object-cover border-2 border-emerald-500 shadow-md"
              />
              <div className="absolute -bottom-1 -right-1 bg-emerald-500 rounded-full p-1 border-2 border-slate-900">
                <CheckCircle2 className="w-4 h-4 text-white" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 text-purple-300 text-xs font-medium border border-purple-500/20">
                <ShieldCheck className="w-3.5 h-3.5" />
                บทบาท: {linkedUser.role}
              </div>
              <h2 className="text-xl font-bold text-white pt-2">ยินดีต้อนรับ, {linkedUser.name}</h2>
              <p className="text-xs text-slate-400">{linkedUser.facultyName || "มหาวิทยาลัยพะเยา"}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-800/40 text-emerald-300 text-xs flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>เข้าสู่ระบบสำเร็จ กำลังพาคุณไปยังหน้าหลัก...</span>
            </div>

            <button
              onClick={() => navigateAfterLogin(linkedUser.role)}
              className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-semibold text-sm rounded-2xl shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 transition"
            >
              <span>เข้าสู่หน้าหลักทันที</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* Case B: Not Linked Yet - Show Account Linking Form */
          <div className="bg-slate-800/70 backdrop-blur-md border border-slate-700/80 rounded-3xl p-6 space-y-5 shadow-2xl">
            {/* Header info */}
            <div className="flex items-center gap-3 pb-4 border-b border-slate-700/60">
              <img
                src={profile?.pictureUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80"}
                alt="Profile"
                className="w-12 h-12 rounded-full object-cover border border-purple-400"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] text-slate-400">บัญชี LINE ที่ใช้งาน</p>
                <h4 className="text-sm font-bold text-white truncate">{profile?.displayName || "LINE User"}</h4>
              </div>
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                <LinkIcon className="w-5 h-5" />
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">ผูกบัญชีกับมหาวิทยาลัยพะเยา</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                กรอกอีเมลมหาวิทยาลัยพะเยาของคุณ เพื่อเชื่อมต่อบัญชีเข้ากับ LINE ครั้งเดียว จากนั้นคุณจะสามารถเปิดใช้งานและรับการแจ้งเตือนผ่าน LINE ได้ทันที
              </p>
            </div>

            {linkError && (
              <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-800/50 text-red-300 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{linkError}</span>
              </div>
            )}

            <form onSubmit={handleLinkAccount} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  อีเมลมหาวิทยาลัย (@up.ac.th หรืออีเมลที่ลงทะเบียนไว้)
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="เช่น 66012555@up.ac.th หรือ sakranan0863@gmail.com"
                    className="w-full px-4 py-3 bg-slate-900/80 border border-slate-700 rounded-2xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              {/* Quick suggestion tags from DB */}
              <div className="space-y-1.5">
                <p className="text-[10px] text-slate-400">ตัวอย่างบัญชีในระบบที่สามารถทดสอบผูกได้:</p>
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
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/60 transition"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isPending || !emailInput.trim()}
                className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 text-white font-semibold text-sm rounded-2xl shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 transition"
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
      </div>

      {/* Bottom Footer */}
      <div className="text-center py-2 text-[11px] text-slate-500 border-t border-slate-800">
        มหาวิทยาลัยพะเยา • University of Phayao Van System
      </div>
    </div>
  );
}

export default function LiffPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3 text-white">
            <div className="w-10 h-10 border-4 border-purple-500/30 border-t-purple-500 rounded-full animate-spin"></div>
            <p className="text-xs text-slate-400">กำลังโหลดระบบ LINE LIFF...</p>
          </div>
        </div>
      }
    >
      <LiffContent />
    </Suspense>
  );
}
