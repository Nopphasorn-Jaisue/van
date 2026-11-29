"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

function safeRevalidate(path: string) {
  try {
    revalidatePath(path);
  } catch {
    // Non-request context fallback
  }
}

interface TripLegInput {
  deptDate: string;
  deptTime: string;
  passenger: string;
  destination: string;
  startMileage: string;
  returnDate: string;
  returnTime: string;
  endMileage: string;
  remark?: string;
}

interface DriverLogData {
  mileageStart: number | string;
  mileageEnd: number | string;
  totalDistance: number | string;
  fuelRemark?: string;
  imgStartUrl?: string;
  imgEndUrl?: string;
  legs: TripLegInput[];
}

interface ExpenseData {
  category: string;
  amount: number | string;
  remark?: string;
}

import { 
  checkMultiDayTrip, 
  calculateTripWorkProfile, 
  MAX_DAILY_HOURS, 
  MAX_WEEKLY_HOURS, 
  MIN_REST_HOURS 
} from "@/lib/trip-calculation";
import { getStoredCalendarEvents, updateStoredCalendarEvent } from "@/Backend/services/calendar-store";
import { 
  getTodayInspectionByDriver, 
  saveDailyInspectionRecord, 
  saveEmergencyReport,
  getDailyInspections,
  getEmergencyReports,
  updateEmergencyReportStatus
} from "@/Backend/services/inspection-store";
import { invalidateNotificationsCache } from "@/app/actions/notifications";
import type { 
  DailyInspectionItemStatus, 
  DriverSafetyDutyInfo 
} from "@/lib/driver-types";

export async function getDriverSafetyDutyMetrics(driverId: number): Promise<{ success: boolean; data?: DriverSafetyDutyInfo; error?: string }> {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 3600 * 1000);

    const bookings = await prisma.booking.findMany({
      where: {
        assignedDriverId: driverId,
        OR: [
          { status: "APPROVED" },
          { driverLog: { isNot: null } }
        ]
      },
      orderBy: { departureDate: "asc" }
    });

    let todayDutyHours = 0;
    let weeklyDutyHours = 0;
    let lastTripEndDate: Date | null = null;

    for (const b of bookings) {
      const dep = new Date(b.departureDate);
      const ret = new Date(b.returnDate);
      if (isNaN(dep.getTime()) || isNaN(ret.getTime())) continue;

      const profile = calculateTripWorkProfile(dep, ret);

      // Check if touches today
      if (dep < tomorrow && ret >= today) {
        const startToday = Math.max(dep.getTime(), today.getTime());
        const endToday = Math.min(ret.getTime(), tomorrow.getTime());
        const hoursToday = Math.max(0, (endToday - startToday) / (3600 * 1000));
        todayDutyHours += hoursToday;
      }

      // Check rolling 7 days
      if (ret >= sevenDaysAgo && dep < tomorrow) {
        weeklyDutyHours += profile.totalWorkHours;
      }

      // Find last trip that completed before today
      if (ret < today) {
        if (!lastTripEndDate || ret > lastTripEndDate) {
          lastTripEndDate = ret;
        }
      }
    }

    let restHours = 999;
    if (lastTripEndDate) {
      restHours = Math.max(0, (Date.now() - lastTripEndDate.getTime()) / (3600 * 1000));
    }

    let safetyStatus: 'SAFE' | 'WARNING' | 'REST_CONFLICT' | 'OVER_LIMIT' = 'SAFE';
    let safetyBadgeText = "พร้อมปฏิบัติงาน (พักผ่อนเพียงพอตามเกณฑ์ Model v5)";

    if (restHours < MIN_REST_HOURS) {
      safetyStatus = 'REST_CONFLICT';
      safetyBadgeText = `พักผ่อนไม่ถึงเกณฑ์ขั้นต่ำ 10 ชม. (พักไปแล้ว ${restHours.toFixed(1)} ชม.)`;
    } else if (todayDutyHours > MAX_DAILY_HOURS || weeklyDutyHours > MAX_WEEKLY_HOURS) {
      safetyStatus = 'OVER_LIMIT';
      safetyBadgeText = todayDutyHours > MAX_DAILY_HOURS
        ? `เกินขีดจำกัดชั่วโมงขับขี่รายวัน (${todayDutyHours.toFixed(1)}/14 ชม.)`
        : `เกินขีดจำกัดสะสม 7 วัน (${weeklyDutyHours.toFixed(1)}/72 ชม.)`;
    } else if (weeklyDutyHours > 50 || todayDutyHours > 10) {
      safetyStatus = 'WARNING';
      safetyBadgeText = `ภาระงานสะสมสูง (${weeklyDutyHours.toFixed(1)}/72 ชม.)`;
    }

    return {
      success: true,
      data: {
        safetyStatus,
        safetyBadgeText,
        todayDutyHours: Number(todayDutyHours.toFixed(1)),
        weeklyDutyHours: Number(weeklyDutyHours.toFixed(1)),
        restHours: Number(restHours.toFixed(1)),
        dailyHoursRemaining: Number(Math.max(0, MAX_DAILY_HOURS - todayDutyHours).toFixed(1)),
        weeklyHoursRemaining: Number(Math.max(0, MAX_WEEKLY_HOURS - weeklyDutyHours).toFixed(1)),
        isRestSufficient: restHours >= MIN_REST_HOURS,
        maxDailyLimit: MAX_DAILY_HOURS,
        maxWeeklyLimit: MAX_WEEKLY_HOURS,
        minRestLimit: MIN_REST_HOURS
      }
    };
  } catch (error) {
    console.error("Error calculating driver safety metrics:", error);
    return {
      success: false,
      error: "Failed to calculate driver safety metrics"
    };
  }
}

