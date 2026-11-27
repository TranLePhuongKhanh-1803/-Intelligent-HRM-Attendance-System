const { HOLIDAY_DATES } = require('../config/holidays');

/**
 * Default standard weekly schedule configuration
 * 0 = Sunday, 1 = Monday, ..., 6 = Saturday
 */
const DEFAULT_WEEKLY_CONFIG = {
  1: { dayOfWeek: 1, dayName: 'Thứ 2', isWorkingDay: true, isHalfDay: false, isOff: false, startTime: '08:00', endTime: '17:00', breakStartTime: '12:00', breakEndTime: '13:00', standardHours: 8, standardMinutes: 480, workdayValue: 1.0, gracePeriodMinutes: 5 },
  2: { dayOfWeek: 2, dayName: 'Thứ 3', isWorkingDay: true, isHalfDay: false, isOff: false, startTime: '08:00', endTime: '17:00', breakStartTime: '12:00', breakEndTime: '13:00', standardHours: 8, standardMinutes: 480, workdayValue: 1.0, gracePeriodMinutes: 5 },
  3: { dayOfWeek: 3, dayName: 'Thứ 4', isWorkingDay: true, isHalfDay: false, isOff: false, startTime: '08:00', endTime: '17:00', breakStartTime: '12:00', breakEndTime: '13:00', standardHours: 8, standardMinutes: 480, workdayValue: 1.0, gracePeriodMinutes: 5 },
  4: { dayOfWeek: 4, dayName: 'Thứ 5', isWorkingDay: true, isHalfDay: false, isOff: false, startTime: '08:00', endTime: '17:00', breakStartTime: '12:00', breakEndTime: '13:00', standardHours: 8, standardMinutes: 480, workdayValue: 1.0, gracePeriodMinutes: 5 },
  5: { dayOfWeek: 5, dayName: 'Thứ 6', isWorkingDay: true, isHalfDay: false, isOff: false, startTime: '08:00', endTime: '17:00', breakStartTime: '12:00', breakEndTime: '13:00', standardHours: 8, standardMinutes: 480, workdayValue: 1.0, gracePeriodMinutes: 5 },
  6: { dayOfWeek: 6, dayName: 'Thứ 7', isWorkingDay: true, isHalfDay: true, isOff: false, startTime: '08:00', endTime: '12:00', breakStartTime: null, breakEndTime: null, standardHours: 4, standardMinutes: 240, workdayValue: 0.5, gracePeriodMinutes: 5 },
  0: { dayOfWeek: 0, dayName: 'Chủ nhật', isWorkingDay: false, isHalfDay: false, isOff: true, startTime: null, endTime: null, breakStartTime: null, breakEndTime: null, standardHours: 0, standardMinutes: 0, workdayValue: 0.0, gracePeriodMinutes: 0 }
};

/**
 * Extract day of week (0-6) reliably from date string or Date object
 * @param {string|Date} dateInput 
 * @returns {{ dateStr: string, dayOfWeek: number }}
 */
const getNormalizedDateInfo = (dateInput) => {
  let dateStr = '';
  let dayOfWeek = 0;

  if (typeof dateInput === 'string') {
    // Expected YYYY-MM-DD or ISO string
    dateStr = dateInput.substring(0, 10);
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    dayOfWeek = utcDate.getUTCDay();
  } else if (dateInput instanceof Date) {
    dateStr = dateInput.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const [y, m, d] = dateStr.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    dayOfWeek = utcDate.getUTCDay();
  } else {
    throw new Error('Invalid date input for Schedule Resolver');
  }

  return { dateStr, dayOfWeek };
};

/**
 * Core Schedule Resolver function
 * Resolves the fixed weekly schedule for any given date, taking into account holiday overrides.
 * 
 * @param {string|Date} dateInput 
 * @param {Set<string>|Array<string>} customHolidays Optional custom holiday set
 * @param {Object} customWeeklyMap Optional custom DB weekly schedule map
 * @returns {Object} Complete schedule object
 */
const resolveScheduleForDate = (dateInput, customHolidays = null, customWeeklyMap = null) => {
  const { dateStr, dayOfWeek } = getNormalizedDateInfo(dateInput);

  // Check Holiday override
  const holidaySet = customHolidays 
    ? (customHolidays instanceof Set ? customHolidays : new Set(customHolidays))
    : HOLIDAY_DATES;
  
  const isHoliday = Boolean(holidaySet && holidaySet.has(dateStr));

  // Get base weekly config (from custom map or default)
  const baseDayConfig = (customWeeklyMap && customWeeklyMap[dayOfWeek]) 
    ? customWeeklyMap[dayOfWeek] 
    : DEFAULT_WEEKLY_CONFIG[dayOfWeek];

  if (isHoliday) {
    return {
      date: dateStr,
      dayOfWeek,
      dayName: baseDayConfig.dayName,
      isWorkingDay: false,
      isHalfDay: false,
      isOff: true,
      isHoliday: true,
      startTime: null,
      endTime: null,
      breakStartTime: null,
      breakEndTime: null,
      standardHours: 0,
      standardMinutes: 0,
      workdayValue: 0.0,
      gracePeriodMinutes: baseDayConfig.gracePeriodMinutes || 0
    };
  }

  return {
    date: dateStr,
    dayOfWeek,
    dayName: baseDayConfig.dayName,
    isWorkingDay: baseDayConfig.isWorkingDay,
    isHalfDay: baseDayConfig.isHalfDay,
    isOff: !baseDayConfig.isWorkingDay,
    isHoliday: false,
    startTime: baseDayConfig.startTime,
    endTime: baseDayConfig.endTime,
    breakStartTime: baseDayConfig.breakStartTime || null,
    breakEndTime: baseDayConfig.breakEndTime || null,
    standardHours: baseDayConfig.standardHours,
    standardMinutes: baseDayConfig.standardMinutes,
    workdayValue: baseDayConfig.workdayValue,
    gracePeriodMinutes: baseDayConfig.gracePeriodMinutes || 5
  };
};

/**
 * Calculate dynamic standard work days for a month/year based on daily schedule resolution
 * @param {number} month (1-12)
 * @param {number} year (e.g. 2026)
 * @param {Set<string>} customHolidays 
 * @returns {{ standardWorkDays: number, totalCalendarDays: number, scheduleDays: Array<Object> }}
 */
const calculateMonthStandardWorkDays = (month, year, customHolidays = null) => {
  const daysInMonth = new Date(year, month, 0).getDate();
  let standardWorkDays = 0;
  const scheduleDays = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dayStr = String(day).padStart(2, '0');
    const monthStr = String(month).padStart(2, '0');
    const dateStr = `${year}-${monthStr}-${dayStr}`;

    const daySchedule = resolveScheduleForDate(dateStr, customHolidays);
    scheduleDays.push(daySchedule);
    standardWorkDays += daySchedule.workdayValue;
  }

  return {
    standardWorkDays: Math.round(standardWorkDays * 100) / 100,
    totalCalendarDays: daysInMonth,
    scheduleDays
  };
};

module.exports = {
  DEFAULT_WEEKLY_CONFIG,
  getNormalizedDateInfo,
  resolveScheduleForDate,
  calculateMonthStandardWorkDays
};
