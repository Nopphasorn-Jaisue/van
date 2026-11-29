"use server";

import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";
import { signToken } from "@/lib/auth-util";
import { sendLinePushMessage } from "@/lib/line";

export interface LineVerifyResult {
  success: boolean;
  linked: boolean;
  user?: {
    id: number;
    name: string;
    email: string;
    role: string;
    facultyId: number;
    facultyName?: string;
  };
  error?: string;
}

/**
 * ตรวจสอบสถานะการเชื่อมต่อ LINE Account
 * หากมี lineUserId ในระบบแล้ว จะสร้าง JWT auth_token cookie ให้ทันที
 */
export async function verifyLineSession(lineUserId: string): Promise<LineVerifyResult> {
  if (!lineUserId || typeof lineUserId !== "string") {
    return { success: false, linked: false, error: "lineUserId ไม่ถูกต้อง" };
  }

  try {
    const dbUser = await prisma.user.findUnique({
      where: { lineUserId: lineUserId.trim() },
      include: { faculty: true },
    });

    if (!dbUser) {
      return { success: true, linked: false };
    }

    // สร้าง JWT session cookie
    const token = await signToken({
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role,
      facultyId: dbUser.facultyId,
      faculty: dbUser.faculty,
    });

    const cookieStore = await cookies();
    cookieStore.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 วันสำหรับการใช้งานผ่าน LINE LIFF
    });

    cookieStore.set("mock_role", dbUser.role, { path: "/", maxAge: 60 * 60 * 24 * 30 });
    if (dbUser.email) {
      cookieStore.set("mock_email", dbUser.email, { path: "/", maxAge: 60 * 60 * 24 * 30 });
    }

    return {
      success: true,
      linked: true,
      user: {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role: dbUser.role,
        facultyId: dbUser.facultyId,
        facultyName: dbUser.faculty?.nameTh,
      },
    };
  } catch (err: any) {
    console.error("[LINE Auth] verifyLineSession error:", err);
    return { success: false, linked: false, error: err?.message || "เกิดข้อผิดพลาดในการตรวจสอบระบบ" };
  }
}

/**
 * ผูกบัญชี LINE กับบัญชีผู้ใช้งานในระบบ (University Account)
 */
export async function linkLineAccount(params: {
  lineUserId: string;
  email: string;
  lineDisplayName?: string;
}): Promise<LineVerifyResult> {
  const { lineUserId, email, lineDisplayName } = params;

  if (!lineUserId || !email) {
    return { success: false, linked: false, error: "กรุณาระบุข้อมูล LINE ID และอีเมลให้ครบถ้วน" };
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();

    // ค้นหาผู้ใช้จากอีเมลในระบบ
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { faculty: true },
    });

    if (!existingUser) {
      return {
        success: false,
        linked: false,
        error: `ไม่พบบัญชีอีเมล "${normalizedEmail}" ในระบบ กรุณาตรวจสอบอีเมลมหาวิทยาลัยพะเยาของคุณ`,
      };
    }

    // อัปเดตผูก lineUserId
    const updatedUser = await prisma.user.update({
      where: { id: existingUser.id },
      data: { lineUserId: lineUserId.trim() },
      include: { faculty: true },
    });

    // สร้าง JWT session cookie
    const token = await signToken({
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role,
      facultyId: updatedUser.facultyId,
      faculty: updatedUser.faculty,
    });

    const cookieStore = await cookies();
    cookieStore.set("auth_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 วัน
    });

    cookieStore.set("mock_role", updatedUser.role, { path: "/", maxAge: 60 * 60 * 24 * 30 });
    cookieStore.set("mock_email", updatedUser.email, { path: "/", maxAge: 60 * 60 * 24 * 30 });

    // ส่งข้อความยืนยันการผูกบัญชีสำเร็จผ่าน LINE
    await sendLinePushMessage(lineUserId.trim(), [
      {
        type: "text",
        text: `🎉 ผูกบัญชีสำเร็จ!\nยินดีต้อนรับคุณ ${updatedUser.name} (${updatedUser.role})\nสังกัด: ${updatedUser.faculty?.nameTh || "มหาวิทยาลัยพะเยา"}\n\nคุณสามารถใช้งานระบบจองรถตู้ผ่าน LINE LIFF ได้ทันทีโดยไม่ต้องเข้าสู่ระบบซ้ำอีกต่อไปครับ`,
      },
    ]);

    return {
      success: true,
      linked: true,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        facultyId: updatedUser.facultyId,
        facultyName: updatedUser.faculty?.nameTh,
      },
    };
  } catch (err: any) {
    console.error("[LINE Auth] linkLineAccount error:", err);
    return { success: false, linked: false, error: err?.message || "ไม่สามารถผูกบัญชีได้" };
  }
}

/**
 * ยกเลิกการผูกบัญชี LINE (Unlink)
 */
export async function unlinkLineAccount(userId: number): Promise<{ success: boolean; error?: string }> {
  try {
    await prisma.user.update({
      where: { id: userId },
      data: { lineUserId: null },
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "ไม่สามารถยกเลิกการผูกบัญชีได้" };
  }
}
