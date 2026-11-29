"use server";

import { prisma } from "@/lib/prisma";
import { AvailabilityStatus, ApprovalStatus } from "@prisma/client";
import { createAuditLog } from "./audit";
import { getAuthUser } from "./auth";
import { invalidateNotificationsCache } from "./notifications";

// สำหรับคนขับ: ส่งคำขอระบุความพร้อม (ลางาน/พร้อมทำงาน/ปฏิบัติงานแทน)
export async function requestAvailabilityChange(
  driverId: number,
  date: Date,
  status: AvailabilityStatus,
  reason?: string
) {
  try {
    const authUser = await getAuthUser();
    if (!authUser || !['DRIVER', 'FACULTY_ADMIN', 'SUPER_ADMIN'].includes(authUser.role)) {
      return { success: false, error: "Unauthorized: คุณไม่มีสิทธิ์ส่งคำขอเปลี่ยนสถานะคนขับ" };
    }

    const existing = await prisma.driverAvailability.findFirst({
      where: { driverId, date }
    });

    let result;
    // ถ้าสถานะเป็น READY ให้ถือว่าผ่านเลย ไม่ต้องรออนุมัติ
    const initialApprovalStatus = status === 'READY' ? 'APPROVED' : 'PENDING';

    if (existing) {
      result = await prisma.driverAvailability.update({
        where: { id: existing.id },
        data: { status, reason, approval: initialApprovalStatus }
      });
    } else {
      result = await prisma.driverAvailability.create({
        data: { driverId, date, status, reason, approval: initialApprovalStatus }
      });
    }

    if (status !== 'READY') {
      const drv = await prisma.driver.findUnique({
        where: { id: driverId },
        include: { user: true }
      }).catch(() => null);
      const statusLabel = status === 'SICK_LEAVE' ? 'ลาป่วย' : status === 'PERSONAL_LEAVE' ? 'ลากิจ' : 'ปฏิบัติงานแทน';
      await prisma.notification.create({
        data: {
          role: 'FACULTY_ADMIN',
          type: 'alert',
          message: `คนขับ ${drv?.user?.name || `#${driverId}`} แจ้งขอ${statusLabel} วันที่ ${new Date(date).toLocaleDateString('th-TH')}${reason ? ` (${reason})` : ''}`
        }
      }).catch(() => {});
      await invalidateNotificationsCache();
    }

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to request availability change:", error);
    return { success: false, error: "Failed to save request" };
  }
}

// สำหรับคนขับ/ระบบ: ดึงปฏิทินความพร้อม
export async function getDriverCalendar(driverId: number, start: Date, end: Date) {
  try {
    return await prisma.driverAvailability.findMany({
      where: {
        driverId,
        date: { gte: start, lte: end }
      }
    });
  } catch (error) {
    console.error("Failed to get driver calendar:", error);
    return [];
  }
}

// สำหรับแอดมินคณะ: ดึงคำขอที่รอการอนุมัติ พร้อมตรวจสอบทริปที่ชนในวันลา
export async function getPendingAvailabilityRequests() {
  try {
    const user = await getAuthUser();
    let facultyId: number | undefined;
    let facultyName: string | undefined;
    if (user && (user.role === 'FACULTY_ADMIN' || user.role === 'EXECUTIVE')) {
      facultyId = user.facultyId;
      facultyName = user.faculty?.nameTh;
    }

    const whereDriver: Record<string, unknown> = {};
    if (facultyId || facultyName) {
      whereDriver.OR = [
        ...(facultyId ? [{ facultyId }, { user: { facultyId } }] : []),
        ...(facultyName ? [{ faculty: { nameTh: facultyName } }, { user: { faculty: { nameTh: facultyName } } }] : [])
      ];
    }

    const requests = await prisma.driverAvailability.findMany({
      where: {
        approval: 'PENDING',
        ...(facultyId || facultyName ? { driver: whereDriver } : {})
      },
      include: {
        driver: {
          include: {
            user: true,
            assignedVan: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const enriched = await Promise.all(
      requests.map(async (req) => {
        const dayStart = new Date(req.date);
        dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart);
        dayEnd.setDate(dayEnd.getDate() + 1);

        const conflicts = await prisma.booking.findMany({
          where: {
            assignedDriverId: req.driverId,
            status: { in: ['APPROVED', 'WAITING_EXEC', 'WAITING_ADMIN'] },
            departureDate: { lt: dayEnd },
            returnDate: { gte: dayStart }
          },
          select: {
            id: true,
            destination: true
          }
        }).catch(() => []);

        return {
          ...req,
          conflictingBookings: conflicts
        };
      })
    );

    return enriched;
  } catch (error) {
    console.error("Failed to get pending requests:", error);
    return [];
  }
}

// สำหรับแอดมินคณะ: อนุมัติ/ปฏิเสธคำขอ
export async function updateAvailabilityApproval(id: number, approval: ApprovalStatus, adminUserId?: number) {
  try {
    const authUser = await getAuthUser().catch(() => null);
    if (!authUser || (authUser.role !== 'FACULTY_ADMIN' && authUser.role !== 'SUPER_ADMIN' && authUser.role !== 'EXECUTIVE')) {
      return { success: false, error: "Unauthorized: คุณไม่มีสิทธิ์อนุมัติหรือปฏิเสธคำขอลางาน" };
    }
    const resolvedAdminId = adminUserId || (typeof authUser?.id === 'number' ? authUser.id : undefined);

    const updated = await prisma.driverAvailability.update({
      where: { id },
      data: { approval },
      include: { driver: { include: { user: true } } }
    });

    const driverName = updated.driver.user.name;
    const dateLabel = updated.date.toLocaleDateString('th-TH');
    const actionText = approval === 'APPROVED' ? 'อนุมัติคำขอลางาน/เปลี่ยนสถานะ' : 'ปฏิเสธคำขอลางาน/เปลี่ยนสถานะ';
    
    await createAuditLog({
      action: actionText,
      target: `คนขับ: ${driverName} สำหรับวันที่ ${dateLabel}`,
      userId: resolvedAdminId,
      type: approval === 'APPROVED' ? 'success' : 'danger'
    });

    await prisma.notification.create({
      data: {
        userId: updated.driver.userId,
        role: 'DRIVER',
        type: approval === 'APPROVED' ? 'success' : 'alert',
        message: `คำขอเปลี่ยนสถานะ/ลางานของคุณในวันที่ ${dateLabel} ได้รับการ${approval === 'APPROVED' ? 'อนุมัติแล้ว' : 'ปฏิเสธ'}`
      }
    }).catch(() => {});

    await invalidateNotificationsCache();

    return { success: true, data: updated };
  } catch (error) {
    console.error("Failed to update approval:", error);
    return { success: false, error: "Failed to update" };
  }
}
