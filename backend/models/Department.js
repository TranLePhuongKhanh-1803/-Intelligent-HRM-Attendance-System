const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Vui lòng nhập tên phòng ban'],
    unique: true,
    trim: true,
  },
  code: {
    type: String,
    required: [true, 'Vui lòng nhập mã phòng ban'],
    unique: true,
    trim: true,
    uppercase: true,
  },
  managerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  description: {
    type: String,
    default: '',
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  // Cấu hình Mở / Đóng đợt đăng ký Làm thêm giờ (OT) do Trưởng phòng ban kiểm soát
  otOpen: {
    type: Boolean,
    default: false,
  },
  otSessionTitle: {
    type: String,
    default: '',
  },
  otAllowedDate: {
    type: String,
    default: '',
  },
  otDefaultStartTime: {
    type: String,
    default: '17:30',
  },
  otDefaultEndTime: {
    type: String,
    default: '19:30',
  },
  otUpdatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  otUpdatedAt: {
    type: Date,
    default: null,
  }
}, { timestamps: true });

module.exports = mongoose.model('Department', departmentSchema);
