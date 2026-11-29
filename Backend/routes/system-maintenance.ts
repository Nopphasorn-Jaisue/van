import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthUser } from "@/app/actions/auth";

export async function handleListMaintenance() {
  try {
    const user = await getAuthUser();
    let facultyIdFilter: number | undefined;
    
    if (user && (user.role === 'FACULTY_ADMIN' || user.role === 'EXECUTIVE') && user.facultyId) {
      facultyIdFilter = user.facultyId;
    }

    const recordWhere = facultyIdFilter ? { van: { facultyId: facultyIdFilter } } : {};
    const vanWhere = facultyIdFilter ? { facultyId: facultyIdFilter } : {};

    const records = await prisma.maintenanceRecord.findMany({
      where: recordWhere,
      include: { van: true },
      orderBy: { date: "desc" },
    });

    const vans = await prisma.van.findMany({
      where: vanWhere,
      select: { id: true, plate: true, nextCheckMileage: true }
    });

    const now = new Date();
    const firstDayOfYear = new Date(now.getFullYear(), 0, 1);

    const [maintCostAgg, taxInsCostAgg] = await Promise.all([
      prisma.maintenanceRecord.aggregate({
        _sum: { amount: true },
        where: { type: 'MAINTENANCE', date: { gte: firstDayOfYear }, ...recordWhere }
      }),
      prisma.maintenanceRecord.aggregate({
        _sum: { amount: true },
        where: { type: { in: ['TAX', 'INSURANCE'] }, date: { gte: firstDayOfYear }, ...recordWhere }
      })
    ]);

    const kpiCostYTD = maintCostAgg._sum.amount || 0;
    const kpiTaxInsYTD = taxInsCostAgg._sum.amount || 0;

    const pendingRepairs = records
      .filter(r => r.type === 'MAINTENANCE' && r.amount === 0)
      .map(r => ({
        id: r.id,
        date: r.date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }),
        van: r.van.plate,
        detail: r.detail,
      }));

    const maintenanceHistory = records
      .filter(r => r.type === 'MAINTENANCE')
      .map(r => {
        const typeStr = "ตรวจสภาพ";
        const typeColor = "bg-blue-50 text-blue-600 border-blue-100";
        const p = r.van.plate.trim().split(/\s+/);
        const province = p.length > 1 ? p.slice(1).join(' ') : 'พะเยา';

        return {
          id: `M-${r.id.toString().padStart(3, '0')}`,
          date: r.date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' }) + " " + r.date.toLocaleTimeString('th-TH', { hour: '2-digit', minute:'2-digit' }),
          van: r.van.plate,
          province: province,
          type: typeStr,
          typeColor: typeColor,
          detail: r.detail,
        };
      });

    const upcomingDueItems: Array<{
      id: number;
      title: string;
      dueDate: string;
      daysLeft: string;
      iconType: string;
    }> = [];

    const mappedVans = vans.map(v => ({ id: v.id.toString(), plate: v.plate }));

    return NextResponse.json({
      success: true,
      maintenanceHistory,
      pendingRepairs,
      upcomingDueItems,
      vans: mappedVans,
      kpiCostYTD,
      kpiTaxInsYTD,
      facultyVan: vans.length > 0 ? { plate: vans[0].plate, status: 'พร้อมใช้งาน' } : null
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function handleCreateMaintenance(request: Request) {
  try {
    const user = await getAuthUser();
    if (!user || !['SUPER_ADMIN', 'FACULTY_ADMIN', 'DRIVER'].includes(user.role)) {
      return NextResponse.json({ success: false, error: "Unauthorized: คุณไม่มีสิทธิ์บันทึกข้อมูลซ่อมบำรุง" }, { status: 403 });
    }

    const body = await request.json();
    const vanId = parseInt(body.vanId, 10);
    if (isNaN(vanId)) {
      return NextResponse.json({ success: false, error: "รหัสรถตู้ไม่ถูกต้อง" }, { status: 400 });
    }

    if (user.role === 'FACULTY_ADMIN' || user.role === 'DRIVER') {
      const van = await prisma.van.findUnique({ where: { id: vanId } });
      if (!van || (user.facultyId && van.facultyId !== user.facultyId)) {
        return NextResponse.json({ success: false, error: "คุณไม่มีสิทธิ์บันทึกข้อมูลซ่อมบำรุงสำหรับรถของคณะอื่น" }, { status: 403 });
      }
    }

    // Body: { vanId: '1', date: '2024-07-23', type: 'MAINTENANCE', detail: '...', amount: 2500, garage: '...' }
    const date = body.date ? new Date(body.date) : new Date();
    
    const record = await prisma.maintenanceRecord.create({
      data: {
        vanId,
        date,
        type: body.type || 'MAINTENANCE', // 'MAINTENANCE', 'TAX', 'INSURANCE'
        detail: body.detail || '-',
        amount: parseFloat(body.amount) || 0,
        garage: body.garage || null
      }
    });

    return NextResponse.json({ success: true, record });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function handleUpdateMaintenance(request: Request) {
  try {
    const user = await getAuthUser();
    if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'FACULTY_ADMIN')) {
      return NextResponse.json({ success: false, error: "Unauthorized: คุณไม่มีสิทธิ์แก้ไขข้อมูลซ่อมบำรุง" }, { status: 403 });
    }

    const body = await request.json();
    const { id, amount, garage } = body;
    
    if (!id || amount === undefined) {
      return NextResponse.json({ success: false, error: "Missing required fields" }, { status: 400 });
    }

    const recordId = parseInt(id, 10);
    const existing = await prisma.maintenanceRecord.findUnique({
      where: { id: recordId },
      include: { van: true }
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "ไม่พบรายการซ่อมบำรุง" }, { status: 404 });
    }
    if (user.role === 'FACULTY_ADMIN' && user.facultyId && existing.van.facultyId !== user.facultyId) {
      return NextResponse.json({ success: false, error: "คุณไม่มีสิทธิ์แก้ไขรายการซ่อมบำรุงของคณะอื่น" }, { status: 403 });
    }

    const record = await prisma.maintenanceRecord.update({
      where: { id: recordId },
      data: {
        amount: parseFloat(amount) || 0,
        garage: garage || null,
        date: new Date(), // Update the date to when it was actually repaired
      }
    });

    return NextResponse.json({ success: true, record });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}

export async function handleDeleteMaintenance(request: Request) {
  try {
    const user = await getAuthUser();
    if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'FACULTY_ADMIN')) {
      return NextResponse.json({ success: false, error: "Unauthorized: คุณไม่มีสิทธิ์ลบข้อมูลซ่อมบำรุง" }, { status: 403 });
    }

    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    
    if (!id) {
      return NextResponse.json({ success: false, error: "Missing ID" }, { status: 400 });
    }

    const recordId = parseInt(id, 10);
    const existing = await prisma.maintenanceRecord.findUnique({
      where: { id: recordId },
      include: { van: true }
    });
    if (!existing) {
      return NextResponse.json({ success: false, error: "ไม่พบรายการซ่อมบำรุง" }, { status: 404 });
    }
    if (user.role === 'FACULTY_ADMIN' && user.facultyId && existing.van.facultyId !== user.facultyId) {
      return NextResponse.json({ success: false, error: "คุณไม่มีสิทธิ์ลบรายการซ่อมบำรุงของคณะอื่น" }, { status: 403 });
    }

    await prisma.maintenanceRecord.delete({
      where: { id: recordId }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
