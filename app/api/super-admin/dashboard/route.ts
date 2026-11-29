import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/app/actions/auth';
import { getEmergencyReports, getDailyInspections } from '@/Backend/services/inspection-store';
import { invalidateNotificationsCache } from '@/app/actions/notifications';

export async function GET() {
  try {
    const user = await getAuthUser();
    if (user && user.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const totalVans = await prisma.van.count({ where: { isActive: true } });

    const facultiesWithVans = await prisma.van.groupBy({
      by: ['facultyId'],
      where: { isActive: true },
    });
    const totalFaculties = facultiesWithVans.length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const activeMissions = await prisma.booking.count({
      where: {
        status: 'APPROVED',
        departureDate: { lte: tomorrow },
        returnDate: { gte: today },
      }
    });

    const utilizationPercent = totalVans > 0 ? Math.round((activeMissions / totalVans) * 100) : 0;

    // Fetch real driver emergency reports, failed inspections, and pending bookings across faculties
    const drivers = await prisma.driver.findMany({
      include: {
        user: true,
        assignedVan: true,
        faculty: true
      }
    });
    const driverMap = new Map(drivers.map(d => [d.id, d]));

    const maintenanceAlerts: Array<{
      plate: string;
      faculty: string;
      type: string;
      issue: string;
      dueDate: string;
      urgency: string;
    }> = [];

    // 1. Active Emergency Reports
    const emergencies = getEmergencyReports().filter(e => e.status !== 'RESOLVED');
    emergencies.forEach(emg => {
      const drv = driverMap.get(emg.driverId);
      maintenanceAlerts.push({
        plate: drv?.assignedVan?.plate || `คนขับ: ${drv?.user?.name || emg.driverId}`,
        faculty: drv?.faculty?.nameTh || 'ส่วนกลาง',
        type: 'EMERGENCY',
        issue: `เหตุฉุกเฉิน [${emg.issueType}]: ${emg.detail}${emg.location ? ` (${emg.location})` : ''}`,
        dueDate: emg.status === 'ACKNOWLEDGED' ? 'แอดมินรับทราบแล้ว' : 'แจ้งเหตุด่วนวันนี้',
        urgency: 'critical'
      });
    });

    // 2. Failed Pre-Trip Inspections Today
    const todayStr = new Date().toISOString().slice(0, 10);
    const failedInspections = getDailyInspections().filter(i => i.date === todayStr && !i.passed);
    failedInspections.forEach(insp => {
      const drv = driverMap.get(insp.driverId);
      maintenanceAlerts.push({
        plate: insp.vanPlate || drv?.assignedVan?.plate || 'รถตู้ประจำคณะ',
        faculty: drv?.faculty?.nameTh || 'ส่วนกลาง',
        type: 'INSPECTION',
        issue: `ตรวจเช็กรถประจำวันพบจุดผิดปกติ${insp.notes ? `: ${insp.notes}` : ''}`,
        dueDate: 'ตรวจพบวันนี้',
        urgency: 'high'
      });
    });

    // 3. Pending Bookings Waiting for Approval across faculties
    const pendingBookings = await prisma.booking.findMany({
      where: {
        status: { in: ['WAITING_ADMIN', 'WAITING_EXEC'] }
      },
      include: {
        targetFaculty: true,
        requester: true
      },
      orderBy: { departureDate: 'asc' },
      take: 8
    });

    pendingBookings.forEach(bk => {
      const depStr = new Date(bk.departureDate).toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      maintenanceAlerts.push({
        plate: `คำขอ #${bk.id}`,
        faculty: bk.targetFaculty?.nameTh || 'ไม่ระบุคณะ',
        type: 'BOOKING',
        issue: `ขอใช้รถไป ${bk.destination} (ผู้ขอ: ${bk.requester?.name || '-'})`,
        dueDate: bk.status === 'WAITING_EXEC' ? `รอคณบดีอนุมัติ (เดินทาง ${depStr})` : `รอแอดมินคณะอนุมัติ (เดินทาง ${depStr})`,
        urgency: bk.status === 'WAITING_EXEC' ? 'high' : 'normal'
      });
    });

    return NextResponse.json({
      totalVans,
      totalFaculties,
      activeMissions,
      utilizationPercent,
      maintenanceAlerts
    });
  } catch (error) {
    console.error('Super Admin Dashboard API Error:', error);
    return NextResponse.json({ 
      totalVans: 3,
      totalFaculties: 3,
      activeMissions: 0,
      utilizationPercent: 0,
      maintenanceAlerts: []
    });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getAuthUser();
    const body = await request.json();
    const { faculty, plate, issue, message } = body;

    const finalMessage = message || `แจ้งเตือนจากผู้ดูแลระบบกลาง (${plate} - ${faculty}): ${issue}`;

    await prisma.notification.create({
      data: {
        role: 'FACULTY_ADMIN',
        type: 'urgent',
        message: finalMessage
      }
    });

    await prisma.auditLog.create({
      data: {
        action: 'ส่งแจ้งเตือนด่วนถึงแอดมินคณะ',
        target: `${faculty} (${plate})`,
        type: 'warning',
        userId: typeof user?.id === 'number' ? user.id : undefined
      }
    }).catch(() => {});

    await invalidateNotificationsCache();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to send notification to faculty admin:', error);
    return NextResponse.json({ success: false, error: 'Failed to send notification' }, { status: 500 });
  }
}
