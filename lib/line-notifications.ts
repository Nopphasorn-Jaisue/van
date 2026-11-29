import { prisma } from "@/lib/prisma";
import {
  sendLinePushMessage,
  createNewBookingAdminFlex,
  createWaitingExecFlex,
  createBookingApprovedUserFlex,
  createDriverAssignedFlex,
  createBookingRejectedFlex,
} from "./line";

const formatThaiDate = (d: Date) => {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
};

/**
 * 1. แจ้งเตือนแอดมินคณะเมื่อมีคำขอจองรถใหม่
 */
export async function notifyAdminsNewBooking(bookingId: string) {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        requester: true,
        targetFaculty: true,
      },
    });

    if (!booking) return;

    // หาแอดมินของคณะที่มี lineUserId
    const admins = await prisma.user.findMany({
      where: {
        facultyId: booking.targetFacultyId,
        role: "FACULTY_ADMIN",
        lineUserId: { not: null },
      },
      select: { lineUserId: true },
    });

    if (admins.length === 0) return;

    const flex = createNewBookingAdminFlex({
      bookingNumber: booking.id,
      destination: booking.destination,
      purpose: booking.objective,
      requesterName: booking.requester?.name || "บุคลากร",
      startDate: formatThaiDate(booking.departureDate),
      endDate: formatThaiDate(booking.returnDate),
    });

    for (const admin of admins) {
      if (admin.lineUserId) {
        await sendLinePushMessage(admin.lineUserId, [flex]);
      }
    }
  } catch (err) {
    console.warn("[LINE Notification] notifyAdminsNewBooking error:", err);
  }
}

/**
 * 2. แจ้งเตือนคณบดี/ผู้บริหารเมื่อคำขอส่งต่อมารอการอนุมัติ (WAITING_EXEC)
 */
export async function notifyExecutiveWaitingApproval(bookingId: string) {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        requester: true,
        assignedDriver: {
          include: {
            user: true,
            assignedVan: true,
          },
        },
      },
    });

    if (!booking) return;

    // หาผู้บริหารของคณะที่มี lineUserId
    const executives = await prisma.user.findMany({
      where: {
        facultyId: booking.targetFacultyId,
        role: "EXECUTIVE",
        lineUserId: { not: null },
      },
      select: { lineUserId: true },
    });

    if (executives.length === 0) return;

    const flex = createWaitingExecFlex({
      bookingNumber: booking.id,
      destination: booking.destination,
      requesterName: booking.requester?.name || "บุคลากร",
      driverName: booking.assignedDriver?.user?.name,
      plate: booking.assignedDriver?.assignedVan?.plate,
      startDate: formatThaiDate(booking.departureDate),
      endDate: formatThaiDate(booking.returnDate),
    });

    for (const exec of executives) {
      if (exec.lineUserId) {
        await sendLinePushMessage(exec.lineUserId, [flex]);
      }
    }
  } catch (err) {
    console.warn("[LINE Notification] notifyExecutiveWaitingApproval error:", err);
  }
}

/**
 * 3. แจ้งเตือนผลการตัดสินใจอนุมัติ/ไม่อนุมัติ (APPROVED / REJECTED)
 */
export async function notifyBookingDecision(bookingId: string, status: "APPROVED" | "REJECTED", reason?: string) {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        requester: true,
        assignedDriver: {
          include: {
            user: true,
            assignedVan: true,
          },
        },
      },
    });

    if (!booking) return;

    // 3.1 แจ้งเตือนผู้ขอรับบริการ (User)
    if (booking.requester?.lineUserId) {
      if (status === "APPROVED") {
        const userFlex = createBookingApprovedUserFlex({
          bookingNumber: booking.id,
          destination: booking.destination,
          driverName: booking.assignedDriver?.user?.name,
          driverPhone: booking.assignedDriver?.phone || undefined,
          plate: booking.assignedDriver?.assignedVan?.plate,
          startDate: formatThaiDate(booking.departureDate),
          endDate: formatThaiDate(booking.returnDate),
        });
        await sendLinePushMessage(booking.requester.lineUserId, [userFlex]);
      } else {
        const rejectFlex = createBookingRejectedFlex({
          bookingNumber: booking.id,
          destination: booking.destination,
          reason: reason || booking.rejectReason || undefined,
        });
        await sendLinePushMessage(booking.requester.lineUserId, [rejectFlex]);
      }
    }

    // 3.2 หากอนุมัติ ให้แจ้งเตือนคนขับด้วย (Driver)
    if (status === "APPROVED" && booking.assignedDriver?.user?.lineUserId) {
      const driverFlex = createDriverAssignedFlex({
        bookingNumber: booking.id,
        destination: booking.destination,
        requesterName: booking.requester?.name || "บุคลากร",
        requesterPhone: booking.phone || booking.requester?.phone || undefined,
        plate: booking.assignedDriver.assignedVan?.plate || "ยังไม่ระบุ",
        startDate: formatThaiDate(booking.departureDate),
        endDate: formatThaiDate(booking.returnDate),
        passengerCount: booking.passengersCount,
      });
      await sendLinePushMessage(booking.assignedDriver.user.lineUserId, [driverFlex]);
    }
  } catch (err) {
    console.warn("[LINE Notification] notifyBookingDecision error:", err);
  }
}

/**
 * 4. แจ้งเตือนสถานะการเดินทางจากคนขับ (เริ่มเดินทาง / เสร็จสิ้นภารกิจ)
 */
export async function notifyTripStatusToRequester(bookingId: string, statusTitle: string, note?: string) {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { requester: true, assignedDriver: { include: { user: true } } },
    });

    if (!booking?.requester?.lineUserId) return;

    await sendLinePushMessage(booking.requester.lineUserId, [
      {
        type: "text",
        text: `🚗 แจ้งสถานะการเดินทาง (${booking.id})\nสถานะ: ${statusTitle}\nสถานที่: ${booking.destination}\nพนักงานขับรถ: ${booking.assignedDriver?.user?.name || "-"}${note ? `\nรายละเอียด: ${note}` : ""}`,
      },
    ]);
  } catch (err) {
    console.warn("[LINE Notification] notifyTripStatusToRequester error:", err);
  }
}