export async function getDriverDashboardData(driverId: number) {
  try {
    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      include: {
        user: true,
        assignedVan: true,
        faculty: {
          include: {
            vans: true
          }
        }
      }
    });

    let activeDriver = driver;
    if (!activeDriver) {
      activeDriver = await prisma.driver.findFirst({
        include: {
          user: true,
          assignedVan: true,
          faculty: {
            include: {
              vans: true
            }
          }
        }
      });
    }

    if (!activeDriver) {
      return { success: false, error: "Driver not found" };
    }
    const resolvedDriverId = activeDriver.id;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Helper to get Year & Month in Asia/Bangkok (+07:00)
    const getBangkokYearMonth = (date: Date) => {
      const bangkokTime = new Date(date.getTime() + 7 * 60 * 60 * 1000);
      return {
        year: bangkokTime.getUTCFullYear(),
        month: bangkokTime.getUTCMonth()
      };
    };

    const currentBangkokYM = getBangkokYearMonth(new Date());

    const bookings = await prisma.booking.findMany({
      where: {
        assignedDriverId: resolvedDriverId,
        OR: [
          { status: "APPROVED" },
          { driverLog: { isNot: null } }
        ]
      },
      include: {
        requester: true,
        targetFaculty: true,
        driverLog: true
      },
      orderBy: {
        departureDate: 'asc'
      }
    });

    // Find today's active or scheduled trip (supports multi-day trip active today)
    const todaysTrip = bookings.find((b) => {
      const dep = new Date(b.departureDate);
      const ret = new Date(b.returnDate);
      return dep < tomorrow && ret >= today;
    });

    // Find upcoming trips (departing tomorrow or later)
    const upcomingTrips = bookings.filter((b) => 
      new Date(b.departureDate) >= tomorrow
    );

    // Calculate completed bookings in current month
    const thisMonthCompletedBookings = bookings.filter((b) => {
      if (!b.driverLog) return false;
      const tripDate = b.departureDate ? new Date(b.departureDate) : new Date(b.driverLog.createdAt);
      const bBangkokYM = getBangkokYearMonth(tripDate);
      return bBangkokYM.year === currentBangkokYM.year && bBangkokYM.month === currentBangkokYM.month;
    });
    
    const totalTrips = thisMonthCompletedBookings.length;
    const totalAllCompletedTrips = bookings.filter((b) => Boolean(b.driverLog)).length;

    // Total distance driven from driver logs
    const totalDistance = bookings.reduce((sum: number, b) => 
      sum + (b.driverLog?.totalDistance || 0), 0
    );

    // Model v5 Safety Metrics Calculation
    const safetyRes = await getDriverSafetyDutyMetrics(resolvedDriverId);
    const driverSafety = safetyRes.data || {
      safetyStatus: 'SAFE' as const,
      safetyBadgeText: "พร้อมปฏิบัติงาน (พักผ่อนเพียงพอตามเกณฑ์ Model v5)",
      todayDutyHours: 0,
      weeklyDutyHours: 0,
      restHours: 999,
      dailyHoursRemaining: 14.0,
      weeklyHoursRemaining: 72.0,
      isRestSufficient: true,
      maxDailyLimit: 14.0,
      maxWeeklyLimit: 72.0,
      minRestLimit: 10.0
    };

    // Enrich todaysTrip with calendar store details (coordinator name, phone, pickup, dropoff)
    const storedEvents = getStoredCalendarEvents();
    let enrichedTodaysTrip = todaysTrip ? JSON.parse(JSON.stringify(todaysTrip)) : null;

    if (enrichedTodaysTrip) {
      const matchEv = storedEvents.find(e => 
        e.id === enrichedTodaysTrip.id || 
        e.id === `bk-${enrichedTodaysTrip.id}` ||
        (e as { booking_id?: string }).booking_id === enrichedTodaysTrip.id
      );

      const mStatus = checkMultiDayTrip(enrichedTodaysTrip.departureDate, enrichedTodaysTrip.returnDate);

      enrichedTodaysTrip = {
        ...enrichedTodaysTrip,
        coordinatorName: matchEv?.coordinatorName || enrichedTodaysTrip.requester?.name,
        coordinatorPhone: matchEv?.coordinatorPhone || enrichedTodaysTrip.phone || enrichedTodaysTrip.requester?.phone,
        pickupLocation: matchEv?.pickupLocation || "มหาวิทยาลัยพะเยา",
        dropoffLocation: matchEv?.dropoffLocation || matchEv?.pickupLocation || "มหาวิทยาลัยพะเยา",
        destinations: matchEv?.destinations || [{ place: enrichedTodaysTrip.destination, province: "พะเยา" }],
        multiDayInfo: mStatus,
        time: matchEv?.time || `${new Date(enrichedTodaysTrip.departureDate).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} - ${new Date(enrichedTodaysTrip.returnDate).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`,
        tripStatus: matchEv?.status || (enrichedTodaysTrip.driverLog ? 'completed' : 'approved')
      };
    }

    return { 
      success: true, 
      data: {
        driver: {
          name: activeDriver.user?.name || "พนักงานขับรถ",
          faculty: activeDriver.faculty?.nameTh || "มหาวิทยาลัยพะเยา",
          vanPlate: activeDriver.assignedVan?.plate || activeDriver.faculty?.vans?.[0]?.plate || "ยังไม่ระบุรถตู้"
        },
        todaysTrip: enrichedTodaysTrip,
        upcomingTrips: JSON.parse(JSON.stringify(upcomingTrips)),
        stats: {
          totalTrips,
          totalAllCompletedTrips,
          totalDistance
        },
        safety: driverSafety,
        todayInspection: getTodayInspectionByDriver(resolvedDriverId)
      } 
    };
  } catch (error) {
    console.error("Error fetching dashboard data:", error);
    return { success: false, error: "Failed to fetch dashboard data" };
  }
}

