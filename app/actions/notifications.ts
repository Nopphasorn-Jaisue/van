"use server";

import { prisma } from "@/lib/prisma";
import { Role } from "@prisma/client";
import { getAuthUser } from "@/lib/auth-util";
import { getDailyInspections, getEmergencyReports } from "@/Backend/services/inspection-store";

export interface AppNotification {
  id: string;
  numericId?: number;
  message: string;
  title?: string;
  type: 'booking' | 'borrow' | 'approved' | 'rejected' | 'driver' | 'maintenance' | 'system' | 'info';
  isRead: boolean;
  createdAt: string;
  link: string;
  badgeText?: string;
}

type NotifCacheStore = { [key: string]: { data: AppNotification[]; timestamp: number } };

function getNotifsCache(): NotifCacheStore {
  const g = globalThis as unknown as { __notifsCache?: NotifCacheStore };
  if (!g.__notifsCache) {
    g.__notifsCache = {};
  }
  return g.__notifsCache;
}

export async function invalidateNotificationsCache() {
  const g = globalThis as unknown as { __notifsCache?: NotifCacheStore };
  g.__notifsCache = {};
}

export async function getNotifications(role?: Role, userId?: number): Promise<AppNotification[]> {
  try {
    const user = await getAuthUser();
    const currentRole = role || user?.role || "USER";
    const currentUserId = userId || (typeof user?.id === 'number' ? user.id : undefined);
    const facultyId = user?.facultyId || 1;

    const cacheKey = `${currentRole}_${currentUserId || 'all'}_${facultyId}`;
    const notifsCache = getNotifsCache();
    const existing = notifsCache[cacheKey];
    if (existing && (Date.now() - existing.timestamp < 60 * 1000)) {
      return existing.data;
    }

    const results: AppNotification[] = [];

    // 1. Fetch role-specific notifications
    if (currentRole === 'FACULTY_ADMIN' || currentRole === 'SUPER_ADMIN') {
      // 1a. Active driver emergency reports
      const emergencies = getEmergencyReports().filter(e => e.status !== 'RESOLVED');
      emergencies.slice(0, 4).forEach(emg => {
        results.push({
          id: `notif-emg-${emg.id}`,
          title: `แจ้งเหตุฉุกเฉิน: ${emg.issueType}`,
          message: `${emg.detail}${emg.location ? ` (พิกัด: ${emg.location})` : ''}`,
          type: 'maintenance',
          isRead: false,
          createdAt: emg.createdAt,
          link: currentRole === 'FACULTY_ADMIN' ? '/faculty-admin/dashboard' : '/super-admin/dashboard',
          badgeText: emg.status === 'ACKNOWLEDGED' ? 'รับทราบแล้ว' : 'ฉุกเฉินด่วน'
        });
      });

      // 1b. Failed daily pre-trip vehicle inspections today
      const todayStr = new Date().toISOString().slice(0, 10);
      const failedInspections = getDailyInspections().filter(i => i.date === todayStr && !i.passed);
      failedInspections.forEach(insp => {
        results.push({
          id: `notif-insp-${insp.id}`,
          title: `ตรวจเช็กรถพบปัญหา (${insp.vanPlate})`,
          message: `คนขับแจ้งตรวจเช็กรถประจำวันไม่ผ่านเกณฑ์${insp.notes ? `: ${insp.notes}` : ''}`,
          type: 'maintenance',
          isRead: false,
          createdAt: insp.createdAt,
          link: currentRole === 'FACULTY_ADMIN' ? '/faculty-admin/dashboard' : '/super-admin/dashboard',
          badgeText: 'ตรวจเช็กรถ'
        });
      });

      // 1c. Pending driver availability / leave requests
      const pendingLeaves = await prisma.driverAvailability.findMany({
        where: {
          approval: 'PENDING',
          ...(currentRole === 'FACULTY_ADMIN' ? { driver: { facultyId } } : {})
        },
        include: {
          driver: { include: { user: { select: { name: true } } } }
        },
        orderBy: { createdAt: 'desc' },
        take: 4
      }).catch(() => []);

      pendingLeaves.forEach(lv => {
        const leaveLabel = lv.status === 'SICK_LEAVE' ? 'ลาป่วย' : lv.status === 'PERSONAL_LEAVE' ? 'ลากิจ' : 'ปฏิบัติงานแทน';
        results.push({
          id: `notif-leave-${lv.id}`,
          title: `คำขอ${leaveLabel}: ${lv.driver?.user?.name || 'พนักงานขับรถ'}`,
          message: `ขอ${leaveLabel}วันที่ ${new Date(lv.date).toLocaleDateString('th-TH')}${lv.reason ? ` (${lv.reason})` : ''}`,
          type: 'driver',
          isRead: false,
          createdAt: lv.createdAt.toISOString(),
          link: currentRole === 'FACULTY_ADMIN' ? '/faculty-admin/drivers' : '/super-admin/drivers',
          badgeText: 'รออนุมัติใบลา'
        });
      });

      // 1d. Bookings for faculty admin / super admin
      const recentBookings = await prisma.booking.findMany({
        where: currentRole === 'FACULTY_ADMIN' 
          ? { OR: [{ targetFacultyId: facultyId }, { requesterId: currentUserId }] }
          : {},
        select: {
          id: true,
          destination: true,
          status: true,
          departureDate: true,
          rejectReason: true,
          targetFacultyId: true,
          requester: {
            select: {
              name: true,
              facultyId: true,
              faculty: { select: { nameTh: true } }
            }
          }
        },
        orderBy: { departureDate: 'desc' },
        take: 8
      });

      recentBookings.forEach(b => {
        const isIncomingBorrow = b.targetFacultyId === facultyId && b.requester?.facultyId !== facultyId;
        const isPending = b.status === 'WAITING_ADMIN' || b.status === 'WAITING_EXEC';
        const isApproved = b.status === 'APPROVED';
        const isRejected = b.status === 'REJECTED';

        let title = `คำขอใช้รถ ${b.id}`;
        let msg = `${b.requester?.name || 'ผู้ขอใช้บริการ'} (${b.requester?.faculty?.nameTh || 'คณะ'}) ขอใช้รถไป ${b.destination}`;
        let type: AppNotification['type'] = 'booking';
        let badge = 'คำขอใหม่';

        if (isIncomingBorrow && isPending) {
          title = `คำขอยืมรถข้ามคณะ ${b.id}`;
          msg = `${b.requester?.faculty?.nameTh || 'คณะอื่น'} ส่งคำขอยืมรถตู้คณะเรา ไป ${b.destination}`;
          type = 'borrow';
          badge = 'ขอยืมรถเรา';
        } else if (isApproved) {
          title = `คำขอ ${b.id} อนุมัติแล้ว`;
          msg = `คำขอเดินทางไป ${b.destination} ได้รับการอนุมัติเรียบร้อยแล้ว`;
          type = 'approved';
          badge = 'อนุมัติแล้ว';
        } else if (isRejected) {
          title = `คำขอ ${b.id} ถูกปฏิเสธ`;
          msg = `คำขอเดินทางไป ${b.destination} ไม่ได้รับอนุมัติ ${b.rejectReason ? `(${b.rejectReason})` : ''}`;
          type = 'rejected';
          badge = 'ปฏิเสธ';
        }

        results.push({
          id: `notif-bk-${b.id}`,
          title,
          message: msg,
          type,
          isRead: false,
          createdAt: b.departureDate.toISOString(),
          link: currentRole === 'FACULTY_ADMIN' ? `/faculty-admin/approvals?id=${b.id}` : `/super-admin/dashboard`,
          badgeText: badge
        });
      });
    } else if (currentRole === 'EXECUTIVE') {
      // Dean / Executive notifications: prioritize WAITING_EXEC requests for their faculty
      const execBookings = await prisma.booking.findMany({
        where: {
          OR: [
            { targetFacultyId: facultyId },
            { requester: { facultyId } }
          ]
        },
        select: {
          id: true,
          destination: true,
          status: true,
          departureDate: true,
          tripType: true,
          requester: {
            select: {
              name: true,
              faculty: { select: { nameTh: true } }
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: 8
      });

      execBookings.forEach(b => {
        const isWaitingExec = b.status === 'WAITING_EXEC';
        const isApproved = b.status === 'APPROVED';
        const isRejected = b.status === 'REJECTED';

        let title = `คำขอรอคณบดีอนุมัติ ${b.id}`;
        let msg = `${b.requester?.name || 'บุคลากร'} ขอใช้รถไป ${b.destination} (${b.tripType || 'เดินทางราชการ'})`;
        let type: AppNotification['type'] = 'booking';
        let badge = 'รอคณบดีอนุมัติ';

        if (!isWaitingExec && isApproved) {
          title = `คำขอ ${b.id} อนุมัติแล้ว`;
          msg = `ภารกิจเดินทางไป ${b.destination} ได้รับการอนุมัติแล้ว`;
          type = 'approved';
          badge = 'อนุมัติแล้ว';
        } else if (!isWaitingExec && isRejected) {
          title = `คำขอ ${b.id} ไม่อนุมัติ`;
          msg = `ภารกิจเดินทางไป ${b.destination} ถูกปฏิเสธ`;
          type = 'rejected';
          badge = 'ไม่อนุมัติ';
        } else if (!isWaitingExec) {
          title = `คำขอ ${b.id} อยู่ระหว่างตรวจสอบ`;
          msg = `คำขอไป ${b.destination} อยู่ระหว่างการตรวจสอบโดยแอดมินคณะ`;
          type = 'info';
          badge = 'รอแอดมินคณะ';
        }

        results.push({
          id: `notif-exec-${b.id}`,
          title,
          message: msg,
          type,
          isRead: false,
          createdAt: b.departureDate.toISOString(),
          link: `/executive/dashboard`,
          badgeText: badge
        });
      });
    } else if (currentRole === 'DRIVER') {
      const now = new Date();
      const recentThreshold = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const driverRecords = await prisma.booking.findMany({
        where: {
          assignedDriver: { userId: currentUserId },
          status: 'APPROVED',
          driverLog: null,
          returnDate: { gte: recentThreshold }
        },
        select: {
          id: true,
          destination: true,
          departureDate: true,
          requester: { select: { name: true } }
        },
        orderBy: { departureDate: 'desc' },
        take: 6
      });

      driverRecords.forEach(b => {
        results.push({
          id: `notif-drv-${b.id}`,
          title: `ภารกิจเดินทาง ${b.id}`,
          message: `คุณได้รับมอบหมายเดินทางไป ${b.destination} (ผู้ขอ: ${b.requester?.name || 'ผู้ขอใช้รถ'})`,
          type: 'driver',
          isRead: false,
          createdAt: b.departureDate.toISOString(),
          link: `/driver/schedule`,
          badgeText: 'ภารกิจคนขับ'
        });
      });
    } else {
      // General USER
      const userBookings = await prisma.booking.findMany({
        where: currentUserId ? { requesterId: currentUserId } : {},
        select: {
          id: true,
          destination: true,
          status: true,
          departureDate: true
        },
        orderBy: { departureDate: 'desc' },
        take: 6
      });

      userBookings.forEach(b => {
        let badge = 'รอพิจารณา';
        let type: AppNotification['type'] = 'booking';
        let msg = `คำขอเดินทางไป ${b.destination} อยู่ระหว่างรอแอดมินพิจารณา`;

        if (b.status === 'WAITING_EXEC') {
          badge = 'รอคณบดีอนุมัติ';
          type = 'booking';
          msg = `คำขอ [${b.id}] เดินทางไป ${b.destination} อยู่ระหว่างรอคณบดีพิจารณาอนุมัติ`;
        } else if (b.status === 'APPROVED') {
          badge = 'อนุมัติแล้ว';
          type = 'approved';
          msg = `คำขอ [${b.id}] เดินทางไป ${b.destination} ได้รับการอนุมัติแล้ว`;
        } else if (b.status === 'REJECTED') {
          badge = 'ปฏิเสธ';
          type = 'rejected';
          msg = `คำขอ [${b.id}] เดินทางไป ${b.destination} ไม่ได้รับอนุมัติ`;
        }

        results.push({
          id: `notif-user-${b.id}`,
          title: `สถานะคำขอ ${b.id}`,
          message: msg,
          type,
          isRead: false,
          createdAt: b.departureDate.toISOString(),
          link: `/user/tracking?id=${b.id}`,
          badgeText: badge
        });
      });
    }

    // 2. Fetch custom DB notifications if any
    try {
      const dbNotifs = await prisma.notification.findMany({
        where: {
          OR: [
            ...(currentRole ? [{ role: currentRole }] : []),
            ...(currentUserId ? [{ userId: currentUserId }] : [])
          ]
        },
        orderBy: { createdAt: 'desc' },
        take: 5
      });

      dbNotifs.forEach(n => {
        results.unshift({
          id: `notif-db-${n.id}`,
          numericId: n.id,
          title: 'แจ้งเตือนระบบ',
          message: n.message,
          type: (n.type as AppNotification['type']) || 'info',
          isRead: n.isRead,
          createdAt: n.createdAt.toISOString(),
          link: currentRole === 'SUPER_ADMIN'
            ? '/super-admin/dashboard'
            : currentRole === 'FACULTY_ADMIN'
            ? '/faculty-admin/dashboard'
            : currentRole === 'EXECUTIVE'
            ? '/executive/dashboard'
            : currentRole === 'DRIVER'
            ? '/driver/dashboard'
            : '/user/tracking',
          badgeText: 'ระบบ'
        });
      });
    } catch {}

    notifsCache[cacheKey] = { data: results, timestamp: Date.now() };
    return results;
  } catch (error) {
    console.error("Failed to fetch notifications:", error);
    return [];
  }
}

export async function markNotificationAsRead(id: number | string) {
  try {
    invalidateNotificationsCache();
    const numId = typeof id === 'number' ? id : parseInt(String(id).replace(/\D/g, ''), 10);
    if (!isNaN(numId)) {
      await prisma.notification.updateMany({
        where: { id: numId },
        data: { isRead: true }
      });
    }
    return { success: true };
  } catch (error) {
    console.error("Failed to mark notification as read:", error);
    return { success: false };
  }
}
