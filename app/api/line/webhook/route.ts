import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "UP Van Booking LINE Webhook",
  });
}

function createWelcomeMenuFlex(liffUrl: string) {
  return {
    type: "flex",
    altText: "🚐 ระบบจองรถตู้ มหาวิทยาลัยพะเยา (UP Van Booking)",
    contents: {
      type: "bubble",
      hero: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#6D28D9",
        paddingAll: "22px",
        contents: [
          {
            type: "text",
            text: "UNIVERSITY OF PHAYAO",
            color: "#DDD6FE",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: "ระบบจองรถตู้ มหาวิทยาลัยพะเยา",
            color: "#FFFFFF",
            size: "lg",
            weight: "bold",
            margin: "sm",
            wrap: true,
          },
          {
            type: "text",
            text: "เลือกบริการที่ต้องการด้านล่างได้เลยครับ",
            color: "#EDE9FE",
            size: "xs",
            margin: "xs",
            wrap: true,
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "md",
        backgroundColor: "#FFFFFF",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#7C3AED",
            height: "sm",
            action: {
              type: "uri",
              label: "📅 จองรถตู้",
              uri: `${liffUrl}?redirect=/bookings/new`,
            },
          },
          {
            type: "button",
            style: "secondary",
            color: "#F3E8FF",
            height: "sm",
            action: {
              type: "uri",
              label: "🔍 ติดตามสถานะคำขอ",
              uri: `${liffUrl}?redirect=/user/tracking`,
            },
          },
          {
            type: "button",
            style: "link",
            color: "#6D28D9",
            height: "sm",
            action: {
              type: "uri",
              label: "🔗 ผูกบัญชี / เข้าสู่ระบบ LINE LIFF",
              uri: liffUrl,
            },
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#FAF5FF",
        paddingAll: "12px",
        contents: [
          {
            type: "text",
            text: "UP Van Notification • @050zdrgc",
            color: "#7C3AED",
            size: "xxs",
            align: "center",
          },
        ],
      },
    },
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const events = Array.isArray(body?.events) ? body.events : [];
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    const liffUrl = process.env.NEXT_PUBLIC_LIFF_ID
      ? `https://liff.line.me/${process.env.NEXT_PUBLIC_LIFF_ID}`
      : "https://liff.line.me/2012859151-5gAeKVof";

    for (const event of events) {
      if (!event.replyToken || !token) continue;

      if (event.type === "follow") {
        await fetch("https://api.line.me/v2/bot/message/reply", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            replyToken: event.replyToken,
            messages: [createWelcomeMenuFlex(liffUrl)],
          }),
        }).catch((e) => console.warn("[LINE Webhook] Follow reply failed:", e));
      } else if (event.type === "message" && event.message?.type === "text") {
        await fetch("https://api.line.me/v2/bot/message/reply", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            replyToken: event.replyToken,
            messages: [createWelcomeMenuFlex(liffUrl)],
          }),
        }).catch((e) => console.warn("[LINE Webhook] Message reply failed:", e));
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[LINE Webhook] Error:", err);
    return NextResponse.json({ success: false, error: err?.message }, { status: 500 });
  }
}