export async function getAssignedBookings(driverId: number) {
  try {
    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      include: { faculty: true }
    });

    const bookings = await prisma.booking.findMany({
      where: {
        assignedDriverId: driverId,
        status: "APPROVED"
      },
      include: {
        requester: {
          include: { faculty: true }
        },
        targetFaculty: true,
        driverLog: {
          include: { tripLegs: true }
        }
      },
      orderBy: {
        departureDate: 'asc'
      }
    });

    const latestDriverLog = await prisma.driverLog.findFirst({
      where: { driverId: driverId },
      orderBy: { createdAt: 'desc' },
      select: { mileageEnd: true }
    });

    return { 
      success: true, 
      bookings: JSON.parse(JSON.stringify(bookings)), 
      driverFacultyName: driver?.faculty?.nameTh || "มหาวิทยาลัยพะเยา",
      latestMileage: latestDriverLog?.mileageEnd || null
    };
  } catch (error) {
    console.error("Error fetching bookings:", error);
    return { success: false, error: "Failed to fetch bookings" };
  }
}

interface AdhocFormData {
  destination: string;
  date: string;
  startTime: string;
  endTime: string;
  pickup: string;
}

export async function createAdhocBooking(driverId: number, data?: AdhocFormData) {
  try {
    const authUser = await getAuthUser();
    if (!authUser || !['DRIVER', 'FACULTY_ADMIN', 'SUPER_ADMIN'].includes(authUser.role)) {
      return { success: false, error: "Unauthorized" };
    }
    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      include: { user: true }
    });

    if (!driver) {
      return { success: false, error: "Driver not found" };
    }

    const newBookingId = `UP-ADHOC-${Date.now()}`;
    
    let departureDate = new Date();
    let returnDate = new Date();
    
    if (data?.date) {
      const startStr = data.startTime || '00:00';
      const endStr = data.endTime || '23:59';
      departureDate = new Date(`${data.date}T${startStr}:00`);
      returnDate = new Date(`${data.date}T${endStr}:00`);
      
      if (isNaN(departureDate.getTime())) departureDate = new Date();
      if (isNaN(returnDate.getTime())) returnDate = new Date();
    }

    const booking = await prisma.booking.create({
      data: {
        id: newBookingId,
        requesterId: driver.userId,
        targetFacultyId: driver.facultyId,
        destination: data?.destination || "การใช้รถนอกแผน",
        objective: data?.pickup ? `จุดรับ: ${data.pickup}` : "ใช้งานนอกแผน / ภารกิจเร่งด่วน",
        departureDate,
        returnDate,
        passengersCount: 0,
        budgetSource: "-",
        status: "APPROVED",
        assignedDriverId: driverId
      }
    });

    revalidatePath('/driver/records');
    
    return { success: true, booking: JSON.parse(JSON.stringify(booking)) };
  } catch (error) {
    console.error("Error creating ad-hoc booking:", error);
    return { success: false, error: "Failed to create ad-hoc booking" };
  }
}

export async function updateAdhocBooking(bookingId: string, data: AdhocFormData) {
  try {
    const authUser = await getAuthUser();
    if (!authUser || !['DRIVER', 'FACULTY_ADMIN', 'SUPER_ADMIN'].includes(authUser.role)) {
      return { success: false, error: "Unauthorized" };
    }
    let departureDate = new Date();
    let returnDate = new Date();
    
    if (data?.date) {
      const startStr = data.startTime || '00:00';
      const endStr = data.endTime || '23:59';
      departureDate = new Date(`${data.date}T${startStr}:00`);
      returnDate = new Date(`${data.date}T${endStr}:00`);
      
      if (isNaN(departureDate.getTime())) departureDate = new Date();
      if (isNaN(returnDate.getTime())) returnDate = new Date();
    }

    const booking = await prisma.booking.update({
      where: { id: bookingId },
      data: {
        destination: data.destination || "การใช้รถนอกแผน",
        objective: data.pickup ? `จุดรับ: ${data.pickup}` : "ใช้งานนอกแผน / ภารกิจเร่งด่วน",
        departureDate,
        returnDate,
      }
    });

    revalidatePath('/driver/schedule');
    revalidatePath('/driver/records');
    
    return { success: true, booking: JSON.parse(JSON.stringify(booking)) };
  } catch (error) {
    console.error("Error updating ad-hoc booking:", error);
    return { success: false, error: "Failed to update ad-hoc booking" };
  }
}

