const FixedWorkSchedule = require('../models/FixedWorkSchedule');
const WorkSchedule = require('../models/WorkSchedule');
const { DEFAULT_WEEKLY_CONFIG } = require('../utils/scheduleResolver');

/**
 * Seed or get Fixed Weekly Schedules
 */
const getWorkSchedules = async (req, res) => {
  try {
    let schedules = await FixedWorkSchedule.find().sort({ dayOfWeek: 1 });

    if (schedules.length === 0) {
      // Seed default weekly schedules
      const seedItems = Object.values(DEFAULT_WEEKLY_CONFIG);
      schedules = await FixedWorkSchedule.insertMany(seedItems);
    }

    // Sort Monday (1) to Saturday (6), then Sunday (0) at the end for natural display
    const sorted = [...schedules].sort((a, b) => {
      const orderA = a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
      const orderB = b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
      return orderA - orderB;
    });

    res.json(sorted);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

/**
 * Update a specific day's fixed schedule
 */
const updateWorkSchedule = async (req, res) => {
  try {
    const { id } = req.params; // Can be MongoDB _id or dayOfWeek number
    const { startTime, endTime, isWorkingDay, isHalfDay, standardHours, gracePeriodMinutes, breakStartTime, breakEndTime } = req.body;

    let query = {};
    if (/^[0-6]$/.test(id)) {
      query = { dayOfWeek: Number(id) };
    } else {
      query = { _id: id };
    }

    let schedule = await FixedWorkSchedule.findOne(query);
    if (!schedule) {
      return res.status(404).json({ message: 'Không tìm thấy cấu hình lịch làm việc.' });
    }

    if (startTime !== undefined) schedule.startTime = startTime;
    if (endTime !== undefined) schedule.endTime = endTime;
    if (isWorkingDay !== undefined) schedule.isWorkingDay = isWorkingDay;
    if (isHalfDay !== undefined) {
      schedule.isHalfDay = isHalfDay;
      schedule.workdayValue = isHalfDay ? 0.5 : (schedule.isWorkingDay ? 1.0 : 0.0);
    }
    if (standardHours !== undefined) {
      schedule.standardHours = standardHours;
      schedule.standardMinutes = standardHours * 60;
    }
    if (gracePeriodMinutes !== undefined) schedule.gracePeriodMinutes = gracePeriodMinutes;
    if (breakStartTime !== undefined) schedule.breakStartTime = breakStartTime;
    if (breakEndTime !== undefined) schedule.breakEndTime = breakEndTime;

    await schedule.save();

    res.json({
      message: `Đã cập nhật lịch làm việc cho ${schedule.dayName}`,
      schedule
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

/**
 * Batch update entire weekly schedule
 */
const updateWeeklySchedule = async (req, res) => {
  try {
    const { schedules } = req.body;
    if (!Array.isArray(schedules)) {
      return res.status(400).json({ message: 'Dữ liệu không hợp lệ, yêu cầu mảng schedules.' });
    }

    for (const item of schedules) {
      if (item.dayOfWeek !== undefined) {
        await FixedWorkSchedule.findOneAndUpdate(
          { dayOfWeek: item.dayOfWeek },
          { $set: item },
          { upsert: true, new: true }
        );
      }
    }

    const updated = await FixedWorkSchedule.find().sort({ dayOfWeek: 1 });
    res.json({
      message: 'Cập nhật toàn bộ lịch làm việc cố định thành công.',
      schedules: updated
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// Legacy stubs for backward compatibility
const createWorkSchedule = async (req, res) => {
  return res.status(200).json({ message: 'Hệ thống đã chuyển sang lịch cố định hàng tuần. Không cần phân ca thủ công.' });
};

const deleteWorkSchedule = async (req, res) => {
  return res.status(200).json({ message: 'Hệ thống đã chuyển sang lịch cố định hàng tuần.' });
};

module.exports = {
  getWorkSchedules,
  updateWorkSchedule,
  updateWeeklySchedule,
  createWorkSchedule,
  deleteWorkSchedule
};
