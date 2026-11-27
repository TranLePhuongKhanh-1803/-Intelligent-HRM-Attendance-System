const mongoose = require('mongoose');

const appendixSchema = new mongoose.Schema({
  appendixNumber: {
    type: String,
    required: [true, 'Vui lòng nhập số phụ lục HĐLĐ'],
    trim: true,
  },
  signDate: {
    type: Date,
    default: Date.now,
  },
  effectiveDate: {
    type: Date,
    required: [true, 'Vui lòng chọn ngày hiệu lực'],
  },
  adjustmentType: {
    type: String,
    enum: ['Salary', 'Position', 'Location', 'Terms', 'Other'],
    default: 'Salary',
  },
  content: {
    type: String,
    required: [true, 'Vui lòng nhập nội dung điều chỉnh'],
  },
  newBasicSalary: {
    type: Number,
    default: null,
  },
  newAllowance: {
    type: Number,
    default: null,
  },
  documentUrl: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  }
});

const contractSchema = new mongoose.Schema({
  contractNumber: {
    type: String,
    trim: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  contractType: {
    type: String,
    enum: ['Probation', '1 Year', '3 Years', 'Indefinite', 'Freelance', 'Definite_1Y', 'Definite_3Y'],
    required: [true, 'Vui lòng chọn loại hợp đồng'],
  },
  startDate: {
    type: Date,
    required: true,
  },
  endDate: {
    type: Date,
    default: null,
  },
  signDate: {
    type: Date,
    default: Date.now,
  },
  basicSalary: {
    type: Number,
    required: true,
  },
  allowance: {
    type: Number,
    default: 0,
  },
  jobTitle: {
    type: String,
    default: '',
  },
  workLocation: {
    type: String,
    default: 'Trụ sở chính',
  },
  signerName: {
    type: String,
    default: 'Đại diện công ty',
    trim: true,
  },
  paymentMethod: {
    type: String,
    enum: ['Chuyển khoản', 'Tiền mặt'],
    default: 'Chuyển khoản',
  },
  status: {
    type: String,
    enum: ['Active', 'Expired', 'Renewed', 'Terminated'],
    default: 'Active',
  },
  note: {
    type: String,
    default: '',
  },
  documentUrl: {
    type: String,
    default: '',
  },
  parentContract: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Contract',
    default: null,
  },
  renewedContract: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Contract',
    default: null,
  },
  appendices: [appendixSchema],
  history: [
    {
      date: {
        type: Date,
        default: Date.now,
      },
      action: {
        type: String,
        required: true,
      },
    },
  ],
}, { timestamps: true });

// Auto generate sequential contractNumber (HDLD-YYYY-0001) before save if missing
contractSchema.pre('save', async function (next) {
  try {
    if (!this.contractNumber) {
      const year = new Date(this.startDate || Date.now()).getFullYear();
      const prefix = `HDLD-${year}-`;
      const existing = await this.constructor
        .find({ contractNumber: { $regex: `^${prefix}\\d{4}$` } })
        .select('contractNumber')
        .lean();

      let maxSeq = 0;
      for (const item of existing) {
        const parts = String(item.contractNumber || '').split('-');
        const seq = parseInt(parts[2], 10);
        // Ignore legacy 4-digit random numbers >= 1000 when computing sequential index
        if (!Number.isNaN(seq) && seq > maxSeq && seq < 1000) {
          maxSeq = seq;
        }
      }
      this.contractNumber = `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
    }
    next();
  } catch (err) {
    next(err);
  }
});

module.exports = mongoose.model('Contract', contractSchema);

