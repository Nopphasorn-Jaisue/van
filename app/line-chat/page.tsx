"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  Car,
  Send,
  Search,
  User,
  CheckCircle2,
  MessageSquare,
  Sparkles,
  ExternalLink,
  Bell,
  Clock,
  ShieldCheck,
  Loader2,
  ArrowLeft,
  CheckCheck,
} from "lucide-react";

interface ChatUser {
  id: number;
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  lineUserId?: string | null;
  facultyName: string;
}

interface FlexPreviewData {
  headerColor: string;
  title: string;
  subtitle: string;
  rows: { label: string; value: string }[];
  buttonLabel: string;
}

interface ChatMessage {
  id: string;
  sender: "bot" | "user";
  type: "text" | "flex";
  text: string;
  flexPreview?: FlexPreviewData | null;
  timestamp: string;
  deliveryStatus?: string;
}

const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  USER: { label: "บุคลากร", color: "bg-purple-100 text-purple-700 border-purple-200" },
  DRIVER: { label: "พนักงานขับรถ", color: "bg-blue-100 text-blue-700 border-blue-200" },
  FACULTY_ADMIN: { label: "แอดมินคณะ", color: "bg-amber-100 text-amber-700 border-amber-200" },
  EXECUTIVE: { label: "ผู้บริหาร/คณบดี", color: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  SUPER_ADMIN: { label: "ผู้ดูแลระบบ", color: "bg-rose-100 text-rose-700 border-rose-200" },
};

