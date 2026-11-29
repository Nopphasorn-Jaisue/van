/**
 * LINE Messaging API & Flex Message Helpers
 * รองรับการส่งการแจ้งเตือนแบบ Push Message และ Flex Messages
 */

export interface LineFlexMessageAction {
  label: string;
  uri?: string;
  text?: string;
}

/**
 * ส่งข้อความ Push Message ไปยัง LINE User ID
 */
export async function sendLinePushMessage(lineUserId: string, messages: any[]): Promise<boolean> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) {
    console.warn("[LINE] LINE_CHANNEL_ACCESS_TOKEN is not configured. Skipping push message.");
    return false;
  }

  if (!lineUserId) {
    console.warn("[LINE] lineUserId is empty. Skipping push message.");
    return false;
  }

  try {
    const res = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to: lineUserId,
        messages: messages,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("[LINE] Failed to send push message:", res.status, errText);
      return false;
    }

    console.log(`[LINE] Successfully sent push message to ${lineUserId}`);
    return true;
  } catch (err) {
    console.error("[LINE] Error sending push message:", err);
    return false;
  }
}

/**
 * Flex Message: แจ้งเตือนคำขอจองใหม่ (สำหรับ Faculty Admin)
 */
export function createNewBookingAdminFlex(booking: {
  bookingNumber?: string;
  destination: string;
  purpose: string;
  requesterName: string;
  startDate: string;
  endDate: string;
  liffUrl?: string;
}) {
  const liffUrl = booking.liffUrl || `${process.env.NEXT_PUBLIC_BASE_URL || "https://liff.line.me"}`;

  return {
    type: "flex",
    altText: `📢 มีคำขอจองรถใหม่: ${booking.destination}`,
    contents: {
      type: "bubble",
      hero: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#6366F1",
        paddingAll: "20px",
        contents: [
          {
            type: "text",
            text: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
            color: "#E0E7FF",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: "มีคำขอจองรถใหม่ 📋",
            color: "#FFFFFF",
            size: "xl",
            weight: "bold",
            margin: "md",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "box",
            layout: "vertical",
            margin: "lg",
            spacing: "sm",
            contents: [
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "รหัสคำขอ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.bookingNumber || "-", color: "#1F2937", size: "sm", weight: "bold", flex: 6 },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ผู้ขอ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.requesterName, color: "#1F2937", size: "sm", weight: "bold", flex: 6 },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "สถานที่", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.destination, color: "#4F46E5", size: "sm", weight: "bold", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ช่วงเวลา", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: `${booking.startDate} - ${booking.endDate}`, color: "#374151", size: "xs", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "วัตถุประสงค์", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.purpose, color: "#374151", size: "xs", flex: 6, wrap: true },
                ],
              },
            ],
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "button",
            style: "primary",
            height: "sm",
            action: {
              type: "uri",
              label: "ตรวจสอบและจัดสรรรถ",
              uri: liffUrl,
            },
            color: "#4F46E5",
          },
        ],
      },
    },
  };
}

/**
 * Flex Message: แจ้งเตือนคณบดี/ผู้บริหาร (รออนุมัติขั้นสุดท้าย)
 */
export function createWaitingExecFlex(booking: {
  bookingNumber?: string;
  destination: string;
  requesterName: string;
  driverName?: string;
  plate?: string;
  startDate: string;
  endDate: string;
  liffUrl?: string;
}) {
  const liffUrl = booking.liffUrl || `${process.env.NEXT_PUBLIC_BASE_URL || "https://liff.line.me"}`;

  return {
    type: "flex",
    altText: `⏳ คำขอรอคณบดีอนุมัติ: ${booking.destination}`,
    contents: {
      type: "bubble",
      hero: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#D97706",
        paddingAll: "20px",
        contents: [
          {
            type: "text",
            text: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
            color: "#FEF3C7",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: "มีคำขอรอการอนุมัติ ⏳",
            color: "#FFFFFF",
            size: "xl",
            weight: "bold",
            margin: "md",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "box",
            layout: "vertical",
            margin: "md",
            spacing: "sm",
            contents: [
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "รหัสคำขอ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.bookingNumber || "-", color: "#1F2937", size: "sm", weight: "bold", flex: 6 },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ผู้ขอ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.requesterName, color: "#1F2937", size: "sm", weight: "bold", flex: 6 },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ปลายทาง", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.destination, color: "#D97706", size: "sm", weight: "bold", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "รถ / คนขับ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: `${booking.plate || "ยังไม่ระบุ"} (${booking.driverName || "ยังไม่ระบุ"})`, color: "#374151", size: "xs", flex: 6, wrap: true },
                ],
              },
            ],
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "button",
            style: "primary",
            height: "sm",
            action: {
              type: "uri",
              label: "พิจารณาอนุมัติคำขอ",
              uri: liffUrl,
            },
            color: "#D97706",
          },
        ],
      },
    },
  };
}

/**
 * Flex Message: แจ้งผลการอนุมัติแก่ผู้ขอ (User)
 */
