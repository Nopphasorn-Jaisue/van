import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  sendLinePushMessage,
  createNewBookingAdminFlex,
  createWaitingExecFlex,
  createBookingApprovedUserFlex,
  createDriverAssignedFlex,
  createBookingRejectedFlex,
} from "@/lib/line";

export async function GET() {
  try {
    const users = await prisma.user.findMany({
      include: { faculty: true },
      orderBy: [{ lineUserId: "desc" }, { id: "asc" }],
    });

    const formatted = users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      phone: u.phone,
      lineUserId: u.lineUserId,
      facultyName: u.faculty?.nameTh || "มหาวิทยาลัยพะเยา",
    }));

    return NextResponse.json({ success: true, users: formatted });
  } catch (err: any) {
    console.error("[LINE Chat API] GET error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "ไม่สามารถโหลดรายชื่อผู้ใช้ได้" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, messageType = "text", text } = body;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "กรุณาเลือกผู้รับข้อความ" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(userId) },
      include: { faculty: true },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "ไม่พบข้อมูลผู้ใช้งาน" },
        { status: 404 }
      );
    }

    const liffUrl = process.env.NEXT_PUBLIC_LIFF_ID
      ? `https://liff.line.me/${process.env.NEXT_PUBLIC_LIFF_ID}`
      : "https://van-ashen.vercel.app/liff";

    let lineMessagePayload: any;
    let displaySummary = "";
    let flexPreview: any = null;

    if (messageType === "flex_new") {
      lineMessagePayload = createNewBookingAdminFlex({
        bookingNumber: "UPV-2569-001",
        destination: "ศูนย์ประชุมนานาชาติ เชียงใหม่",
        purpose: "เข้าร่วมสัมมนาวิชาการระดับชาติ",
        requesterName: user.name,
        startDate: "15 ธ.ค. 69 08:00",
        endDate: "16 ธ.ค. 69 17:00",
        liffUrl,
      });
      displaySummary = "📋 ส่งการ์ดแจ้งเตือน: มีคำขอจองรถใหม่";
      flexPreview = {
        headerColor: "#6366F1",
        title: "มีคำขอจองรถใหม่ 📋",
        subtitle: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
        rows: [
          { label: "รหัสคำขอ", value: "UPV-2569-001" },
          { label: "ผู้ขอ", value: user.name },
          { label: "สถานที่", value: "ศูนย์ประชุมนานาชาติ เชียงใหม่" },
          { label: "ช่วงเวลา", value: "15 ธ.ค. 69 08:00 - 16 ธ.ค. 69 17:00" },
        ],
        buttonLabel: "ตรวจสอบและจัดสรรรถ",
      };
    } else if (messageType === "flex_exec") {
      lineMessagePayload = createWaitingExecFlex({
        bookingNumber: "UPV-2569-001",
        destination: "ศูนย์ประชุมนานาชาติ เชียงใหม่",
        requesterName: user.name,
        driverName: "พนักงานขับรถ คณะวิทยาศาสตร์",
        plate: "นข 1234 พะเยา",
        startDate: "15 ธ.ค. 69 08:00",
        endDate: "16 ธ.ค. 69 17:00",
        liffUrl,
      });
      displaySummary = "⏳ ส่งการ์ดแจ้งเตือน: คำขอรอคณบดีอนุมัติ";
      flexPreview = {
        headerColor: "#D97706",
        title: "มีคำขอรอการอนุมัติ ⏳",
        subtitle: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
        rows: [
          { label: "รหัสคำขอ", value: "UPV-2569-001" },
          { label: "ผู้ขอ", value: user.name },
          { label: "ปลายทาง", value: "ศูนย์ประชุมนานาชาติ เชียงใหม่" },
          { label: "รถ / คนขับ", value: "นข 1234 พะเยา (พนักงานขับรถ)" },
        ],
        buttonLabel: "พิจารณาอนุมัติคำขอ",
      };
    } else if (messageType === "flex_approved") {
      lineMessagePayload = createBookingApprovedUserFlex({
        bookingNumber: "UPV-2569-001",
        destination: "ศูนย์ประชุมนานาชาติ เชียงใหม่",
        driverName: "SAKRANAN KHAMMUN",
        driverPhone: "081-234-5678",
        plate: "นข 1234 พะเยา",
        startDate: "15 ธ.ค. 69 08:00",
        endDate: "16 ธ.ค. 69 17:00",
        liffUrl,
      });
      displaySummary = "🎉 ส่งการ์ดแจ้งเตือน: คำขอได้รับการอนุมัติแล้ว";
      flexPreview = {
        headerColor: "#059669",
        title: "คำขอได้รับการอนุมัติแล้ว 🎉",
        subtitle: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
        rows: [
          { label: "ปลายทาง", value: "ศูนย์ประชุมนานาชาติ เชียงใหม่" },
          { label: "รถที่จัดสรร", value: "นข 1234 พะเยา" },
          { label: "พนักงานขับรถ", value: "SAKRANAN KHAMMUN (081-234-5678)" },
          { label: "วันเดินทาง", value: "15 ธ.ค. 69 08:00 - 16 ธ.ค. 69 17:00" },
        ],
        buttonLabel: "ดูรายละเอียด / ติดตามสถานะ",
      };
    } else if (messageType === "flex_driver") {
      lineMessagePayload = createDriverAssignedFlex({
        bookingNumber: "UPV-2569-001",
        destination: "ศูนย์ประชุมนานาชาติ เชียงใหม่",
        requesterName: "NOPPHASORN JAISUE",
        requesterPhone: "089-999-8888",
        plate: "นข 1234 พะเยา",
        startDate: "15 ธ.ค. 69 08:00",
        endDate: "16 ธ.ค. 69 17:00",
        passengerCount: 8,
        liffUrl,
      });
      displaySummary = "🚗 ส่งการ์ดแจ้งเตือน: มอบหมายงานขับรถใหม่";
      flexPreview = {
        headerColor: "#2563EB",
        title: "คุณได้รับมอบหมายงานใหม่ 🚗",
        subtitle: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
        rows: [
          { label: "ปลายทาง", value: "ศูนย์ประชุมนานาชาติ เชียงใหม่" },
          { label: "ทะเบียนรถ", value: "นข 1234 พะเยา" },
          { label: "ผู้ขอรับบริการ", value: "NOPPHASORN JAISUE (089-999-8888)" },
          { label: "เวลาเดินทาง", value: "15 ธ.ค. 69 08:00 - 16 ธ.ค. 69 17:00" },
        ],
        buttonLabel: "เปิดดูงานและบันทึกเลขไมล์",
      };
    } else if (messageType === "flex_rejected") {
      lineMessagePayload = createBookingRejectedFlex({
        bookingNumber: "UPV-2569-001",
        destination: "ศูนย์ประชุมนานาชาติ เชียงใหม่",
        reason: "รถตู้ของคณะติดภารกิจเร่งด่วนในช่วงเวลาดังกล่าว",
        liffUrl,
      });
      displaySummary = "❌ ส่งการ์ดแจ้งเตือน: คำขอไม่ได้รับการอนุมัติ";
      flexPreview = {
        headerColor: "#DC2626",
        title: "คำขอไม่ได้รับการอนุมัติ ❌",
        subtitle: "ระบบจองรถตู้มหาวิทยาลัยพะเยา",
        rows: [
          { label: "ปลายทาง", value: "ศูนย์ประชุมนานาชาติ เชียงใหม่" },
          { label: "เหตุผล", value: "รถตู้ของคณะติดภารกิจเร่งด่วนในช่วงเวลาดังกล่าว" },
        ],
        buttonLabel: "ตรวจสอบประวัติ",
      };
    } else {
      const cleanText = String(text || "").trim();
      if (!cleanText) {
        return NextResponse.json(
          { success: false, error: "กรุณาระบุข้อความ" },
          { status: 400 }
        );
      }
      lineMessagePayload = {
        type: "text",
        text: cleanText,
      };
      displaySummary = cleanText;
    }

    let sentToLine = false;
    if (user.lineUserId) {
      sentToLine = await sendLinePushMessage(user.lineUserId, [lineMessagePayload]);
    }

    return NextResponse.json({
      success: true,
      sentToLine,
      recipientLinked: Boolean(user.lineUserId),
      message: {
        id: `msg-${Date.now()}`,
        sender: "bot",
        type: flexPreview ? "flex" : "text",
        text: displaySummary,
        flexPreview,
        timestamp: new Date().toISOString(),
        deliveryStatus: sentToLine
          ? "ส่งเข้า LINE จริงแล้ว"
          : user.lineUserId
          ? "บันทึกในแชท (รอตั้งค่า Token บน Server)"
          : "โหมดจำลองแชท (ผู้ใช้ยังไม่ผูก LINE)",
      },
    });
  } catch (err: any) {
    console.error("[LINE Chat API] POST error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "ไม่สามารถส่งข้อความได้" },
      { status: 500 }
    );
  }
}
