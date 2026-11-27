const mongoose = require('mongoose');

const fixedWorkScheduleSchema = new mongoose.Schema({
  dayOfWeek: {
    type: Number,
    required: true,
    min: 0,
    max: 6,
    unique: true
  }, // 0: Sunday, 1: Monday, 2: Tuesday, 3: Wednesday, 4: Thursday, 5: Friday, 6: Saturday
  dayName: {
    type: String,
    required: true
  }, // 'Thứ 2', 'Thứ 3', ... 'Thứ 7', 'Chủ nhật'
  isWorkingDay: {
    type: Boolean,
    default: true
  },
  isHalfDay: {
    type: Boolean,
    default: false
  },
  startTime: {
    type: String,
    default: '08:00'
  }, // 'HH:mm'
  endTime: {
    type: String,
    default: '17:00'
  },   // 'HH:mm'
  breakStartTime: {
    type: String,
    default: '12:00'
  },
  breakEndTime: {
    type: String,
    default: '13:00'
  },
  standardHours: {
    type: Number,
    default: 8
  },
  standardMinutes: {
    type: Number,
    default: 480
  },
  workdayValue: {
    type: Number,
    default: 1.0
  }, // 1.0 for Mon-Fri, 0.5 for Sat, 0 for Sun
  gracePeriodMinutes: {
    type: Number,
    default: 5
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

module.exports = mongoose.model('FixedWorkSchedule', fixedWorkScheduleSchema);
