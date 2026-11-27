const { getShiftDateTime, parseTime, resolveScheduleForDate } = require('./timeUtils');

/**
 * Calculate valid OT minutes based on the intersection of requested OT, actual checkout, and shift end.
 * @param {Date} reqStart - The parsed Date object for requestedStartTime
 * @param {Date} reqEnd - The parsed Date object for requestedEndTime
 * @param {Date} actualCheckOut - The Date object when employee checked out
 * @param {Date} shiftEnd - The calculated shift end Date object (null for Sunday/Holiday)
 * @param {Date} actualCheckIn - Optional actual check-in Date object (used for Sunday/Holiday)
 * @returns {number} Valid OT in minutes
 */
const calculateValidOTMinutes = (reqStart, reqEnd, actualCheckOut, shiftEnd = null, actualCheckIn = null) => {
  if (!actualCheckOut || !reqStart || !reqEnd) return 0;

  let otEligibleStart;
  if (shiftEnd) {
    // Normal working day (Mon-Fri after 17:00, Sat after 12:00)
    otEligibleStart = shiftEnd;
  } else {
    // Sunday or Holiday: eligible start is when employee actually checked in
    otEligibleStart = actualCheckIn || reqStart;
  }

  const otEligibleEnd = actualCheckOut;

  if (otEligibleEnd <= otEligibleStart) return 0;

  // Intersection logic
  const validStart = new Date(Math.max(reqStart.getTime(), otEligibleStart.getTime()));
  const validEnd = new Date(Math.min(reqEnd.getTime(), otEligibleEnd.getTime()));

  if (validEnd > validStart) {
    return Math.floor((validEnd.getTime() - validStart.getTime()) / 60000);
  }

  return 0;
};

/**
 * Calculate Date objects for requested times.
 * Handles overnight correctly.
 */
const getOTDateTime = (dateStr, timeStr, shiftOrSchedule = null, isOvernight = false) => {
  const tMins = parseTime(timeStr);
  const shiftStartStr = (shiftOrSchedule && shiftOrSchedule.startTime) || '08:00';
  const shiftStartMins = parseTime(shiftStartStr);
  
  let nextDay = false;
  if (isOvernight && tMins < shiftStartMins) {
    nextDay = true;
  }
  
  if (tMins < shiftStartMins && tMins < 12 * 60) {
    nextDay = true;
  }

  return getShiftDateTime(dateStr, timeStr, nextDay);
};

module.exports = {
  calculateValidOTMinutes,
  getOTDateTime
};
