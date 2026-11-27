const { resolveScheduleForDate, calculateMonthStandardWorkDays } = require('../utils/timeUtils');

const calculatePayrollForUser = ({
  user,
  contract,
  attendances = [],
  leaves = [],
  overtimes = [],
  workSchedules = [],
  configMap,
  month,
  year,
  holidays, // Set of 'YYYY-MM-DD'
  bonus = 0,
  otherDeductions = 0
}) => {
  if (!contract || !contract.basicSalary) {
    throw new Error('No active contract / salary contract found');
  }

  const STANDARD_WORK_HOURS = configMap.get('STANDARD_WORK_HOURS') || 8;
  const WORKDAY_HALF_DAY_MINUTES = configMap.get('WORKDAY_HALF_DAY_MINUTES') || 240;
  const WORKDAY_FULL_DAY_MINUTES = configMap.get('WORKDAY_FULL_DAY_MINUTES') || 450;
  const OVERTIME_WEEKDAY_MULTIPLIER = configMap.get('OVERTIME_WEEKDAY_MULTIPLIER') || 1.5;
  const OVERTIME_WEEKEND_MULTIPLIER = configMap.get('OVERTIME_WEEKEND_MULTIPLIER') || 2.0;
  const OVERTIME_HOLIDAY_MULTIPLIER = configMap.get('OVERTIME_HOLIDAY_MULTIPLIER') || 3.0;
  const INSURANCE_RATE = configMap.get('INSURANCE_RATE') || 10.5;
  const INSURANCE_MIN_DAYS = configMap.get('INSURANCE_MIN_DAYS') || 14;
  
  const LATE_PENALTY_TIER_1 = configMap.get('LATE_PENALTY_TIER_1') || 20000;
  const LATE_PENALTY_TIER_2 = configMap.get('LATE_PENALTY_TIER_2') || 50000;
  const LATE_PENALTY_TIER_3 = configMap.get('LATE_PENALTY_TIER_3') || 100000;
  
  const EARLY_LEAVE_PENALTY_TIER_1 = configMap.has('EARLY_LEAVE_PENALTY_TIER_1') ? configMap.get('EARLY_LEAVE_PENALTY_TIER_1') : 20000;
  const EARLY_LEAVE_PENALTY_TIER_2 = configMap.has('EARLY_LEAVE_PENALTY_TIER_2') ? configMap.get('EARLY_LEAVE_PENALTY_TIER_2') : 50000;
  const EARLY_LEAVE_PENALTY_TIER_3 = configMap.has('EARLY_LEAVE_PENALTY_TIER_3') ? configMap.get('EARLY_LEAVE_PENALTY_TIER_3') : 100000;

  const basicSalary = contract.basicSalary;
  const LUNCH_ALLOWANCE_MONTHLY = configMap.has('LUNCH_ALLOWANCE_MONTHLY') ? Number(configMap.get('LUNCH_ALLOWANCE_MONTHLY')) : 0;
  const baseAllowance = (contract.allowance !== undefined && contract.allowance !== null && Number(contract.allowance) > 0)
    ? Number(contract.allowance)
    : (user.position?.baseAllowance || 0);
  const allowance = baseAllowance + LUNCH_ALLOWANCE_MONTHLY;
  
  // Dynamic standard work days calculation for the month (Mon-Fri = 1.0, Sat = 0.5, Sun = 0, Holiday = 0)
  const { standardWorkDays, scheduleDays } = calculateMonthStandardWorkDays(month, year, holidays);

  if (standardWorkDays === 0) {
    return {
      userId: user._id, month, year, basicSalary, allowance,
      standardWorkDays: 0, actualWorkDays: 0, paidLeaveDays: 0, unpaidLeaveDays: 0,
      overtimeMinutes: 0, overtimePay: 0, latePenalty: 0, earlyLeavePenalty: 0,
      insuranceDeduction: 0, otherDeductions: 0, bonus: 0, grossSalary: 0, netSalary: 0,
      status: 'draft'
    };
  }

  const dailySalary = basicSalary / standardWorkDays;
  const hourlyRate = dailySalary / STANDARD_WORK_HOURS;

  let actualWorkDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let latePenalty = 0;
  let earlyLeavePenalty = 0;

  // Map Leaves: 'YYYY-MM-DD' -> isPaid, and track Late/Early Permission exemptions
  const leaveDatesMap = new Map();
  const lateEarlyExemptDates = new Set();
  leaves.forEach(leave => {
    let current = new Date(leave.startDate);
    current.setHours(0, 0, 0, 0);
    const end = new Date(leave.endDate);
    end.setHours(0, 0, 0, 0);
    
    while (current <= end) {
      const yearStr = current.getFullYear();
      const monthStr = String(current.getMonth() + 1).padStart(2, '0');
      const dayStr = String(current.getDate()).padStart(2, '0');
      const dateKey = `${yearStr}-${monthStr}-${dayStr}`;
      
      if (leave.leaveType === 'Late/Early Permission') {
        lateEarlyExemptDates.add(dateKey);
      } else if (!leaveDatesMap.has(dateKey) || leave.isPaid) {
        leaveDatesMap.set(dateKey, leave.isPaid);
      }
      current.setDate(current.getDate() + 1);
    }
  });

  // Map Attendances: 'YYYY-MM-DD' -> Attendance
  const attendanceMap = new Map();
  attendances.forEach(att => {
    attendanceMap.set(att.date, att);
  });

  // Iterate over all days in month
  scheduleDays.forEach(daySchedule => {
    const dateKey = daySchedule.date;
    
    // Only working days generate standard work day expectation
    if (daySchedule.isWorkingDay) {
      const maxDayCredit = daySchedule.workdayValue; // 1.0 for Mon-Fri, 0.5 for Saturday
      const att = attendanceMap.get(dateKey);
      let presentCredit = 0;

      if (att && att.status !== 'absent') {
        const workMins = att.workingMinutes || 0;

        if (daySchedule.isHalfDay) {
          // Saturday (Standard 240 mins -> Max 0.5 công)
          if (workMins >= WORKDAY_HALF_DAY_MINUTES) {
            presentCredit = 0.5;
          } else if (workMins >= 120) {
            presentCredit = 0.25;
          } else {
            presentCredit = 0;
          }
        } else {
          // Mon - Fri (Standard 480 mins -> Max 1.0 công)
          if (workMins >= WORKDAY_FULL_DAY_MINUTES) {
            presentCredit = 1.0;
          } else if (workMins >= WORKDAY_HALF_DAY_MINUTES) {
            presentCredit = 0.5;
          } else {
            presentCredit = 0;
          }
        }

        actualWorkDays += presentCredit;

        // Late penalty (exempt if employee has an approved Late/Early Permission for this date)
        if (att.lateMinutes > 0 && !lateEarlyExemptDates.has(dateKey)) {
          if (att.lateMinutes > 30) latePenalty += LATE_PENALTY_TIER_3;
          else if (att.lateMinutes >= 16) latePenalty += LATE_PENALTY_TIER_2;
          else if (att.lateMinutes >= 6) latePenalty += LATE_PENALTY_TIER_1;
        }
        // Early leave penalty (exempt if employee has an approved Late/Early Permission for this date)
        if (att.earlyLeaveMinutes > 0 && !lateEarlyExemptDates.has(dateKey)) {
          if (att.earlyLeaveMinutes > 30) earlyLeavePenalty += EARLY_LEAVE_PENALTY_TIER_3;
          else if (att.earlyLeaveMinutes >= 16) earlyLeavePenalty += EARLY_LEAVE_PENALTY_TIER_2;
          else if (att.earlyLeaveMinutes >= 6) earlyLeavePenalty += EARLY_LEAVE_PENALTY_TIER_1;
        }
      }

      // Check Leave for any missed credit on working days
      if (presentCredit < maxDayCredit && leaveDatesMap.has(dateKey)) {
        const isPaid = leaveDatesMap.get(dateKey);
        const missingCredit = maxDayCredit - presentCredit;
        
        if (isPaid) {
          paidLeaveDays += missingCredit;
        } else {
          unpaidLeaveDays += missingCredit;
        }
      }
    }
  });

  // Process Overtime (tổng hợp toàn bộ các đơn OT đã được phê duyệt trong tháng)
  let overtimeMinutes = 0;
  let overtimePay = 0;

  const parseRequestedOtMinutes = (startStr, endStr) => {
    if (!startStr || !endStr) return 0;
    const [sh, sm] = String(startStr).split(':').map(Number);
    const [eh, em] = String(endStr).split(':').map(Number);
    if ([sh, sm, eh, em].some(Number.isNaN)) return 0;
    let diff = (eh * 60 + em) - (sh * 60 + sm);
    if (diff < 0) diff += 24 * 60;
    return Math.max(0, diff);
  };

  overtimes.forEach(ot => {
    const effectiveOtMins = (ot.validOtMinutes && ot.validOtMinutes > 0)
      ? ot.validOtMinutes
      : parseRequestedOtMinutes(ot.requestedStartTime, ot.requestedEndTime);

    if (effectiveOtMins > 0) {
      overtimeMinutes += effectiveOtMins;
      
      let multiplier = OVERTIME_WEEKDAY_MULTIPLIER;
      const otSchedule = resolveScheduleForDate(ot.date, holidays);

      if (otSchedule.isHoliday) {
        multiplier = OVERTIME_HOLIDAY_MULTIPLIER;
      } else if (otSchedule.dayOfWeek === 0 || otSchedule.dayOfWeek === 6) {
        multiplier = OVERTIME_WEEKEND_MULTIPLIER;
      }

      overtimePay += (effectiveOtMins / 60) * hourlyRate * multiplier;
    }
  });
  
  overtimePay = Math.round(overtimePay);

  // Financial calculations
  const paidWorkDays = actualWorkDays + paidLeaveDays;
  const basePay = dailySalary * paidWorkDays;
  const finalBonus = Number(bonus || 0);
  const finalOtherDeductions = Number(otherDeductions || 0);
  
  let grossSalary = basePay + allowance + overtimePay + finalBonus;
  grossSalary = Math.round(grossSalary);
  
  let insuranceDeduction = 0;
  if (paidWorkDays >= INSURANCE_MIN_DAYS) {
    insuranceDeduction = Math.round(basicSalary * (INSURANCE_RATE / 100));
  }

  let netSalary = grossSalary - latePenalty - earlyLeavePenalty - insuranceDeduction - finalOtherDeductions;
  if (netSalary < 0) netSalary = 0;

  return {
    userId: user._id,
    month,
    year,
    basicSalary,
    allowance,
    standardWorkDays: Math.round(standardWorkDays * 100) / 100,
    actualWorkDays: Math.round(actualWorkDays * 100) / 100,
    paidLeaveDays: Math.round(paidLeaveDays * 100) / 100,
    unpaidLeaveDays: Math.round(unpaidLeaveDays * 100) / 100,
    overtimeMinutes,
    overtimePay,
    latePenalty,
    earlyLeavePenalty,
    insuranceDeduction,
    otherDeductions: finalOtherDeductions,
    bonus: finalBonus,
    grossSalary,
    netSalary,
    status: 'draft'
  };
};

module.exports = { calculatePayrollForUser };
