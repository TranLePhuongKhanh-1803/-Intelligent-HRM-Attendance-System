const mongoose = require('mongoose');

const salarySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  month: {
    type: Number,
    required: true,
    min: 1,
    max: 12,
  },
  year: {
    type: Number,
    required: true,
  },
  basicSalary: {
    type: Number,
    required: true,
  },
  allowance: {
    type: Number,
    default: 0,
  },
  standardWorkDays: {
    type: Number,
    default: 0,
  },
  actualWorkDays: {
    type: Number,
    default: 0,
  },
  paidLeaveDays: {
    type: Number,
    default: 0,
  },
  unpaidLeaveDays: {
    type: Number,
    default: 0,
  },
  overtimeMinutes: {
    type: Number,
    default: 0,
  },
  overtimePay: {
    type: Number,
    default: 0,
  },
  latePenalty: {
    type: Number,
    default: 0,
  },
  earlyLeavePenalty: {
    type: Number,
    default: 0,
  },
  insuranceDeduction: {
    type: Number,
    default: 0,
  },
  otherDeductions: {
    type: Number,
    default: 0,
  },
  bonus: {
    type: Number,
    default: 0,
  },
  grossSalary: {
    type: Number,
    default: 0,
  },
  netSalary: {
    type: Number,
    default: 0,
  },
  status: {
    type: String,
    enum: ['draft', 'locked', 'published'],
    default: 'draft',
  }
}, {
  timestamps: true,
});

// Prevent duplicate salary for same user + month + year
salarySchema.index({ userId: 1, month: 1, year: 1 }, { unique: true });

module.exports = mongoose.model('Salary', salarySchema);
