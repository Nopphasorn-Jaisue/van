import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "UP Van Booking LINE Webhook",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const events = Array.isArray(body?.events) ? body.events : [];
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    const liffUrl = process.env.NEXT_PUBLIC_LIFF_ID
      ? `https://liff.line.me/${process.env.NEXT_PUBLIC_LIFF_ID}`
      : "https://van-ashen.vercel.app/liff";

    for (const event of events) {
      if (event.type === "message" && event.message?.type === "text" && event.replyToken && token) {
        const userText = String(event.message.text || "").trim().toLowerCase();
        let replyText = `สวัสดีครับ! ระบบจองรถตู้มหาวิทยาลัยพะเยา (UP Van Booking)\n\nสามารถเข้าใช้งานระบบหรือผูกบัญชีได้ที่:\n${liffUrl}`;

        if (userText.includes("จอง") || userText.includes("รถ")) {
          replyText = `🚐 ต้องการจองรถตู้มหาวิทยาลัยพะเยาใช่ไหมครับ?\nคลิกลิงก์นี้เพื่อเปิดหน้าจองรถตู้ได้เลย:\n${liffUrl}?redirect=/bookings/new`;
        } else if (userText.includes("สถานะ") || userText.includes("ติดตาม")) {
          replyText = `🔍 ตรวจสอบสถานะคำขอจองรถตู้ของคุณได้ที่:\n${liffUrl}?redirect=/user/tracking`;
        }

        await fetch("https://api.line.me/v2/bot/message/reply", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            replyToken: event.replyToken,
            messages: [{ type: "text", text: replyText }],
          }),
        }).catch((e) => console.warn("[LINE Webhook] Reply failed:", e));
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[LINE Webhook] Error:", err);
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
