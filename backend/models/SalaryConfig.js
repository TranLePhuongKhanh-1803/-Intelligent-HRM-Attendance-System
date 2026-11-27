const mongoose = require('mongoose');

const salaryConfigSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
    index: true,
  },
  name: {
    type: String,
    required: true,
  },
  value: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  valueType: {
    type: String,
    enum: ['number', 'percentage', 'boolean', 'string'],
    required: true,
  },
  category: {
    type: String,
    enum: ['attendance', 'overtime', 'allowance', 'deduction', 'penalty', 'insurance', 'tax', 'payroll'],
    required: true,
  },
  description: {
    type: String,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  effectiveFrom: {
    type: Date,
    required: true,
  },
  effectiveTo: {
    type: Date,
    default: null,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  }
}, {
  timestamps: true,
});

// Validate effectiveFrom <= effectiveTo
salaryConfigSchema.pre('save', function (next) {
  if (this.effectiveTo) {
    // Ensure effectiveTo covers the end of the day
    const toDate = new Date(this.effectiveTo);
    toDate.setUTCHours(23, 59, 59, 999);
    this.effectiveTo = toDate;
  }

  if (this.effectiveTo && this.effectiveFrom > this.effectiveTo) {
    return next(new Error('Ngày bắt đầu hiệu lực (effectiveFrom) không thể lớn hơn ngày kết thúc (effectiveTo).'));
  }
  
  if (this.valueType === 'number' || this.valueType === 'percentage') {
    const parsed = Number(this.value);
    if (isNaN(parsed)) {
      return next(new Error(`Giá trị cấu hình '${this.key}' phải là số hợp lệ.`));
    }
    this.value = parsed;
  }
  
  next();
});

module.exports = mongoose.model('SalaryConfig', salaryConfigSchema);
