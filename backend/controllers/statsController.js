const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Salary = require('../models/Salary');
const LeaveRequest = require('../models/LeaveRequest');

// Helper: Get VN date string
const getVNDateString = (date = new Date()) => {
  return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
};

// Helper: Resolve Position Name safely (never return raw ObjectId)
const resolvePositionName = (pos, fallbackJobTitle = '') => {
  if (pos && typeof pos === 'object' && pos.name) {
    return pos.name;
  }
  if (pos && typeof pos === 'string' && !/^[0-9a-fA-F]{24}$/.test(pos.trim()) && pos.trim() !== '') {
    return pos.trim();
  }
  if (fallbackJobTitle && typeof fallbackJobTitle === 'string' && !/^[0-9a-fA-F]{24}$/.test(fallbackJobTitle.trim()) && fallbackJobTitle.trim() !== '') {
    return fallbackJobTitle.trim();
  }
  return 'Chưa cập nhật';
};

// Helper: Check if user has company-wide HR or Accounting scope
const checkCompanyWideScope = async (user) => {
  if (!user) return { isHR: false, isAccounting: false };
  if (user.role === 'admin') return { isHR: true, isAccounting: true };

  let deptName = '';
  if (user.department) {
    if (typeof user.department === 'object' && user.department.name) {
      deptName = user.department.name;
    } else {
      const Department = require('../models/Department');
      const d = await Department.findById(user.department).select('name');
      if (d) deptName = d.name;
    }
  }
  const lower = deptName.toLowerCase();
  const isHR =
    Boolean(user.permissions?.includes('manage_hr')) ||
    (user.role === 'manager' && (deptName === 'HR' || lower.includes('hr') || lower.includes('nhân sự')));
  const isAccounting =
    Boolean(user.permissions?.includes('manage_salary')) ||
    (user.role === 'manager' && (deptName === 'Accounting' || lower.includes('kế toán') || lower.includes('accounting')));

  return { isHR, isAccounting, deptName };
};

// Helper: Get base user query constraints (Line Manager & Accounting Manager are scoped to their department for HR/Attendance; only HR Manager and Admin have company-wide HR/Attendance scope)
const getUserConstraints = async (user) => {
  const userQuery = { role: { $in: ['employee', 'manager'] }, isActive: true };
  let departmentUserIds = null;

  if (user && user.role === 'manager') {
    const { isHR } = await checkCompanyWideScope(user);
    if (!isHR) {
      const deptId = user.department?._id || user.department;
      userQuery.department = deptId;
      const departmentUsers = await User.find({ department: deptId }).select('_id');
      departmentUserIds = departmentUsers.map(u => u._id);
    }
  }

  return { userQuery, departmentUserIds };
};