export async function deleteAdhocBooking(bookingId: string) {
  try {
    const authUser = await getAuthUser();
    if (!authUser || !['DRIVER', 'FACULTY_ADMIN', 'SUPER_ADMIN'].includes(authUser.role)) {
      return { success: false, error: "Unauthorized" };
    }
    await prisma.booking.delete({
      where: { id: bookingId }
    });
    revalidatePath('/driver/schedule');
    revalidatePath('/driver/records');
    return { success: true };
  } catch (error) {
    console.error("Error deleting ad-hoc booking:", error);
    return { success: false, error: "Failed to delete ad-hoc booking" };
  }
}

export async function submitDriverLog(bookingId: string, driverId: number, data: DriverLogData) {
  try {
    const authUser = await getAuthUser();
    if (!authUser || !['DRIVER', 'FACULTY_ADMIN', 'SUPER_ADMIN'].includes(authUser.role)) {
      return { success: false, error: "Unauthorized" };
    }
    // Ensure booking exists in database if it's a calendar event ID
    const existingBooking = await prisma.booking.findUnique({
      where: { id: bookingId }
    });

    if (!existingBooking) {
      const driverObj = await prisma.driver.findUnique({
        where: { id: driverId }
      });

      if (driverObj) {
        await prisma.booking.create({
          data: {
            id: bookingId,
            requesterId: driverObj.userId,
            targetFacultyId: driverObj.facultyId,
            destination: "ภารกิจตามตารางปฏิทิน",
            objective: "บันทึกการเดินทางตามปฏิทินระบบ",
            departureDate: new Date(),
            returnDate: new Date(),
            passengersCount: 1,
            budgetSource: "-",
            status: "APPROVED",
            assignedDriverId: driverId
          }
        });
      }
    }

    const existingLog = await prisma.driverLog.findUnique({
      where: { bookingId }
    });

    if (existingLog) {
      return { success: false, error: "Log already exists for this booking." };
    }

    const { mileageStart, mileageEnd, totalDistance, fuelRemark, imgStartUrl, imgEndUrl, legs } = data;

    const newLog = await prisma.driverLog.create({
      data: {
        bookingId,
        driverId,
        mileageStart: Number(mileageStart),
        mileageEnd: Number(mileageEnd),
        totalDistance: Number(totalDistance),
        fuelRemark,
        imgStartUrl,
        imgEndUrl,
        tripLegs: {
          create: legs.map((leg: TripLegInput) => ({
            deptDate: leg.deptDate,
            deptTime: leg.deptTime,
            passenger: leg.passenger,
            destination: leg.destination,
            startMileage: leg.startMileage,
            returnDate: leg.returnDate,
            returnTime: leg.returnTime,
            endMileage: leg.endMileage,
            remark: leg.remark
          }))
        }
      }
    });

    revalidatePath('/driver/records');
    revalidatePath('/driver/schedule');
    revalidatePath('/driver/dashboard');
    revalidatePath('/driver/usage-report');
    
    return { success: true, log: JSON.parse(JSON.stringify(newLog)) };
  } catch (error) {
    console.error("Error submitting log:", error);
    return { success: false, error: error instanceof Error ? error.message : "Failed to submit log" };
  }
}

