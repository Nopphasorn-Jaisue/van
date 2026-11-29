"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { XCircle, Loader2 } from "lucide-react";

export default function CancelBookingButton({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [isCancelling, setIsCancelling] = useState(false);

  const handleCancel = async () => {
    if (!window.confirm(`ยืนยันการยกเลิกคำขอใช้รถตู้ #${bookingId} ใช่หรือไม่?`)) return;
    setIsCancelling(true);
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CANCELLED",
          cancellationReason: "ผู้ขอใช้บริการยกเลิกคำขอด้วยตนเอง"
        })
      });
      if (res.ok) {
        router.refresh();
      } else {
        alert("ไม่สามารถยกเลิกคำขอได้ กรุณาลองใหม่อีกครั้ง");
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <button
      type="button"
      disabled={isCancelling}
      onClick={handleCancel}
      className="w-full py-2.5 px-4 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
    >
      {isCancelling ? (
        <>
          <Loader2 size={14} className="animate-spin" /> กำลังยกเลิกคำขอ...
        </>
      ) : (
        <>
          <XCircle size={14} /> ยกเลิกคำขอใช้รถ
        </>
      )}
    </button>
  );
}
