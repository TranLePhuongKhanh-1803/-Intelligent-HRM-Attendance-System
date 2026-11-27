const Shift = require('../models/Shift');
const { parseTime } = require('../utils/timeUtils');

exports.getShifts = async (req, res) => {
  try {
    const shifts = await Shift.find();
    res.json(shifts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getShiftById = async (req, res) => {
  try {
    const shift = await Shift.findById(req.params.id);
    if (!shift) return res.status(404).json({ message: 'Không tìm thấy ca làm việc' });
    res.json(shift);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createShift = async (req, res) => {
  try {
    const { name, code, startTime, endTime, breakStartTime, breakEndTime, workingHours, gracePeriodMinutes, isActive, description } = req.body;
    
    // Time validation format HH:mm
    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
      return res.status(400).json({ message: 'Định dạng giờ không hợp lệ (HH:mm)' });
    }
    if (breakStartTime && !timeRegex.test(breakStartTime)) return res.status(400).json({ message: 'Định dạng giờ nghỉ không hợp lệ (HH:mm)' });
    if (breakEndTime && !timeRegex.test(breakEndTime)) return res.status(400).json({ message: 'Định dạng giờ nghỉ không hợp lệ (HH:mm)' });

    // Automatically determine isOvernight
    const startMins = parseTime(startTime);
    const endMins = parseTime(endTime);
    const isOvernight = endMins <= startMins;

    const shift = await Shift.create({
      name, code, startTime, endTime, breakStartTime, breakEndTime, workingHours,
      isOvernight, gracePeriodMinutes, isActive, description
    });
    res.status(201).json(shift);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.updateShift = async (req, res) => {
  try {
    const { name, code, startTime, endTime, breakStartTime, breakEndTime, workingHours, gracePeriodMinutes, isActive, description } = req.body;
    
    // Time validation format HH:mm
    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (startTime && !timeRegex.test(startTime)) return res.status(400).json({ message: 'Định dạng giờ không hợp lệ (HH:mm)' });
    if (endTime && !timeRegex.test(endTime)) return res.status(400).json({ message: 'Định dạng giờ không hợp lệ (HH:mm)' });
    if (breakStartTime && !timeRegex.test(breakStartTime)) return res.status(400).json({ message: 'Định dạng giờ nghỉ không hợp lệ (HH:mm)' });
    if (breakEndTime && !timeRegex.test(breakEndTime)) return res.status(400).json({ message: 'Định dạng giờ nghỉ không hợp lệ (HH:mm)' });

    const shift = await Shift.findById(req.params.id);
    if (!shift) return res.status(404).json({ message: 'Không tìm thấy ca làm việc' });

    let isOvernight = shift.isOvernight;
    if (startTime || endTime) {
      const startMins = parseTime(startTime || shift.startTime);
      const endMins = parseTime(endTime || shift.endTime);
      isOvernight = endMins <= startMins;
    }

    const updated = await Shift.findByIdAndUpdate(
      req.params.id,
      { name, code, startTime, endTime, breakStartTime, breakEndTime, workingHours, isOvernight, gracePeriodMinutes, isActive, description },
      { new: true, runValidators: true }
    );
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.deleteShift = async (req, res) => {
  try {
    // Ideally we should check if WorkSchedules exist for this shift before deleting.
    const shift = await Shift.findByIdAndDelete(req.params.id);
    if (!shift) return res.status(404).json({ message: 'Không tìm thấy ca làm việc' });
    res.json({ message: 'Đã xóa ca làm việc' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