export async function updateDriverLog(bookingId: string, driverId: number, data: DriverLogData) {
  try {
    const authUser = await getAuthUser();
    if (!authUser || !['DRIVER', 'FACULTY_ADMIN', 'SUPER_ADMIN'].includes(authUser.role)) {
      return { success: false, error: "Unauthorized" };
    }
    const existingLog = await prisma.driverLog.findUnique({
      where: { bookingId }
    });

    if (!existingLog) {
      return { success: false, error: "ไม่พบบันทึกการเดินทางสำหรับคำขอนี้" };
    }

    const { mileageStart, mileageEnd, totalDistance, fuelRemark, imgStartUrl, imgEndUrl, legs } = data;

    await prisma.tripLeg.deleteMany({
      where: { driverLogId: existingLog.id }
    });

    const updatedLog = await prisma.driverLog.update({
      where: { id: existingLog.id },
      data: {
        driverId,
        mileageStart: Number(mileageStart),
        mileageEnd: Number(mileageEnd),
        totalDistance: Number(totalDistance),
        fuelRemark: fuelRemark !== undefined ? fuelRemark : existingLog.fuelRemark,
        imgStartUrl: imgStartUrl !== undefined ? imgStartUrl : existingLog.imgStartUrl,
        imgEndUrl: imgEndUrl !== undefined ? imgEndUrl : existingLog.imgEndUrl,
        tripLegs: {
          create: legs.map((leg: TripLegInput) => ({
            deptDate: leg.deptDate,
            deptTime: leg.deptTime,
            passenger: leg.passenger,
            destination: leg.destination,
            startMileage: leg.startMileage,
            returnDate: leg.returnDate,
            returnTime: leg.returnTime,
            endMileage: leg.endMileage,
            remark: leg.remark
          }))
        }
      }
    });

    // Update booking destination and dates if booking exists
    if (legs[0]?.destination) {
      try {
        const updateData: { destination?: string; departureDate?: Date; returnDate?: Date } = {
          destination: legs[0].destination
        };
        if (legs[0].deptDate && legs[0].deptTime) {
          const dDate = new Date(`${legs[0].deptDate}T${legs[0].deptTime}:00`);
          if (!isNaN(dDate.getTime())) updateData.departureDate = dDate;
        }
        if (legs[0].returnDate && legs[0].returnTime) {
          const rDate = new Date(`${legs[0].returnDate}T${legs[0].returnTime}:00`);
          if (!isNaN(rDate.getTime())) updateData.returnDate = rDate;
        }
        await prisma.booking.update({
          where: { id: bookingId },
          data: updateData
        });
      } catch (err) {
        console.error("Non-critical: could not update booking table:", err);
      }
    }

    revalidatePath('/driver/records');
    revalidatePath('/driver/schedule');
    revalidatePath('/driver/dashboard');
    revalidatePath('/driver/usage-report');

    return { success: true, log: JSON.parse(JSON.stringify(updatedLog)) };
  } catch (error) {
    console.error("Error updating log:", error);
    return { success: false, error: error instanceof Error ? error.message : "Failed to update log" };
  }
}

