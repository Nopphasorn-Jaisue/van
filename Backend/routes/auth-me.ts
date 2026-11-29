import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth-util";
import { prisma } from "@/lib/prisma";


export async function handleGetCurrentUser() {
  try {
    const user = await getAuthUser();
    if (!user) {
      return NextResponse.json({
        authenticated: false,
        role: "USER",
        email: null,
        fullName: null,
        name: "ผู้ขอใช้บริการ",
        faculty: "คณะเทคโนโลยีสารสนเทศและการสื่อสาร",
        facultyId: 1
      });
    }

    // Fetch latest avatar & profile info from DB if not present in lightweight JWT
    let dbAvatar: string | null = user.avatar || null;
    if (!dbAvatar && user.id) {
      const dbRecord = await prisma.user.findUnique({
        where: { id: Number(user.id) },
        select: { avatar: true }
      }).catch(() => null);
      if (dbRecord?.avatar) dbAvatar = dbRecord.avatar;
    }

    const facultyName = user.faculty?.nameTh || "คณะเทคโนโลยีสารสนเทศและการสื่อสาร";
    return NextResponse.json({
      authenticated: true,
      id: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
      fullName: user.name,
      facultyId: user.facultyId,
      faculty: facultyName,
      facultyName: facultyName,
      avatar: dbAvatar,
      user: {
        id: user.id,
        role: user.role,
        email: user.email,
        name: user.name,
        facultyId: user.facultyId,
        faculty: facultyName,
        facultyName: facultyName,
        avatar: dbAvatar
      }
    });
  } catch {
    return NextResponse.json({
      authenticated: false,
      role: "USER",
      email: null,
      name: "ผู้ขอใช้บริการ",
      faculty: "คณะเทคโนโลยีสารสนเทศและการสื่อสาร",
      facultyId: 1,
      user: null
    });
  }
}