export default function LineChatPage() {
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [chatHistory, setChatHistory] = useState<Record<number, ChatMessage[]>>({});
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    async function loadUsers() {
      try {
        const res = await fetch("/api/line/chat");
        const data = await res.json();
        if (data.success && Array.isArray(data.users)) {
          setUsers(data.users);
          if (data.users.length > 0) {
            const firstUser = data.users[0];
            setSelectedUser(firstUser);
            setChatHistory({
              [firstUser.id]: [
                {
                  id: "welcome-1",
                  sender: "bot",
                  type: "text",
                  text: `ยินดีต้อนรับสู่ระบบแชท LINE Official Account (@050zdrgc) ของมหาวิทยาลัยพะเยาครับ\nคุณสามารถพิมพ์ข้อความหรือกดปุ่มส่งการ์ดแจ้งเตือน (Flex Message) ด้านล่างเพื่อทดสอบส่งไปยังคุณ ${firstUser.name} ได้ทันที`,
                  timestamp: new Date().toISOString(),
                  deliveryStatus: "ข้อความระบบ",
                },
              ],
            });
          }
        }
      } catch (err) {
        console.error("Failed to load LINE chat users:", err);
      } finally {
        setLoadingUsers(false);
      }
    }
    loadUsers();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, selectedUser]);

  const handleSelectUser = (user: ChatUser) => {
    setSelectedUser(user);
    setChatHistory((prev) => {
      if (prev[user.id]) return prev;
      return {
        ...prev,
        [user.id]: [
          {
            id: `welcome-${user.id}`,
            sender: "bot",
            type: "text",
            text: `เริ่มการสนทนากับคุณ ${user.name} (${ROLE_LABELS[user.role]?.label || user.role})\nสถานะการเชื่อมต่อ LINE: ${
              user.lineUserId ? "เชื่อมต่อแล้ว ✅" : "ยังไม่ผูก LINE (โหมดทดสอบแชท)"
            }`,
            timestamp: new Date().toISOString(),
            deliveryStatus: "ข้อความระบบ",
          },
        ],
      };
    });
  };

  const sendMessage = async (
    messageType: "text" | "flex_new" | "flex_exec" | "flex_approved" | "flex_driver" | "flex_rejected",
    customText?: string
  ) => {
    if (!selectedUser || sending) return;
    if (messageType === "text" && !String(customText || inputText).trim()) return;

    setSending(true);
    try {
      const res = await fetch("/api/line/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUser.id,
          messageType,
          text: customText || inputText,
        }),
      });
      const data = await res.json();
      if (data.success && data.message) {
        setChatHistory((prev) => ({
          ...prev,
          [selectedUser.id]: [...(prev[selectedUser.id] || []), data.message],
        }));
        if (messageType === "text") {
          setInputText("");
        }
      }
    } catch (err) {
      console.error("Send LINE message error:", err);
    } finally {
      setSending(false);
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.facultyName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentMessages = selectedUser ? chatHistory[selectedUser.id] || [] : [];

  const formatTime = (iso: string) => {
    try {
      return new Intl.DateTimeFormat("th-TH", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch {
      return "";
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#F7F3FF] via-[#FCFAFF] to-white text-slate-800 flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-purple-100 px-4 sm:px-6 py-3 flex items-center justify-between shadow-sm shadow-purple-900/5">
        <div className="flex items-center gap-3">
          <Link
            href="/landing"
            className="p-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 transition"
            title="กลับหน้าหลัก"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-700 to-indigo-600 flex items-center justify-center shadow-md shadow-purple-600/20">
            <MessageSquare className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <span>UP VAN LINE CHAT</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                @050zdrgc
              </span>
            </h1>
            <p className="text-[11px] text-purple-700 font-medium">
              ระบบแชทและแจ้งเตือน LINE Official Account • มหาวิทยาลัยพะเยา
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/liff"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold border border-purple-200/70 transition"
          >
            <Car className="w-3.5 h-3.5" />
            <span>เปิดหน้า LINE LIFF</span>
          </Link>
          <a
            href="https://line.me/R/ti/p/@050zdrgc"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-800 hover:to-indigo-700 text-white text-xs font-semibold shadow-md shadow-purple-600/20 transition"
          >
            <span>เพิ่มเพื่อน LINE OA</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      {/* Main Chat Container */}
      <div className="flex-1 max-w-6xl w-full mx-auto p-3 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 h-[calc(100vh-76px)]">
        {/* Left Sidebar: Contact List */}
        <aside className="md:col-span-4 bg-white border border-purple-100 rounded-3xl shadow-lg shadow-purple-900/5 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-purple-100/80 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-purple-600" />
                <span>รายชื่อผู้ใช้งานในระบบ ({filteredUsers.length})</span>
              </h2>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ, อีเมล, คณะ..."
                className="w-full pl-9 pr-4 py-2.5 bg-purple-50/40 border border-purple-200/70 rounded-2xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 transition"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-purple-50">
            {loadingUsers ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
                <span className="text-xs">กำลังโหลดรายชื่อ...</span>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">ไม่พบผู้ใช้งานที่ค้นหา</div>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = selectedUser?.id === u.id;
                const roleInfo = ROLE_LABELS[u.role] || {
                  label: u.role,
                  color: "bg-slate-100 text-slate-600 border-slate-200",
                };
                return (
                  <button
                    key={u.id}
                    onClick={() => handleSelectUser(u)}
                    className={`w-full text-left p-3.5 flex items-center gap-3 transition ${
                      isSelected
                        ? "bg-purple-50/90 border-l-4 border-l-purple-600"
                        : "hover:bg-purple-50/40"
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-500 flex items-center justify-center text-white shadow-sm">
                        <User className="w-5 h-5" />
                      </div>
                      {u.lineUserId && (
                        <span
                          title="เชื่อมต่อ LINE แล้ว"
                          className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <p className="text-xs font-bold text-slate-900 truncate">{u.name}</p>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full border font-medium shrink-0 ${roleInfo.color}`}
                        >
                          {roleInfo.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{u.email}</p>
                      <p className="text-[10px] text-purple-600/80 truncate">{u.facultyName}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Panel: Chat Window */}
        <section className="md:col-span-8 bg-white border border-purple-100 rounded-3xl shadow-lg shadow-purple-900/5 flex flex-col overflow-hidden">
          {selectedUser ? (
            <>
              {/* Chat Header */}
              <div className="px-5 py-3.5 border-b border-purple-100 flex items-center justify-between bg-gradient-to-r from-white to-purple-50/40">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-purple-700 to-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate flex items-center gap-2">
                      <span>{selectedUser.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-semibold">
                        {ROLE_LABELS[selectedUser.role]?.label || selectedUser.role}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      {selectedUser.email} • {selectedUser.facultyName}
                    </p>
                  </div>
                </div>
                <div
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 shrink-0 ${
                    selectedUser.lineUserId
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-purple-50 text-purple-700 border-purple-200"
                  }`}
                >
                  {selectedUser.lineUserId ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>เชื่อมต่อ LINE แล้ว</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
                      <span>โหมดทดสอบแชท</span>
                    </>
                  )}
                </div>
              </div>

              {/* Chat Messages Area */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#FAF8FF]">
                {currentMessages.map((msg) => (
                  <div key={msg.id} className="flex flex-col items-end">
                    {msg.type === "flex" && msg.flexPreview ? (
                      /* Visual LINE Flex Message Card */
                      <div className="max-w-xs sm:max-w-sm w-full bg-white rounded-2xl overflow-hidden shadow-md border border-purple-100">
                        <div
                          className="p-4 text-white"
                          style={{ backgroundColor: msg.flexPreview.headerColor }}
                        >
                          <p className="text-[10px] opacity-90 font-semibold">
                            {msg.flexPreview.subtitle}
                          </p>
                          <h4 className="text-base font-bold mt-1">{msg.flexPreview.title}</h4>
                        </div>
                        <div className="p-4 space-y-2 text-xs">
                          {msg.flexPreview.rows.map((row, i) => (
                            <div key={i} className="flex justify-between gap-3">
                              <span className="text-slate-400 shrink-0">{row.label}</span>
                              <span className="text-slate-800 font-semibold text-right">
                                {row.value}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="px-4 pb-4">
                          <Link
                            href="/liff"
                            className="block w-full text-center py-2.5 rounded-xl text-white text-xs font-semibold shadow-sm transition opacity-95 hover:opacity-100"
                            style={{ backgroundColor: msg.flexPreview.headerColor }}
                          >
                            {msg.flexPreview.buttonLabel}
                          </Link>
                        </div>
                      </div>
                    ) : (
                      /* Standard Text Bubble */
                      <div className="max-w-md bg-gradient-to-r from-purple-700 to-indigo-600 text-white px-4 py-3 rounded-2xl rounded-tr-sm shadow-sm text-xs sm:text-sm whitespace-pre-line leading-relaxed">
                        {msg.text}
                      </div>
                    )}

                    {/* Meta info */}
                    <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-400">
                      <CheckCheck className="w-3 h-3 text-purple-500" />
                      <span>{msg.deliveryStatus}</span>
                      <span>•</span>
                      <Clock className="w-2.5 h-2.5" />
                      <span>{formatTime(msg.timestamp)}</span>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Flex Message Templates */}
              <div className="px-4 py-2.5 bg-white border-t border-purple-100">
                <p className="text-[10px] font-semibold text-purple-700 mb-2 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  <span>ส่งการ์ดแจ้งเตือนด่วน (LINE Flex Messages):</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage("flex_new")}
                    className="text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/70 transition disabled:opacity-50"
                  >
                    📋 คำขอจองใหม่
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage("flex_exec")}
                    className="text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/70 transition disabled:opacity-50"
                  >
                    ⏳ รอคณบดีอนุมัติ
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage("flex_approved")}
                    className="text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70 transition disabled:opacity-50"
                  >
                    🎉 อนุมัติคำขอแล้ว
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage("flex_driver")}
                    className="text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/70 transition disabled:opacity-50"
                  >
                    🚗 มอบหมายงานคนขับ
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage("flex_rejected")}
                    className="text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/70 transition disabled:opacity-50"
                  >
                    ❌ ปฏิเสธคำขอ
                  </button>
                </div>
              </div>

              {/* Message Input Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage("text");
                }}
                className="p-3.5 bg-white border-t border-purple-100 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={`พิมพ์ข้อความถึงคุณ ${selectedUser.name}...`}
                  className="flex-1 px-4 py-2.5 bg-purple-50/40 border border-purple-200/80 rounded-2xl text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-600 transition"
                />
                <button
                  type="submit"
                  disabled={sending || !inputText.trim()}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-800 hover:to-indigo-700 disabled:opacity-50 text-white text-sm font-semibold shadow-md shadow-purple-600/20 flex items-center gap-1.5 transition"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">ส่งข้อความ</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center">
              <MessageSquare className="w-12 h-12 text-purple-200 mb-3" />
              <p className="text-sm font-semibold text-slate-600">เลือกผู้ใช้งานทางด้านซ้าย</p>
              <p className="text-xs mt-1">เพื่อเริ่มส่งข้อความหรือทดสอบการ์ดแจ้งเตือน LINE</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
