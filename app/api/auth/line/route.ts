import { NextRequest, NextResponse } from "next/server";
import { verifyLineSession, linkLineAccount, unlinkLineAccount } from "@/app/actions/line-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, lineUserId, email, lineDisplayName, userId } = body;

    if (action === "verify") {
      const result = await verifyLineSession(lineUserId);
      return NextResponse.json(result);
    }

    if (action === "link") {
      const result = await linkLineAccount({ lineUserId, email, lineDisplayName });
      return NextResponse.json(result);
    }

    if (action === "unlink") {
      const result = await unlinkLineAccount(Number(userId));
      return NextResponse.json(result);
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Internal server error" }, { status: 500 });
  }
}
