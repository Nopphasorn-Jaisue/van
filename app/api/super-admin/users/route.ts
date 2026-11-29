import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    try {
      const rawUsers = await prisma.$queryRaw<Array<{
        id: number;
        name: string;
        email: string;
        phone: string | null;
        avatar: string | null;
        role: "SUPER_ADMIN" | "FACULTY_ADMIN" | "EXECUTIVE" | "DRIVER" | "USER";
        facultyName: string | null;
        driverPhone: string | null;
      }>>`
        SELECT 
          u.id,
          u.name,
          u.email,
          u.phone,
          CASE WHEN length(u.avatar) > 50000 THEN NULL ELSE u.avatar END AS avatar,
          u.role,
          f.name_th AS "facultyName",
          d.phone AS "driverPhone"
        FROM users u
        LEFT JOIN faculties f ON f.id = u.faculty_id
        LEFT JOIN drivers d ON d.user_id = u.id
        ORDER BY u.id DESC;
      `;

      if (rawUsers && rawUsers.length > 0) {
        const mappedUsers = rawUsers.map(u => ({
          id: u.id,
          avatar: u.avatar || null,
          name: u.name,
          faculty: u.facultyName || "ศูนย์จัดการระบบส่วนกลาง",
          role: u.role,
          email: u.email,
          phone: u.phone || (u.role === 'DRIVER' ? u.driverPhone : null) || "-",
          status: "ACTIVE",
          lastLogin: "เข้าใช้งานแล้ว"
        }));
        return NextResponse.json({ users: mappedUsers });
      }
    } catch (dbErr) {
      console.warn("Prisma users fetch notice:", dbErr);
    }

    return NextResponse.json({ users: [] });

  } catch (error) {
    console.error('Super Admin Users API Error:', error);
    return NextResponse.json({ users: [] });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, email, phone, role, faculty } = body;
    if (!name || !email) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    let facultyId: number;
    if (role === 'SUPER_ADMIN') {
      let defaultFaculty = await prisma.faculty.findFirst({ where: { nameTh: 'ศูนย์จัดการระบบส่วนกลาง' } });
      if (!defaultFaculty) {
        defaultFaculty = await prisma.faculty.create({ data: { nameTh: 'ศูนย์จัดการระบบส่วนกลาง' } });
      }
      facultyId = defaultFaculty.id;
    } else {
      let facultyRecord = await prisma.faculty.findFirst({ where: { nameTh: faculty } });
      if (!facultyRecord) {
        facultyRecord = await prisma.faculty.create({ data: { nameTh: faculty || 'ทั่วไป' } });
      }
      facultyId = facultyRecord.id;
    }

    // Rule: Each faculty can only have 1 FACULTY_ADMIN
    if (role === 'FACULTY_ADMIN') {
      const existingAdmin = await prisma.user.findFirst({
        where: { facultyId, role: 'FACULTY_ADMIN' }
      });
      if (existingAdmin) {
        // Demote existing admin to USER so faculty strictly has only 1 admin
        await prisma.user.update({
          where: { id: existingAdmin.id },
          data: { role: 'USER' }
        });
      }
    }

    const createdUser = await prisma.user.create({
      data: {
        name,
        email,
        phone: phone || null,
        role: role || 'USER',
        facultyId
      }
    });

    if (role === 'DRIVER') {
      try {
        await prisma.driver.create({
          data: {
            userId: createdUser.id,
            facultyId: facultyId,
            phone: phone || "-",
            age: 35,
            type: "PRIMARY",
            isActive: true
          }
        });
      } catch (dErr) {
        console.warn("Notice creating driver profile:", dErr);
      }
    }

    return NextResponse.json({ success: true, user: createdUser });
  } catch (error: unknown) {
    console.error('Failed to create user:', error);
    return NextResponse.json({ success: false, error: 'Failed to create user' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { id, name, email, phone, role, faculty } = body;
    if (!id || !name || !email) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    let facultyId: number;
    if (role === 'SUPER_ADMIN') {
      let defaultFaculty = await prisma.faculty.findFirst({ where: { nameTh: 'ศูนย์จัดการระบบส่วนกลาง' } });
      if (!defaultFaculty) {
        defaultFaculty = await prisma.faculty.create({ data: { nameTh: 'ศูนย์จัดการระบบส่วนกลาง' } });
      }
      facultyId = defaultFaculty.id;
    } else {
      let facultyRecord = await prisma.faculty.findFirst({ where: { nameTh: faculty } });
      if (!facultyRecord) {
        facultyRecord = await prisma.faculty.create({ data: { nameTh: faculty || 'ทั่วไป' } });
      }
      facultyId = facultyRecord.id;
    }

    const targetUserId = Number(id);
    const existingUser = await prisma.user.findUnique({ where: { id: targetUserId } });
    const targetName = name || existingUser?.name || 'ผู้ใช้งาน';
    const targetEmail = email || existingUser?.email || '';
    const targetPhone = phone !== undefined ? phone : existingUser?.phone;
    const targetRole = role || existingUser?.role || 'USER';
    const targetFacultyId = facultyId || existingUser?.facultyId || 1;

    // Rule: Each faculty can only have 1 FACULTY_ADMIN
    if (targetRole === 'FACULTY_ADMIN') {
      const existingAdmin = await prisma.user.findFirst({
        where: { facultyId: targetFacultyId, role: 'FACULTY_ADMIN', id: { not: targetUserId } }
      });
      if (existingAdmin) {
        // Demote previous admin to USER to guarantee strictly 1 FACULTY_ADMIN per faculty
        await prisma.user.update({
          where: { id: existingAdmin.id },
          data: { role: 'USER' }
        });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        name: targetName,
        email: targetEmail,
        phone: targetPhone || null,
        role: targetRole,
        facultyId: targetFacultyId
      }
    });

    if (role === 'DRIVER') {
      try {
        const existingDriver = await prisma.driver.findFirst({ where: { userId: updatedUser.id } });
        if (!existingDriver) {
          await prisma.driver.create({
            data: {
              userId: updatedUser.id,
              facultyId: facultyId,
              phone: targetPhone || "-",
              age: 35,
              type: "PRIMARY",
              isActive: true
            }
          });
        } else {
          await prisma.driver.update({
            where: { id: existingDriver.id },
            data: { 
              facultyId: facultyId,
              phone: targetPhone || existingDriver.phone || "-"
            }
          });
        }
      } catch (dErr) {
        console.warn("Notice updating driver profile:", dErr);
      }
    }

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (error: unknown) {
    console.error('Failed to update user:', error);
    return NextResponse.json({ success: false, error: 'Failed to update user' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    let id = searchParams.get('id');
    if (!id) {
      try {
        const body = await request.json();
        if (body?.id) id = String(body.id);
      } catch {}
    }
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing user ID' }, { status: 400 });
    }

    const userId = Number(id);
    if (!isNaN(userId)) {
      try {
        await prisma.$transaction(async (tx) => {
          // If the user has a driver profile, detach assigned bookings and clean up driver logs first
          const driverProfile = await tx.driver.findUnique({ where: { userId } });
          if (driverProfile) {
            await tx.booking.updateMany({
              where: { assignedDriverId: driverProfile.id },
              data: { assignedDriverId: null }
            });
            await tx.driverLog.deleteMany({
              where: { driverId: driverProfile.id }
            });
            await tx.driver.delete({
              where: { id: driverProfile.id }
            });
          }

          // Delete related bookings requested by this user
          await tx.booking.deleteMany({
            where: { requesterId: userId }
          });
          // Delete the user
          await tx.user.delete({
            where: { id: userId }
          });
        });
      } catch (dbError: unknown) {
        if (typeof dbError === 'object' && dbError !== null && 'code' in dbError) {
          const code = (dbError as { code: string }).code;
          // P2025: Record to delete does not exist
          if (code === 'P2025') {
            console.warn('User not found in DB, might be mock data. Continuing...');
          } 
          // P2003: Foreign key constraint failed
          else if (code === 'P2003') {
            return NextResponse.json({ 
              success: false, 
              error: 'ไม่สามารถลบผู้ใช้งานได้ เนื่องจากมีข้อมูลที่เกี่ยวข้องผูกพันอยู่ (เช่น ประวัติการจอง หรือข้อมูลคนขับ)' 
            }, { status: 400 });
          } else {
            throw dbError;
          }
        } else {
          throw dbError; // Rethrow other errors
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('Failed to delete user:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete user' }, { status: 500 });
  }
}