export async function getDriverExpensesHistory(driverId: number) {
  try {
    const expenses = await prisma.expense.findMany({
      where: {
        driverLog: {
          driverId: driverId
        }
      },
      include: {
        driverLog: {
          include: {
            booking: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    return { success: true, expenses: JSON.parse(JSON.stringify(expenses)) };
  } catch (error) {
    console.error("Error fetching expenses:", error);
    return { success: false, error: "Failed to fetch expenses" };
  }
}

export async function submitTripExpenses(driverLogId: number, expenses: ExpenseData[]) {
  try {
    const authUser = await getAuthUser();
    if (!authUser || !['DRIVER', 'FACULTY_ADMIN', 'SUPER_ADMIN'].includes(authUser.role)) {
      return { success: false, error: "Unauthorized" };
    }
    await prisma.expense.createMany({
      data: expenses.map((exp: ExpenseData) => ({
        driverLogId,
        category: exp.category,
        amount: Number(exp.amount),
        remark: exp.remark,
        status: "PENDING"
      }))
    });

    revalidatePath('/driver/usage-report');
    
    return { success: true };
  } catch (error) {
    console.error("Error submitting expenses:", error);
    return { success: false, error: "Failed to submit expenses" };
  }
}

import { getAuthUser } from "@/app/actions/auth";

export async function getAllFacultyBookingsWithLogs() {
  try {
    const userRoleInfo = await getAuthUser();
    if (!userRoleInfo || !['SUPER_ADMIN', 'FACULTY_ADMIN', 'DRIVER'].includes(userRoleInfo.role)) {
      return { success: false, error: "Unauthorized" };
    }

    let roleFilter: Record<string, unknown> = {};
    if (userRoleInfo.role === 'DRIVER') {
      roleFilter = {
        assignedDriver: { userId: userRoleInfo.id }
      };
    } else if (userRoleInfo.role === 'FACULTY_ADMIN' && userRoleInfo.facultyId) {
      roleFilter = { targetFacultyId: userRoleInfo.facultyId };
    }

    const bookings = await prisma.booking.findMany({
      where: {
        status: "APPROVED",
        driverLog: {
          isNot: null
        },
        ...roleFilter
      },
      include: {
        requester: {
          include: { faculty: true }
        },
        targetFaculty: true,
        assignedDriver: {
          include: { user: true }
        },
        driverLog: {
          include: { tripLegs: true }
        }
      },
      orderBy: {
        departureDate: 'desc'
      }
    });
    return { success: true, bookings: JSON.parse(JSON.stringify(bookings)) };
  } catch (error) {
    console.error("Error fetching all bookings:", error);
    return { success: false, error: "Failed to fetch bookings" };
  }
}

export async function submitInspectionRecord(driverId: number, vanId: number, detail: string, needsRepair: boolean, inspectionDate: Date) {
  try {
    const driver = await prisma.driver.findUnique({
      where: { id: driverId },
      include: { 
        faculty: { 
          include: { 
            users: { where: { role: 'FACULTY_ADMIN' } } 
          } 
        } 
      }
    });

    if (!driver) return { success: false, error: "Driver not found" };

    let validVanId = vanId;
    const vanExists = await prisma.van.findUnique({ where: { id: vanId } });
    if (!vanExists) {
      const firstVan = await prisma.van.findFirst({ where: { facultyId: driver.facultyId } });
      if (!firstVan) return { success: false, error: "ไม่พบข้อมูลรถตู้ในระบบ" };
      validVanId = firstVan.id;
    }

    const recordDetail = needsRepair ? `แจ้งซ่อม/ผิดปกติ: ${detail}` : `ตรวจสภาพปกติ: ${detail || '-'}`;

    await prisma.maintenanceRecord.create({
      data: {
        vanId: validVanId,
        type: "MAINTENANCE",
        detail: recordDetail,
        amount: 0,
        date: inspectionDate,
      }
    });

    // Notify faculty admins ONLY if needsRepair is true
    if (needsRepair) {
      const facultyAdmins = driver.faculty?.users || [];
      if (facultyAdmins.length > 0) {
        await prisma.notification.createMany({
          data: facultyAdmins.map(admin => ({
            userId: admin.id,
            type: 'alert',
            message: `แจ้งซ่อมรถตู้จากพนักงานขับรถ: ${detail}`
          }))
        });
      }
    }

    revalidatePath("/driver/records");
    return { success: true };
  } catch (error) {
    console.error("Error submitting inspection record:", error);
    return { success: false, error: "Failed to submit inspection record" };
  }
}

function normalizeThaiPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  let cleaned = raw.replace(/\s+/g, "").replace(/-/g, "");
  if (cleaned.startsWith("+66")) {
    cleaned = "0" + cleaned.slice(3);
  } else if (cleaned.startsWith("66") && cleaned.length >= 11) {
    cleaned = "0" + cleaned.slice(2);
  }
  cleaned = cleaned.replace(/\D/g, "");
  return cleaned.slice(0, 10);
}

export async function lookupUniversityUser(email: string) {
  try {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return { found: false };

    // 1. Try to fetch live from Microsoft Graph if Azure credentials configured
    let msGraphPhoto: string | null = null;
    let msGraphName: string | null = null;
    let msGraphPhone: string | null = null;

    const tenantId = process.env.AZURE_TENANT_ID;
    const clientId = process.env.AZURE_CLIENT_ID;
    const clientSecret = process.env.AZURE_CLIENT_SECRET;

    if (tenantId && clientId && clientSecret) {
      try {
        const tokenRes = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            grant_type: "client_credentials",
            scope: "https://graph.microsoft.com/.default"
          })
        });
        if (tokenRes.ok) {
          const tokenData = await tokenRes.json();
          const accessToken = tokenData.access_token;
          if (accessToken) {
            // Attempt to get user photo from MS Graph
            const photoRes = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(trimmed)}/photo/$value`, {
              headers: { Authorization: `Bearer ${accessToken}` }
            });
            if (photoRes.ok) {
              const buf = await photoRes.arrayBuffer();
              const base64 = Buffer.from(buf).toString("base64");
              const ct = photoRes.headers.get("content-type") || "image/jpeg";
              msGraphPhoto = `data:${ct};base64,${base64}`;
            }

            // Attempt to get user details from MS Graph (including all phone fields)
            const userRes = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(trimmed)}?$select=displayName,givenName,surname,mail,userPrincipalName,mobilePhone,businessPhones,telephoneNumber`, {
              headers: { Authorization: `Bearer ${accessToken}` }
            });
            if (userRes.ok) {
              const uData = await userRes.json();
              msGraphName = uData.displayName || uData.givenName || null;
              msGraphPhone = uData.mobilePhone || (uData.businessPhones && uData.businessPhones[0]) || uData.telephoneNumber || null;
            }
          }
        }
      } catch (graphErr) {
        console.warn("MS Graph direct lookup note:", graphErr);
      }
    }

    // 2. Query Prisma database
    const user = await prisma.user.findUnique({
      where: { email: trimmed },
      include: {
        driverProfile: true,
        faculty: true
      }
    });

    // Also look up driver directly in case relation is not yet linked or driver was created separately
    const driver = user?.id ? await prisma.driver.findFirst({
      where: { userId: user.id },
      include: { assignedVan: true }
    }) : await prisma.driver.findFirst({
      where: { user: { email: trimmed } },
      include: { assignedVan: true }
    });

    // Check recent bookings if phone is missing
    let bookingPhone: string | null = null;
    if (user?.id && !user.phone && !driver?.phone) {
      const recentBooking = await prisma.booking.findFirst({
        where: { requesterId: user.id, phone: { not: null } },
        orderBy: { createdAt: "desc" },
        select: { phone: true }
      });
      if (recentBooking?.phone) bookingPhone = recentBooking.phone;
    }

    const rawPhone = msGraphPhone || user?.phone || user?.driverProfile?.phone || driver?.phone || bookingPhone || "";
    const cleanPhone = normalizeThaiPhone(rawPhone);

    // Sync phone back to User if missing
    if (user?.id && cleanPhone && !user.phone) {
      prisma.user.update({
        where: { id: user.id },
        data: { phone: cleanPhone }
      }).catch(console.error);
    }

    const chosenAvatar = msGraphPhoto || 
      (user?.avatar && user.avatar.startsWith('data:image') ? user.avatar : "") ||
      user?.driverProfile?.avatar || 
      driver?.avatar ||
      user?.avatar || 
      "";

    if (user || msGraphName || msGraphPhoto || cleanPhone) {
      return {
        found: true,
        user: {
          id: user?.id,
          name: msGraphName || user?.name || trimmed.split('@')[0],
          email: trimmed,
          phone: cleanPhone,
          avatar: chosenAvatar,
          facultyId: user?.facultyId || driver?.facultyId,
          facultyName: user?.faculty?.nameTh || "",
          assignedVanId: driver?.assignedVanId ? String(driver.assignedVanId) : "",
          vanPlate: driver?.assignedVan?.plate || ""
        }
      };
    }
    return { found: false };
  } catch (err) {
    console.error("Lookup university user error:", err);
    return { found: false, error: (err as Error).message };
  }
}

