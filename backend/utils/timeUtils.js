/**
 * Helper functions for time and date handling, supporting Weekly Fixed Work Schedule
 */
const {
  DEFAULT_WEEKLY_CONFIG,
  getNormalizedDateInfo,
  resolveScheduleForDate,
  calculateMonthStandardWorkDays
} = require('./scheduleResolver');

/**
 * Parse a time string "HH:mm" into minutes from midnight
 * @param {string} timeStr - The time string (e.g., "08:30")
 * @returns {number} - Minutes from midnight
 */
const parseTime = (timeStr) => {
  if (!timeStr) return 0;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
};

/**
 * Compare an actual check-in time with shift/fixed schedule
 * @param {Date} actualTime - The actual Date object of check-in
 * @param {string} shiftDate - The date of the shift (YYYY-MM-DD)
 * @param {string} expectedTimeStr - Expected time string "HH:mm"
 * @param {number} gracePeriodMinutes - Allowed grace period
 * @param {boolean} isNextDay - Whether the expected time falls on the next day (for overnight shifts)
 * @returns {Object} { isLate: boolean, minutesDiff: number }
 */
const checkIsLate = (actualTime, shiftDate, expectedTimeStr, gracePeriodMinutes = 0, isNextDay = false) => {
  if (!expectedTimeStr) return { isLate: false, minutesDiff: 0 };
  
  const [year, month, day] = shiftDate.split('-').map(Number);
  const [hours, minutes] = expectedTimeStr.split(':').map(Number);
  
  const expectedDate = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (isNextDay) {
    expectedDate.setDate(expectedDate.getDate() + 1);
  }
  
  const diffMs = actualTime.getTime() - expectedDate.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  
  const isLate = diffMinutes > gracePeriodMinutes;
  
  return { isLate, minutesDiff: diffMinutes };
};

/**
 * Build full Date object for a schedule time
 * @param {string} shiftDate - 'YYYY-MM-DD'
 * @param {string} timeStr - 'HH:mm'
 * @param {boolean} isNextDay - True if this time is on the next calendar day
 */
const getShiftDateTime = (shiftDate, timeStr, isNextDay = false) => {
  if (!timeStr) return null;
  const [year, month, day] = shiftDate.split('-').map(Number);
  const [hours, minutes] = timeStr.split(':').map(Number);
  
  const d = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (isNextDay) {
    d.setDate(d.getDate() + 1);
  }
  return d;
};

/**
 * Find the most appropriate active Schedule for a given time
 * In Fixed Schedule mode, automatically resolves from the date without requiring manual DB WorkSchedule.
 * If WorkScheduleModel is passed and records exist, it remains compatible.
 */
const getActiveSchedule = async (userId, checkInTime, WorkScheduleModel = null, getVNDateString = null) => {
  const dateStr = getVNDateString 
    ? getVNDateString(checkInTime) 
    : checkInTime.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

  // 1. If explicit manual WorkSchedule exists (backward compatibility)
  if (WorkScheduleModel) {
    const yesterdayDate = new Date(checkInTime);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayStr = getVNDateString ? getVNDateString(yesterdayDate) : yesterdayDate.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

    const manualSchedules = await WorkScheduleModel.find({
      user: userId,
      date: { $in: [dateStr, yesterdayStr] }
    }).populate('shift');

    if (manualSchedules.length > 0) {
      for (const s of manualSchedules) {
        if (!s.shift) continue;
        const shiftStart = getShiftDateTime(s.date, s.shift.startTime, false);
        const shiftEnd = getShiftDateTime(s.date, s.shift.endTime, s.shift.isOvernight);
        const bufferStart = new Date(shiftStart.getTime() - 4 * 3600 * 1000);
        const bufferEnd = new Date(shiftEnd.getTime() + 4 * 3600 * 1000);
        if (checkInTime >= bufferStart && checkInTime <= bufferEnd) {
          return s;
        }
      }
    }
  }

  // 2. Resolve using Fixed Weekly Schedule Resolver
  const resolved = resolveScheduleForDate(dateStr);
  
  // Return a synthesized schedule object fully compatible with controllers
  return {
    date: dateStr,
    user: userId,
    status: 'scheduled',
    isFixedSchedule: true,
    resolvedSchedule: resolved,
    shift: resolved.isWorkingDay ? {
      name: resolved.isHalfDay ? 'Ca Thứ 7 (Sáng)' : 'Ca Hành Chính',
      code: resolved.isHalfDay ? 'SAT_HALF' : 'OFFICE_FULL',
      startTime: resolved.startTime,
      endTime: resolved.endTime,
      breakStartTime: resolved.breakStartTime,
      breakEndTime: resolved.breakEndTime,
      workingHours: resolved.standardHours,
      gracePeriodMinutes: resolved.gracePeriodMinutes,
      isOvernight: false
    } : null
  };
};

/**
 * Calculate actual working minutes excluding break time
 */
const calculateWorkingMinutes = (checkIn, checkOut, shift, shiftDate) => {
  if (!shift || !shift.startTime || !shift.endTime) {
    // If no explicit shift bounds (e.g. Sunday or Holiday OT), return raw span
    if (!checkIn || !checkOut || checkOut <= checkIn) return 0;
    return Math.max(0, Math.floor((checkOut.getTime() - checkIn.getTime()) / 60000));
  }

  const shiftStart = getShiftDateTime(shiftDate, shift.startTime, false);
  const shiftEnd = getShiftDateTime(shiftDate, shift.endTime, shift.isOvernight || false);
  
  let actualStart = checkIn > shiftStart ? checkIn : shiftStart; // Only count from shift start
  let actualEnd = checkOut < shiftEnd ? checkOut : shiftEnd;     // Only count up to shift end
  
  if (actualEnd <= actualStart) return 0; // Negative or zero

  let totalMs = actualEnd - actualStart;

  // Subtract break time if it falls within the actual working period
  if (shift.breakStartTime && shift.breakEndTime) {
    const breakStartIsNextDay = shift.isOvernight && parseTime(shift.breakStartTime) < parseTime(shift.startTime);
    let breakEndIsNextDay = breakStartIsNextDay;
    if (parseTime(shift.breakEndTime) < parseTime(shift.breakStartTime)) {
      breakEndIsNextDay = true;
    }

    const breakStart = getShiftDateTime(shiftDate, shift.breakStartTime, breakStartIsNextDay);
    const breakEnd = getShiftDateTime(shiftDate, shift.breakEndTime, breakEndIsNextDay);

    // Calculate overlap between (actualStart, actualEnd) and (breakStart, breakEnd)
    const overlapStart = actualStart > breakStart ? actualStart : breakStart;
    const overlapEnd = actualEnd < breakEnd ? actualEnd : breakEnd;
    
    if (overlapEnd > overlapStart) {
      totalMs -= (overlapEnd - overlapStart);
    }
  }

  return Math.max(0, Math.floor(totalMs / 60000));
};

module.exports = {
  parseTime,
  checkIsLate,
  getShiftDateTime,
  getActiveSchedule,
  calculateWorkingMinutes,
  DEFAULT_WEEKLY_CONFIG,
  getNormalizedDateInfo,
  resolveScheduleForDate,
  calculateMonthStandardWorkDays
};
