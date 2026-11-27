const path = require('path');
const mongoose = require('mongoose');
const SalaryConfig = require('./models/SalaryConfig');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const seedConfigs = [
  { key: 'STANDARD_WORK_HOURS', name: 'Giờ làm việc tiêu chuẩn / ngày', value: 8, valueType: 'number', category: 'attendance', description: 'Số giờ làm việc tiêu chuẩn trong 1 ngày' },
  { key: 'OVERTIME_WEEKDAY_MULTIPLIER', name: 'Hệ số OT Ngày thường', value: 1.5, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ ngày thường' },
  { key: 'OVERTIME_WEEKEND_MULTIPLIER', name: 'Hệ số OT Cuối tuần', value: 2.0, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ cuối tuần' },
  { key: 'OVERTIME_HOLIDAY_MULTIPLIER', name: 'Hệ số OT Ngày lễ', value: 3.0, valueType: 'number', category: 'overtime', description: 'Hệ số nhân lương làm thêm giờ ngày lễ' },
  { key: 'INSURANCE_RATE', name: 'Tỷ lệ đóng Bảo hiểm', value: 10.5, valueType: 'percentage', category: 'insurance', description: 'Phần trăm khấu trừ lương để đóng bảo hiểm' },
  { key: 'INSURANCE_MIN_DAYS', name: 'Số ngày tối thiểu đóng Bảo hiểm', value: 14, valueType: 'number', category: 'insurance', description: 'Số ngày làm việc thực tế tối thiểu để phải đóng bảo hiểm' },
  { key: 'LATE_PENALTY_TIER_1', name: 'Phạt đi trễ Mức 1 (6-15p)', value: 20000, valueType: 'number', category: 'deduction', description: 'Phạt tiền khi đi trễ từ 6 đến 15 phút' },
  { key: 'LATE_PENALTY_TIER_2', name: 'Phạt đi trễ Mức 2 (16-30p)', value: 50000, valueType: 'number', category: 'deduction', description: 'Phạt tiền khi đi trễ từ 16 đến 30 phút' },
  { key: 'LATE_PENALTY_TIER_3', name: 'Phạt đi trễ Mức 3 (>30p)', value: 100000, valueType: 'number', category: 'deduction', description: 'Phạt tiền khi đi trễ trên 30 phút' },
  { key: 'WORKDAY_HALF_DAY_MINUTES', name: 'Ngưỡng tính nửa ngày công (phút)', value: 240, valueType: 'number', category: 'attendance', description: 'Số phút tối thiểu để được tính 0.5 ngày công' },
  { key: 'WORKDAY_FULL_DAY_MINUTES', name: 'Ngưỡng tính một ngày công (phút)', value: 450, valueType: 'number', category: 'attendance', description: 'Số phút tối thiểu để được tính 1 ngày công' },
];

const seedSalaryConfigs = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hrm-attendance');

    console.log('Connected to MongoDB');
    const effDate = new Date('2020-01-01T00:00:00.000Z'); // effective from a long time ago

    for (const config of seedConfigs) {
      const existing = await SalaryConfig.findOne({ key: config.key, isActive: true });
      if (!existing) {
        await SalaryConfig.create({
          ...config,
          effectiveFrom: effDate,
        });
        console.log(`Seeded: ${config.key}`);
      } else {
        console.log(`Skipped existing: ${config.key}`);
      }
    }

    console.log('Seed Salary Configs Completed!');
    process.exit();
  } catch (error) {
    console.error('Error seeding configs:', error);
    process.exit(1);
  }
};

seedSalaryConfigs();