// @desc    Get attendance trend (last 30 days)
// @route   GET /api/stats/attendance-trend
const getAttendanceTrend = async (req, res) => {
  try {
    const { departmentUserIds } = await getUserConstraints(req.user);
    const days = 30;
    const today = new Date();
    const dateList = [];

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      dateList.push(getVNDateString(d));
    }

    const fromDate = dateList[0];
    const toDate = dateList[dateList.length - 1];
    const matchQuery = {
      date: { $gte: fromDate, $lte: toDate },
      status: { $ne: 'absent' }
    };
    if (departmentUserIds) {
      matchQuery.userId = { $in: departmentUserIds };
    }

    // Single aggregate query instead of 60 sequential countDocuments queries
    const aggRows = await Attendance.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$date',
          total: { $sum: 1 },
          late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } }
        }
      }
    ]);

    const aggMap = new Map(aggRows.map(r => [r._id, r]));

    const result = dateList.map(dateStr => {
      const stat = aggMap.get(dateStr) || { total: 0, late: 0 };
      const total = stat.total || 0;
      const late = stat.late || 0;
      const onTime = Math.max(0, total - late);
      const parts = dateStr.split('-');
      const label = `${parts[2]}/${parts[1]}`;
      return { date: dateStr, label, total, onTime, late };
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get department statistics
// @route   GET /api/stats/department
const getDepartmentStats = async (req, res) => {
  try {
    const today = getVNDateString();
    const Department = require('../models/Department');
    
    const { isHR } = await checkCompanyWideScope(req.user);
    let myDept = null;
    if (req.user && req.user.department) {
      const deptId = req.user.department?._id || req.user.department;
      myDept = await Department.findById(deptId);
    }
    
    // For department-scoped manager (not HR Manager, not Admin): only show their own department
    const isDepartmentScoped = req.user && req.user.role === 'manager' && !isHR;
    
    let departments = [];
    if (isDepartmentScoped && myDept) {
      departments = [myDept];
    } else {
      departments = await Department.find({ isActive: true });
    }
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const fromDate = getVNDateString(thirtyDaysAgo);

    const deptIds = departments.map(d => d._id);
    const activeUsers = await User.find({
      department: { $in: deptIds },
      role: { $in: ['employee', 'manager'] },
      isActive: true
    }).select('_id department');

    const deptUsersMap = new Map();
    const userToDeptMap = new Map();
    departments.forEach(d => deptUsersMap.set(String(d._id), []));
    activeUsers.forEach(u => {
      const key = String(u.department);
      if (deptUsersMap.has(key)) {
        deptUsersMap.get(key).push(u._id);
        userToDeptMap.set(String(u._id), key);
      }
    });

    const allActiveUserIds = activeUsers.map(u => u._id);

    // Single aggregate query across all departments instead of 3 * N countDocuments queries
    const aggByUser = allActiveUserIds.length > 0
      ? await Attendance.aggregate([
          {
            $match: {
              userId: { $in: allActiveUserIds },
              date: { $gte: fromDate, $lte: today },
              status: { $ne: 'absent' }
            }
          },
          {
            $group: {
              _id: '$userId',
              monthlyTotal: { $sum: 1 },
              todayCheckedIn: {
                $sum: { $cond: [{ $eq: ['$date', today] }, 1, 0] }
              },
              todayLate: {
                $sum: {
                  $cond: [
                    { $and: [{ $eq: ['$date', today] }, { $eq: ['$status', 'late'] }] },
                    1,
                    0
                  ]
                }
              }
            }
          }
        ])
      : [];

    const deptAggMap = new Map();
    departments.forEach(d =>
      deptAggMap.set(String(d._id), { checkedIn: 0, late: 0, monthlyTotal: 0 })
    );

    aggByUser.forEach(row => {
      const deptKey = userToDeptMap.get(String(row._id));
      if (deptKey && deptAggMap.has(deptKey)) {
        const curr = deptAggMap.get(deptKey);
        curr.checkedIn += row.todayCheckedIn || 0;
        curr.late += row.todayLate || 0;
        curr.monthlyTotal += row.monthlyTotal || 0;
      }
    });

    const result = departments.map((dept) => {
      const deptKey = String(dept._id);
      const userIds = deptUsersMap.get(deptKey) || [];
      const totalEmployees = userIds.length;
      const stat = deptAggMap.get(deptKey) || { checkedIn: 0, late: 0, monthlyTotal: 0 };

      return {
        department: dept.name,
        totalEmployees,
        checkedIn: stat.checkedIn,
        absent: Math.max(0, totalEmployees - stat.checkedIn),
        late: stat.late,
        monthlyAttendance: stat.monthlyTotal,
      };
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get check-in method distribution
// @route   GET /api/stats/method
const getMethodStats = async (req, res) => {
  try {
    const { departmentUserIds } = await getUserConstraints(req.user);
    const baseQuery = departmentUserIds ? { userId: { $in: departmentUserIds } } : {};

    const face = await Attendance.countDocuments({ ...baseQuery, method: 'face' });
    const qr = await Attendance.countDocuments({ ...baseQuery, method: 'qr' });
    
    res.json([
      { name: 'Face Recognition', value: face, color: '#3b82f6' },
      { name: 'QR Code', value: qr, color: '#10b981' },
    ]);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get salary overview (last 6 months)
// @route   GET /api/stats/salary
const getSalaryStats = async (req, res) => {
  try {
    const { isHR, isAccounting } = await checkCompanyWideScope(req.user);
    const { departmentUserIds } = await getUserConstraints(req.user);
    const baseQuery = (!isHR && !isAccounting && departmentUserIds) ? { userId: { $in: departmentUserIds } } : {};

    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ month: d.getMonth() + 1, year: d.getFullYear() });
    }

    // Single query for all 6 months instead of 6 separate Salary.find queries
    const allSalaries = await Salary.find({
      ...baseQuery,
      $or: months.map(({ month, year }) => ({ month, year }))
    });

    const result = months.map(({ month, year }) => {
      const salaries = allSalaries.filter(s => s.month === month && s.year === year);

      const totalFund = salaries.reduce((sum, s) => sum + (s.netSalary ?? s.grossSalary ?? s.finalSalary ?? 0), 0);
      const totalGross = salaries.reduce((sum, s) => sum + (s.grossSalary ?? s.finalSalary ?? 0), 0);
      const totalBonus = salaries.reduce((sum, s) => sum + (s.bonus || 0), 0);
      const totalPenalty = salaries.reduce(
        (sum, s) => sum + ((s.latePenalty || 0) + (s.earlyLeavePenalty || 0) + (s.otherDeductions || 0) + (s.penalty || 0)),
        0
      );
      const count = salaries.length;

      return {
        label: `T${month}/${year}`,
        month,
        year,
        totalFund,
        totalGross,
        totalBonus,
        totalPenalty,
        employeeCount: count,
      };
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get overview summary
// @route   GET /api/stats/overview
const getOverviewStats = async (req, res) => {
  try {
    const today = getVNDateString();
    const { isHR, isAccounting } = await checkCompanyWideScope(req.user);
    const { userQuery, departmentUserIds } = await getUserConstraints(req.user);
    
    // Core query for Attendance and Leaves (scoped to department for non-HR managers; salaryQuery is company-wide for Accounting/HR/Admin)
    const attendanceQuery = departmentUserIds
      ? { date: today, userId: { $in: departmentUserIds }, status: { $ne: 'absent' } }
      : { date: today, status: { $ne: 'absent' } };
    const leaveQuery = departmentUserIds ? { status: 'pending', user: { $in: departmentUserIds } } : { status: 'pending' };
    const salaryQuery = (!isHR && !isAccounting && departmentUserIds) ? { userId: { $in: departmentUserIds } } : {};
    const faceQuery = { ...userQuery, faceEmbedding: { $exists: true, $ne: [] } };
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const [
      totalEmployees,
      todayCheckedIn,
      todayLate,
      pendingLeaves,
      monthlySalaries,
      faceRegistered
    ] = await Promise.all([
      User.countDocuments(userQuery),
      Attendance.countDocuments(attendanceQuery),
      Attendance.countDocuments({ ...attendanceQuery, status: 'late' }),
      LeaveRequest.countDocuments(leaveQuery),
      Salary.find({ ...salaryQuery, month: currentMonth, year: currentYear }),
      User.countDocuments(faceQuery)
    ]);

    const totalSalaryFund = monthlySalaries.reduce((sum, s) => sum + (s.netSalary ?? s.grossSalary ?? s.finalSalary ?? 0), 0);

    // Organization & Contract real statistics
    const Department = require('../models/Department');
    const Contract = require('../models/Contract');
    const AttendanceRegularization = require('../models/AttendanceRegularization');
    const OvertimeRequest = require('../models/OvertimeRequest');
    const RecruitmentProposal = require('../models/RecruitmentProposal');
    const RewardProposal = require('../models/RewardProposal');

    const totalDepartments = await Department.countDocuments({ isActive: true });

    const thirtyDaysFromNow = new Date(now);
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
    const sixtyDaysFromNow = new Date(now);
    sixtyDaysFromNow.setDate(sixtyDaysFromNow.getDate() + 60);

    const contractBaseQuery = departmentUserIds
      ? { status: 'Active', user: { $in: departmentUserIds } }
      : { status: 'Active' };

    const expiringContracts = await Contract.countDocuments({
      ...contractBaseQuery,
      endDate: { $ne: null, $gte: now, $lte: thirtyDaysFromNow }
    });

    const activeContracts = await Contract.find(contractBaseQuery)
      .select('contractNumber contractType startDate endDate basicSalary jobTitle user status createdAt')
      .populate({
        path: 'user',
        select: 'name email employeeCode department position isActive',
        populate: [
          { path: 'department', select: 'name' },
          { path: 'position', select: 'name' }
        ]
      })
      .sort({ endDate: 1 });

    const permanentContracts = activeContracts.filter(c => c.contractType === 'Indefinite').length;
    const probationContracts = activeContracts.filter(c => c.contractType === 'Probation').length;
    const definite1YContracts = activeContracts.filter(c => ['1 Year', 'Definite_1Y'].includes(c.contractType)).length;
    const definite3YContracts = activeContracts.filter(c => ['3 Years', 'Definite_3Y'].includes(c.contractType)).length;
    const definiteContracts = activeContracts.filter(c =>
      ['1 Year', '3 Years', 'Definite_1Y', 'Definite_3Y', 'Freelance'].includes(c.contractType)
    ).length;

    // Contracts needing attention (expiring within 60 days or probation ending soon)
    const attentionContracts = activeContracts
      .filter(c => c.endDate && new Date(c.endDate) >= now && new Date(c.endDate) <= sixtyDaysFromNow)
      .slice(0, 6)
      .map(c => {
        const daysRemaining = Math.ceil((new Date(c.endDate) - now) / (1000 * 60 * 60 * 24));
        return {
          _id: c._id,
          contractNumber: c.contractNumber,
          contractType: c.contractType,
          startDate: c.startDate,
          endDate: c.endDate,
          daysRemaining,
          employeeName: c.user?.name || 'Nhân viên',
          employeeCode: c.user?.employeeCode || '',
          departmentName: c.user?.department?.name || 'Chưa phân bổ',
          positionName: resolvePositionName(c.user?.position, c.jobTitle),
        };
      });

    // Recent / New Employees (with Position properly populated!)
    const recentUsers = await User.find(userQuery)
      .select('name email employeeCode position department role isActive createdAt avatar faceEmbedding')
      .populate({
        path: 'department',
        select: 'name managerId',
        populate: { path: 'managerId', select: 'name' }
      })
      .populate('position', 'name code')
      .sort({ createdAt: -1 })
      .limit(8);

    const recentEmployees = recentUsers.map(u => {
      const userContract = activeContracts.find(c => String(c.user?._id || c.user) === String(u._id));
      const deptLabel = u.department?.name || 'Chưa phân bổ';
      return {
        _id: u._id,
        employeeCode: u.employeeCode || '',
        employeeId: u.employeeCode || '',
        name: u.name,
        email: u.email,
        position: resolvePositionName(u.position, userContract?.jobTitle),
        departmentName: deptLabel,
        department: deptLabel,
        managerName: u.department?.managerId?.name || 'Ban Giám đốc',
        contractType: userContract?.contractType || null,
        contractNumber: userContract?.contractNumber || null,
        hasFaceRegistered: Boolean(u.faceEmbedding && u.faceEmbedding.length > 0),
        isActive: u.isActive,
        createdAt: u.createdAt,
        avatar: u.avatar
      };
    });

    // Headcount & Contract variation over last 6 months (100% real DB timestamps, parallelized)
    const monthOffsets = [5, 4, 3, 2, 1, 0];
    const headcountTrend = await Promise.all(
      monthOffsets.map(async (i) => {
        const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
        const m = monthStart.getMonth() + 1;
        const y = monthStart.getFullYear();

        const [cumulativeUsers, newHiresInMonth, newContractsInMonth] = await Promise.all([
          User.countDocuments({
            ...userQuery,
            createdAt: { $lte: monthEnd }
          }),
          User.countDocuments({
            ...userQuery,
            createdAt: { $gte: monthStart, $lte: monthEnd }
          }),
          Contract.countDocuments({
            ...(departmentUserIds ? { user: { $in: departmentUserIds } } : {}),
            startDate: { $gte: monthStart, $lte: monthEnd }
          })
        ]);

        const labelStr = `T${m}/${y}`;
        return {
          label: labelStr,
          month: labelStr,
          totalHeadcount: cumulativeUsers,
          newHires: newHiresInMonth,
          newContracts: newContractsInMonth
        };
      })
    );

    // Pending HR operational items (100% real DB counts)
    const regQuery = departmentUserIds ? { status: 'pending', user: { $in: departmentUserIds } } : { status: 'pending' };
    const otQuery = departmentUserIds ? { status: 'pending', user: { $in: departmentUserIds } } : { status: 'pending' };

    const [
      pendingRegularizations,
      pendingOvertime,
      pendingRecruitments,
      approvedRecruitmentsWaitingOnboarding,
      pendingRewards,
      recentRecruitments,
      recentRewards
    ] = await Promise.all([
      AttendanceRegularization.countDocuments(regQuery).catch(() => 0),
      OvertimeRequest.countDocuments(otQuery).catch(() => 0),
      RecruitmentProposal.countDocuments({ status: 'pending' }).catch(() => 0),
      RecruitmentProposal.countDocuments({ status: 'approved' }).catch(() => 0),
      RewardProposal.countDocuments({ status: 'pending' }).catch(() => 0),
      RecruitmentProposal.find()
        .populate('department', 'name')
        .populate('proposer', 'name')
        .sort({ createdAt: -1 })
        .limit(3)
        .catch(() => []),
      RewardProposal.find()
        .populate('recipient', 'name')
        .populate('department', 'name')
        .sort({ createdAt: -1 })
        .limit(3)
        .catch(() => [])
    ]);

    // Real Recent HR Activities feed
    const recentHrActivities = [];
    activeContracts.slice(0, 3).forEach(c => {
      const activityDate = c.createdAt || c.startDate;
      recentHrActivities.push({
        id: `contract-${c._id}`,
        type: 'contract',
        title: `Hợp đồng ${c.contractNumber || c.contractType}`,
        subtitle: `${c.user?.name || 'Nhân sự'} • ${c.user?.department?.name || 'Phòng ban'}`,
        status: c.status,
        date: activityDate,
        createdAt: activityDate
      });
    });
    recentRecruitments.forEach(r => {
      recentHrActivities.push({
        id: `recruit-${r._id}`,
        type: 'recruitment',
        title: `Tuyển dụng: ${r.positionTitle} (${r.quantity} vị trí)`,
        subtitle: `Đề xuất bởi ${r.proposer?.name || 'Trưởng phòng'} • ${r.department?.name || ''}`,
        status: r.status,
        date: r.createdAt,
        createdAt: r.createdAt
      });
    });
    recentRewards.forEach(rw => {
      recentHrActivities.push({
        id: `reward-${rw._id}`,
        type: 'reward',
        title: `Đề xuất khen thưởng: ${rw.recipient?.name || 'Nhân sự'}`,
        subtitle: `${(rw.amount || 0).toLocaleString('vi-VN')} VNĐ • ${rw.department?.name || ''}`,
        status: rw.status,
        date: rw.createdAt,
        createdAt: rw.createdAt
      });
    });
    recentHrActivities.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    res.json({
      totalEmployees,
      activeEmployees: totalEmployees,
      probationEmployees: probationContracts,
      newThisMonth: headcountTrend[headcountTrend.length - 1]?.newHires || 0,
      activeContractsCount: activeContracts.length,
      totalDepartments,
      departmentCount: totalDepartments,
      todayCheckedIn,
      todayAbsent: Math.max(0, totalEmployees - todayCheckedIn),
      todayLate,
      todayOnTime: Math.max(0, todayCheckedIn - todayLate),
      pendingLeaves,
      pendingRegularizations,
      pendingOvertime,
      pendingRecruitments,
      approvedRecruitmentsWaitingOnboarding,
      pendingRewards,
      totalSalaryFund,
      faceRegistered,
      faceNotRegistered: Math.max(0, totalEmployees - faceRegistered),
      attendanceRate: totalEmployees > 0 ? Math.round((todayCheckedIn / totalEmployees) * 100) : 0,
      expiringContracts,
      contractBreakdown: {
        total: activeContracts.length,
        permanent: permanentContracts,
        definite: definiteContracts,
        definite1Y: definite1YContracts,
        definite3Y: definite3YContracts,
        probation: probationContracts,
        unassigned: Math.max(0, totalEmployees - activeContracts.length)
      },
      headcountTrend,
      attentionContracts,
      recentHrActivities: recentHrActivities.slice(0, 6),
      recentEmployees,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get emotion statistics (last 7 days)
// @route   GET /api/stats/emotion
const getEmotionStats = async (req, res) => {
  try {
    const { departmentUserIds } = await getUserConstraints(req.user);
    
    // We want data from the last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const fromDate = getVNDateString(sevenDaysAgo);
    const todayStr = getVNDateString(new Date());

    const baseQuery = departmentUserIds ? { userId: { $in: departmentUserIds } } : {};
    baseQuery.date = { $gte: fromDate, $lte: todayStr };
    // Only count records that have an emotion recorded
    baseQuery.emotion = { $ne: null };

    const records = await Attendance.find(baseQuery).select('emotion');

    // Aggregate counts
    const counts = {
      happy: 0,
      sad: 0,
      angry: 0,
      fear: 0,
      surprise: 0,
      disgust: 0,
      neutral: 0
    };

    records.forEach(r => {
      if (r.emotion && counts[r.emotion] !== undefined) {
        counts[r.emotion]++;
      }
    });

    // Format for frontend charting
    const result = [
      { name: 'Vui vẻ', value: counts.happy, color: '#10b981' }, // Green
      { name: 'Bình thường', value: counts.neutral, color: '#3b82f6' }, // Blue
      { name: 'Buồn / Mệt', value: counts.sad + counts.disgust, color: '#64748b' }, // Gray
      { name: 'Căng thẳng', value: counts.angry + counts.fear, color: '#ef4444' }, // Red
      { name: 'Ngạc nhiên', value: counts.surprise, color: '#f59e0b' } // Orange
    ].filter(item => item.value > 0);

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get top late/absent employees (this month)
// @route   GET /api/stats/top-late
const getTopLateEmployees = async (req, res) => {
  try {
    const { departmentUserIds } = await getUserConstraints(req.user);
    
    const now = new Date();
    const fromDate = getVNDateString(new Date(now.getFullYear(), now.getMonth(), 1));
    const todayStr = getVNDateString(now);

    const baseQuery = departmentUserIds ? { userId: { $in: departmentUserIds } } : {};
    baseQuery.date = { $gte: fromDate, $lte: todayStr };
    baseQuery.status = 'late';

    const records = await Attendance.aggregate([
      { $match: baseQuery },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]);

    // Populate user info
    const populated = await User.populate(records, {
      path: '_id',
      select: 'name avatar department position',
      populate: [
        { path: 'department', select: 'name' },
        { path: 'position', select: 'name' }
      ]
    });
    
    // Format output
    const result = populated.map(item => ({
      user: item._id,
      lateCount: item.count
    })).filter(item => item.user);

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  getAttendanceTrend,
  getDepartmentStats,
  getMethodStats,
  getSalaryStats,
  getOverviewStats,
  getEmotionStats,
  getTopLateEmployees,
};