export async function quickStartTrip(
  bookingId: string, 
  driverId: number, 
  startMileage: number, 
  imgStartUrl?: string
) {
  try {
    let booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      const driverObj = await prisma.driver.findUnique({ where: { id: driverId } });
      if (driverObj) {
        booking = await prisma.booking.create({
          data: {
            id: bookingId,
            requesterId: driverObj.userId,
            targetFacultyId: driverObj.facultyId,
            destination: "ภารกิจตามตารางปฏิทิน",
            objective: "บันทึกการเดินทางตามปฏิทินระบบ",
            departureDate: new Date(),
            returnDate: new Date(),
            passengersCount: 1,
            budgetSource: "-",
            status: "APPROVED",
            assignedDriverId: driverId
          }
        });
      }
    }

    const existingLog = await prisma.driverLog.findUnique({ where: { bookingId } });
    if (existingLog) {
      await prisma.driverLog.update({
        where: { bookingId },
        data: {
          mileageStart: Number(startMileage),
          imgStartUrl: imgStartUrl || existingLog.imgStartUrl
        }
      });
    } else {
      await prisma.driverLog.create({
        data: {
          bookingId,
          driverId,
          mileageStart: Number(startMileage),
          mileageEnd: Number(startMileage),
          totalDistance: 0,
          imgStartUrl: imgStartUrl || null
        }
      });
    }

    updateStoredCalendarEvent(bookingId, {
      status: "ongoing",
      statusText: "กำลังเดินทาง"
    });

    safeRevalidate('/driver/dashboard');
    safeRevalidate('/driver/records');
    safeRevalidate('/driver/schedule');

    return { success: true };
  } catch (error) {
    console.error("Error quick starting trip:", error);
    return { success: false, error: (error as Error).message };
  }
}

export async function quickFinishTrip(
  bookingId: string,
  driverId: number,
  endMileage: number,
  imgEndUrl?: string,
  fuelRemark?: string,
  startMileageFallback?: number
) {
  try {
    let booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      const driverObj = await prisma.driver.findUnique({ where: { id: driverId } });
      if (driverObj) {
        booking = await prisma.booking.create({
          data: {
            id: bookingId,
            requesterId: driverObj.userId,
            targetFacultyId: driverObj.facultyId,
            destination: "ภารกิจตามตารางปฏิทิน",
            objective: "บันทึกการเดินทางตามปฏิทินระบบ",
            departureDate: new Date(),
            returnDate: new Date(),
            passengersCount: 1,
            budgetSource: "-",
            status: "APPROVED",
            assignedDriverId: driverId
          }
        });
      }
    }

    const existingLog = await prisma.driverLog.findUnique({ where: { bookingId } });
    const sMileage = existingLog ? existingLog.mileageStart : (startMileageFallback || endMileage);
    const totalDist = Math.max(0, Number(endMileage) - Number(sMileage));

    if (existingLog) {
      await prisma.driverLog.update({
        where: { bookingId },
        data: {
          mileageEnd: Number(endMileage),
          totalDistance: totalDist,
          imgEndUrl: imgEndUrl || existingLog.imgEndUrl,
          fuelRemark: fuelRemark !== undefined ? fuelRemark : existingLog.fuelRemark
        }
      });
    } else {
      await prisma.driverLog.create({
        data: {
          bookingId,
          driverId,
          mileageStart: Number(sMileage),
          mileageEnd: Number(endMileage),
          totalDistance: totalDist,
          imgEndUrl: imgEndUrl || null,
          fuelRemark: fuelRemark || null
        }
      });
    }

    updateStoredCalendarEvent(bookingId, {
      status: "completed",
      statusText: "เสร็จสิ้นภารกิจ"
    });

    safeRevalidate('/driver/dashboard');
    safeRevalidate('/driver/records');
    safeRevalidate('/driver/schedule');
    safeRevalidate('/driver/usage-report');

    return { success: true };
  } catch (error) {
    console.error("Error quick finishing trip:", error);
    return { success: false, error: (error as Error).message };
  }
}