export function createBookingApprovedUserFlex(booking: {
  bookingNumber?: string;
  destination: string;
  driverName?: string;
  driverPhone?: string;
  plate?: string;
  startDate: string;
  endDate: string;
  liffUrl?: string;
}) {
  const liffUrl = booking.liffUrl || `${process.env.NEXT_PUBLIC_BASE_URL || "https://liff.line.me"}`;

  return {
    type: "flex",
    altText: `✅ คำขอจองรถได้รับการอนุมัติแล้ว: ${booking.destination}`,
    contents: {
      type: "bubble",
      hero: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#059669",
        paddingAll: "20px",
        contents: [
          {
            type: "text",
            text: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
            color: "#D1FAE5",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: "คำขอได้รับการอนุมัติแล้ว 🎉",
            color: "#FFFFFF",
            size: "xl",
            weight: "bold",
            margin: "md",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "box",
            layout: "vertical",
            margin: "md",
            spacing: "sm",
            contents: [
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ปลายทาง", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.destination, color: "#059669", size: "sm", weight: "bold", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "รถที่จัดสรร", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.plate || "รอจัดสรร", color: "#1F2937", size: "sm", weight: "bold", flex: 6 },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "พนักงานขับรถ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: `${booking.driverName || "-"} ${booking.driverPhone ? "(" + booking.driverPhone + ")" : ""}`, color: "#1F2937", size: "xs", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "วันเดินทาง", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: `${booking.startDate} - ${booking.endDate}`, color: "#4B5563", size: "xs", flex: 6, wrap: true },
                ],
              },
            ],
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "button",
            style: "primary",
            height: "sm",
            action: {
              type: "uri",
              label: "ดูรายละเอียด / ติดตามสถานะ",
              uri: liffUrl,
            },
            color: "#059669",
          },
        ],
      },
    },
  };
}

/**
 * Flex Message: แจ้งคนขับว่าได้รับมอบหมายงาน (Driver)
 */
export function createDriverAssignedFlex(booking: {
  bookingNumber?: string;
  destination: string;
  requesterName: string;
  requesterPhone?: string;
  plate: string;
  startDate: string;
  endDate: string;
  passengerCount?: number;
  liffUrl?: string;
}) {
  const liffUrl = booking.liffUrl || `${process.env.NEXT_PUBLIC_BASE_URL || "https://liff.line.me"}`;

  return {
    type: "flex",
    altText: `🚗 มีงานขับรถใหม่มอบหมายให้คุณ: ${booking.destination}`,
    contents: {
      type: "bubble",
      hero: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#2563EB",
        paddingAll: "20px",
        contents: [
          {
            type: "text",
            text: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
            color: "#DBEAFE",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: "คุณได้รับมอบหมายงานใหม่ 🚗",
            color: "#FFFFFF",
            size: "xl",
            weight: "bold",
            margin: "md",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "box",
            layout: "vertical",
            margin: "md",
            spacing: "sm",
            contents: [
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ปลายทาง", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.destination, color: "#2563EB", size: "sm", weight: "bold", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ทะเบียนรถ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.plate, color: "#1F2937", size: "sm", weight: "bold", flex: 6 },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ผู้ขอรับบริการ", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: `${booking.requesterName} ${booking.requesterPhone ? "(" + booking.requesterPhone + ")" : ""}`, color: "#1F2937", size: "xs", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "เวลาเดินทาง", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: `${booking.startDate} - ${booking.endDate}`, color: "#4B5563", size: "xs", flex: 6, wrap: true },
                ],
              },
            ],
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "button",
            style: "primary",
            height: "sm",
            action: {
              type: "uri",
              label: "เปิดดูงานและบันทึกเลขไมล์",
              uri: liffUrl,
            },
            color: "#2563EB",
          },
        ],
      },
    },
  };
}

/**
 * Flex Message: แจ้งปฏิเสธคำขอ
 */
export function createBookingRejectedFlex(booking: {
  bookingNumber?: string;
  destination: string;
  reason?: string;
  liffUrl?: string;
}) {
  const liffUrl = booking.liffUrl || `${process.env.NEXT_PUBLIC_BASE_URL || "https://liff.line.me"}`;

  return {
    type: "flex",
    altText: `❌ คำขอจองรถไม่ได้รับการอนุมัติ: ${booking.destination}`,
    contents: {
      type: "bubble",
      hero: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#DC2626",
        paddingAll: "20px",
        contents: [
          {
            type: "text",
            text: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
            color: "#FEE2E2",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: "คำขอไม่ได้รับการอนุมัติ ❌",
            color: "#FFFFFF",
            size: "xl",
            weight: "bold",
            margin: "md",
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "box",
            layout: "vertical",
            margin: "md",
            spacing: "sm",
            contents: [
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "ปลายทาง", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.destination, color: "#1F2937", size: "sm", weight: "bold", flex: 6, wrap: true },
                ],
              },
              {
                type: "box",
                layout: "baseline",
                spacing: "sm",
                contents: [
                  { type: "text", text: "เหตุผล", color: "#6B7280", size: "sm", flex: 3 },
                  { type: "text", text: booking.reason || "ไม่ระบุเหตุผล", color: "#DC2626", size: "xs", flex: 6, wrap: true },
                ],
              },
            ],
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "button",
            style: "secondary",
            height: "sm",
            action: {
              type: "uri",
              label: "ตรวจสอบประวัติ",
              uri: liffUrl,
            },
          },
        ],
      },
    },
  };
}
