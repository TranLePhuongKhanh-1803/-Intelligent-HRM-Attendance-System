const mongoose = require('mongoose');

const shiftSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  startTime: { type: String, required: true }, // Format HH:mm
  endTime: { type: String, required: true },   // Format HH:mm
  breakStartTime: { type: String },            // Format HH:mm
  breakEndTime: { type: String },              // Format HH:mm
  workingHours: { type: Number, required: true, min: 0 },
  isOvernight: { type: Boolean, default: false },
  gracePeriodMinutes: { type: Number, default: 0, min: 0 },
  isActive: { type: Boolean, default: true },
  description: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Shift', shiftSchema);
