const mongoose = require('mongoose');

const workScheduleSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  shift: { type: mongoose.Schema.Types.ObjectId, ref: 'Shift', required: true },
  date: { type: String, required: true }, // Format YYYY-MM-DD
  status: { type: String, enum: ['scheduled', 'cancelled', 'completed'], default: 'scheduled' },
  note: { type: String, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

// Ensure a user can only have one shift per day (as per requirements)
workScheduleSchema.index({ user: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('WorkSchedule', workScheduleSchema);