export async function getDriverDailyInspection(driverId: number) {
  try {
    const inspection = getTodayInspectionByDriver(driverId);
    return { success: true, data: inspection };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
}

export async function submitDriverDailyInspection(
  driverId: number,
  vanPlate: string,
  items: DailyInspectionItemStatus,
  notes?: string
) {
  try {
    const passed = items.tires && items.fuel && items.lights && items.brakes && items.cleanliness;
    const targetDate = new Date().toISOString().slice(0, 10);
    const record = saveDailyInspectionRecord({
      driverId,
      date: targetDate,
      vanPlate,
      items,
      passed,
      notes
    });

    if (!passed) {
      const failedLabels: string[] = [];
      if (!items.tires) failedLabels.push("ลมยาง/สภาพยาง");
      if (!items.fuel) failedLabels.push("ระดับน้ำมัน");
      if (!items.lights) failedLabels.push("ระบบไฟ");
      if (!items.brakes) failedLabels.push("ระบบเบรก");
      if (!items.cleanliness) failedLabels.push("อุปกรณ์ฉุกเฉิน/ความสะอาด");

      await prisma.notification.create({
        data: {
          role: "FACULTY_ADMIN",
          type: "alert",
          message: `ตรวจเช็กรถประจำวันพบปัญหา (${vanPlate}): ${failedLabels.join(", ")}${notes ? ` - ${notes}` : ""}`
        }
      }).catch(() => {});
      await invalidateNotificationsCache();
    }

    safeRevalidate('/driver/dashboard');
    safeRevalidate('/faculty-admin/dashboard');
    return { success: true, data: record };
  } catch (error) {
    console.error("Error submitting daily inspection:", error);
    return { success: false, error: (error as Error).message };
  }
}

export async function submitDriverEmergencyReport(
  driverId: number,
  bookingId: string | undefined,
  issueType: string,
  detail: string,
  location?: string
) {
  try {
    const report = saveEmergencyReport({
      driverId,
      bookingId,
      issueType,
      detail,
      location
    });

    const driverObj = await prisma.driver.findUnique({
      where: { id: driverId },
      include: { user: true, assignedVan: true }
    }).catch(() => null);
    const driverLabel = driverObj?.user?.name || `คนขับ #${driverId}`;
    const plateLabel = driverObj?.assignedVan?.plate ? ` (${driverObj.assignedVan.plate})` : "";

    await prisma.notification.create({
      data: {
        role: "FACULTY_ADMIN",
        type: "urgent",
        message: `แจ้งเหตุฉุกเฉิน [${issueType}] โดย ${driverLabel}${plateLabel}: ${detail}${location ? ` พิกัด: ${location}` : ""}`
      }
    }).catch(() => {});
    await invalidateNotificationsCache();
    safeRevalidate('/faculty-admin/dashboard');

    return { 
      success: true, 
      data: report,
      emergencyContacts: [
        { name: "ศูนย์บริการยานพาหนะ มพ. (ส่วนกลาง)", phone: "054466666", ext: "1064" },
        { name: "สายด่วนอุบัติเหตุ / กู้ภัยฉุกเฉิน", phone: "1669", ext: "" },
        { name: "ตำรวจทางหลวง 24 ชม.", phone: "1193", ext: "" }
      ]
    };
  } catch (error) {
    console.error("Error reporting emergency:", error);
    return { success: false, error: (error as Error).message };
  }
}

export async function getFacultyDriverAlerts() {
  try {
    const user = await getAuthUser();
    const facultyId = (user && (user.role === 'FACULTY_ADMIN' || user.role === 'EXECUTIVE')) ? user.facultyId : undefined;

    const drivers = await prisma.driver.findMany({
      where: facultyId ? { facultyId } : {},
      include: {
        user: true,
        assignedVan: true,
        faculty: true
      }
    });

    const driverMap = new Map(drivers.map(d => [d.id, d]));
    const todayStr = new Date().toISOString().slice(0, 10);

    const allEmergencies = getEmergencyReports();
    const activeEmergencies = allEmergencies
      .filter(e => e.status !== 'RESOLVED' && (!facultyId || driverMap.has(e.driverId) || drivers.length === 0))
      .map(e => {
        const drv = driverMap.get(e.driverId);
        return {
          ...e,
          driverName: drv?.user?.name || `พนักงานขับรถ #${e.driverId}`,
          driverPhone: drv?.phone || drv?.user?.phone || "-",
          vanPlate: drv?.assignedVan?.plate || "รถตู้ประจำคณะ"
        };
      });

    const allInspections = getDailyInspections();
    const todayInspections = allInspections
      .filter(i => i.date === todayStr && (!facultyId || driverMap.has(i.driverId) || drivers.length === 0))
      .map(i => {
        const drv = driverMap.get(i.driverId);
        return {
          ...i,
          driverName: drv?.user?.name || `พนักงานขับรถ #${i.driverId}`,
          driverPhone: drv?.phone || drv?.user?.phone || "-"
        };
      });

    return {
      success: true,
      emergencies: activeEmergencies,
      todayInspections
    };
  } catch (error) {
    console.error("Error fetching faculty driver alerts:", error);
    return { success: false, emergencies: [], todayInspections: [] };
  }
}

export async function resolveDriverEmergencyReport(
  reportId: string,
  status: 'ACKNOWLEDGED' | 'RESOLVED'
) {
  try {
    const updated = updateEmergencyReportStatus(reportId, status);
    await invalidateNotificationsCache();
    safeRevalidate('/faculty-admin/dashboard');
    return { success: Boolean(updated), data: updated };
  } catch (error) {
    console.error("Error updating emergency report status:", error);
    return { success: false, error: (error as Error).message };
  }
}

