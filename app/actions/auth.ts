"use server"
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { 
  signToken as signTokenUtil, 
  verifyToken as verifyTokenUtil, 
  getAuthUser as getAuthUserUtil,
  type AuthUserType
} from "@/lib/auth-util";

export async function signToken(payload: Record<string, unknown>) {
  return await signTokenUtil(payload);
}

export async function verifyToken(token: string) {
  return await verifyTokenUtil(token);
}

export async function getAuthUser(): Promise<AuthUserType | null> {
  return await getAuthUserUtil();
}

export async function setMockSession(role: string, email?: string) {
  const cookieStore = await cookies();
  
  let dbUser = email ? await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    include: { faculty: true }
  }) : null;

  if (!dbUser) {
    // Security: Prevent arbitrary account creation or role escalation when an email does not exist in DB
    if (email) {
      throw new Error("ไม่พบบัญชีผู้ใช้งานนี้ในระบบฐานข้อมูล");
    }
    const safeRole = (process.env.NODE_ENV === "production" ? "USER" : role) as import("@prisma/client").Role;
    const mockEmail = `mock.${safeRole.toLowerCase()}@up.ac.th`;
    dbUser = await prisma.user.findUnique({
      where: { email: mockEmail },
      include: { faculty: true }
    });
    
    if (!dbUser) {
      const fallbackFaculty = await prisma.faculty.findFirst() || await prisma.faculty.create({ data: { nameTh: 'ศูนย์จัดการระบบส่วนกลาง' } });
      dbUser = await prisma.user.create({
        data: {
          email: mockEmail,
          name: safeRole === 'DRIVER' ? "พนักงานขับรถ ทดสอบ" : safeRole === 'USER' ? "ผู้ใช้งานทั่วไป ทดสอบ" : "ผู้ดูแลระบบ ทดสอบ",
          role: safeRole,
          facultyId: fallbackFaculty.id,
        },
        include: { faculty: true }
      });
    }
  }

  // Generate JWT token containing essential user info (always use DB user's real role, never client-supplied role)
  const token = await signToken({
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role,
    facultyId: dbUser.facultyId,
    faculty: dbUser.faculty
  });

  // Set the token as a cookie
  cookieStore.set("auth_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 // 1 day
  });

  // Keep these for backward compatibility if needed temporarily
  cookieStore.set("mock_role", dbUser.role, { path: "/", maxAge: 60 * 60 * 24 });
  if (dbUser.email) {
    cookieStore.set("mock_email", dbUser.email, { path: "/", maxAge: 60 * 60 * 24 });
  }
}

export async function clearSession() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  cookieStore.delete("auth_token");
  cookieStore.delete("mock_role");
  cookieStore.delete("mock_email");
}



export async function getRoleByEmail(email: string) {
  const dbUser = await prisma.user.findUnique({
    where: { email },
    select: { role: true }
  });
  return dbUser?.role || null;
}
