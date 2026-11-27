const Contract = require('../models/Contract');
const User = require('../models/User');

// Auto-standardize legacy random 4-digit contract numbers (e.g. HDLD-2025-3182 -> HDLD-2025-0001)
const ensureStandardizedContractNumbers = async () => {
  try {
    const allContracts = await Contract.find()
      .select('_id contractNumber startDate createdAt')
      .sort({ startDate: 1, createdAt: 1 })
      .lean();

    const needsMigration = allContracts.some((c) => {
      if (!c.contractNumber) return true;
      const match = String(c.contractNumber).match(/^HDLD-(\d{4})-(\d{4})$/);
      if (!match) return false;
      return parseInt(match[2], 10) >= 1000;
    });

    if (!needsMigration) return;

    const seqByYear = new Map();
    const usedNumbers = new Set();

    // First pass: preserve already-sequential numbers (< 1000)
    for (const c of allContracts) {
      const match = String(c.contractNumber || '').match(/^HDLD-(\d{4})-(\d{4})$/);
      if (match) {
        const year = match[1];
        const seq = parseInt(match[2], 10);
        if (seq < 1000) {
          usedNumbers.add(c.contractNumber);
          const curMax = seqByYear.get(year) || 0;
          if (seq > curMax) seqByYear.set(year, seq);
        }
      }
    }

    const bulkOps = [];
    for (const c of allContracts) {
      const match = String(c.contractNumber || '').match(/^HDLD-(\d{4})-(\d{4})$/);
      const isRandomLegacy = !c.contractNumber || (match && parseInt(match[2], 10) >= 1000);
      if (!isRandomLegacy) continue;

      const year = String(
        match ? match[1] : new Date(c.startDate || c.createdAt || Date.now()).getFullYear()
      );
      let nextSeq = (seqByYear.get(year) || 0) + 1;
      let candidate = `HDLD-${year}-${String(nextSeq).padStart(4, '0')}`;
      while (usedNumbers.has(candidate)) {
        nextSeq += 1;
        candidate = `HDLD-${year}-${String(nextSeq).padStart(4, '0')}`;
      }
      seqByYear.set(year, nextSeq);
      usedNumbers.add(candidate);

      bulkOps.push({
        updateOne: {
          filter: { _id: c._id },
          update: { $set: { contractNumber: candidate } },
        },
      });
    }

    if (bulkOps.length > 0) {
      await Contract.bulkWrite(bulkOps);
    }
  } catch (err) {
    console.error('ensureStandardizedContractNumbers error:', err.message);
  }
};

// @desc    Get all contracts with filters
// @route   GET /api/contracts
exports.getContracts = async (req, res) => {
  try {
    await ensureStandardizedContractNumbers();
    const filter = {};
    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const isHR = req.user.role === 'admin' ||
      (req.user.permissions && req.user.permissions.includes('manage_hr')) ||
      (req.user.role === 'manager' && (
        deptName === 'HR' ||
        deptName.toLowerCase().includes('hr') ||
        deptName.toLowerCase().includes('nhân sự')
      ));

    if (!isHR) {
      filter.user = req.user._id;
    }

    if (req.query.userId && isHR) {
      filter.user = req.query.userId;
    }

    if (req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status;
    }

    if (req.query.contractType && req.query.contractType !== 'all') {
      filter.contractType = req.query.contractType;
    }

    const contracts = await Contract.find(filter)
      .populate({
        path: 'user',
        select: 'name email employeeCode department position avatar isActive',
        populate: [
          { path: 'department', select: 'name code' },
          { path: 'position', select: 'name' }
        ]
      })
      .populate('parentContract', 'contractNumber contractType startDate endDate')
      .sort({ createdAt: -1 });

    // Optional text search filter
    let result = contracts;
    if (req.query.search) {
      const q = req.query.search.toLowerCase();
      result = contracts.filter(c => 
        (c.contractNumber && c.contractNumber.toLowerCase().includes(q)) ||
        (c.user?.name && c.user.name.toLowerCase().includes(q)) ||
        (c.user?.employeeCode && c.user.employeeCode.toLowerCase().includes(q))
      );
    }

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Get contracts expiring soon (< 30 or 60 days) - UC-37
// @route   GET /api/contracts/expiring
exports.getExpiringContracts = async (req, res) => {
  try {
    await ensureStandardizedContractNumbers();
    const days = parseInt(req.query.days) || 30;
    const now = new Date();
    const futureDate = new Date();
    futureDate.setDate(now.getDate() + days);

    const contracts = await Contract.find({
      status: 'Active',
      endDate: { $ne: null, $gte: now, $lte: futureDate }
    })
      .populate({
        path: 'user',
        select: 'name email employeeCode department position avatar phone',
        populate: [
          { path: 'department', select: 'name code' },
          { path: 'position', select: 'name' }
        ]
      })
      .sort({ endDate: 1 });

    const enriched = contracts.map(c => {
      const daysRemaining = Math.ceil((new Date(c.endDate) - now) / (1000 * 60 * 60 * 24));
      return {
        ...c.toObject(),
        daysRemaining,
        urgency: daysRemaining <= 7 ? 'danger' : (daysRemaining <= 15 ? 'warning' : 'info')
      };
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Get contract by ID
// @route   GET /api/contracts/:id
exports.getContractById = async (req, res) => {
  try {
    await ensureStandardizedContractNumbers();
    const contract = await Contract.findById(req.params.id)
      .populate({
        path: 'user',
        select: 'name email employeeCode department position avatar basicSalary',
        populate: [
          { path: 'department', select: 'name code' },
          { path: 'position', select: 'name' }
        ]
      })
      .populate('parentContract', 'contractNumber contractType startDate endDate basicSalary')
      .populate('renewedContract', 'contractNumber contractType startDate endDate basicSalary');

    if (!contract) return res.status(404).json({ message: 'Không tìm thấy hợp đồng' });
    
    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const isHR = req.user.role === 'admin' ||
      Boolean(req.user.permissions?.includes('manage_hr')) ||
      (req.user.role === 'manager' && (
        deptName === 'HR' ||
        deptName.toLowerCase().includes('hr') ||
        deptName.toLowerCase().includes('nhân sự')
      ));

    if (!isHR) {
      if (String(contract.user?._id || contract.user) !== String(req.user._id)) {
        return res.status(403).json({ message: 'Bạn không có quyền xem hợp đồng này' });
      }
    }
    
    res.json(contract);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Create new contract
// @route   POST /api/contracts
exports.createContract = async (req, res) => {
  try {
    const { 
      contractNumber, user, contractType, startDate, endDate, signDate,
      basicSalary, allowance, jobTitle, workLocation, signerName, paymentMethod,
      status, note, documentUrl 
    } = req.body;
    
    const employee = await User.findById(user).populate('position', 'name');
    if (!employee) {
      return res.status(400).json({ message: 'Người dùng không tồn tại' });
    }

    if (contractNumber) {
      const existing = await Contract.findOne({ contractNumber });
      if (existing) {
        return res.status(400).json({ message: 'Số Hợp đồng này đã tồn tại trong hệ thống' });
      }
    }

    const effectiveSignDate = signDate || startDate || new Date();

    const contract = await Contract.create({ 
      contractNumber,
      user, 
      contractType, 
      startDate, 
      endDate: endDate || null, 
      signDate: effectiveSignDate,
      basicSalary: Number(basicSalary), 
      allowance: allowance ? Number(allowance) : 0,
      jobTitle: jobTitle || employee.position?.name || '',
      workLocation: workLocation || 'Trụ sở chính',
      signerName: signerName || 'Đại diện công ty',
      paymentMethod: paymentMethod || 'Chuyển khoản',
      status: status || 'Active', 
      note, 
      documentUrl,
      history: [
        {
          date: effectiveSignDate,
          action: 'Tạo hợp đồng lao động',
        },
      ],
    });

    // Update user basicSalary and sync
    if (basicSalary && contract.status === 'Active') {
      employee.basicSalary = Number(basicSalary);
      await employee.save();
    }

    const populated = await Contract.findById(contract._id).populate({
      path: 'user',
      select: 'name email employeeCode department position avatar isActive',
      populate: [
        { path: 'department', select: 'name code' },
        { path: 'position', select: 'name' }
      ]
    });
    res.status(201).json(populated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Renew / Extend contract - UC-35
// @route   POST /api/contracts/:id/renew
exports.renewContract = async (req, res) => {
  try {
    const oldContract = await Contract.findById(req.params.id);
    if (!oldContract) {
      return res.status(404).json({ message: 'Không tìm thấy hợp đồng cũ' });
    }

    const { 
      contractNumber, contractType, startDate, endDate, signDate,
      basicSalary, allowance, jobTitle, workLocation, signerName, paymentMethod,
      note, documentUrl 
    } = req.body;

    if (!startDate) {
      return res.status(400).json({ message: 'Vui lòng chọn ngày bắt đầu hợp đồng mới' });
    }

    // Business rule 5a: Ngày bắt đầu hợp đồng mới phải trùng hoặc sau ngày hết hạn hợp đồng cũ
    if (oldContract.endDate && new Date(startDate) < new Date(oldContract.endDate)) {
      return res.status(400).json({ 
        message: 'Ngày bắt đầu hợp đồng mới phải trùng hoặc sau ngày hết hạn hợp đồng cũ' 
      });
    }

    if (contractNumber) {
      const exists = await Contract.findOne({ contractNumber });
      if (exists) {
        return res.status(400).json({ message: 'Số Hợp đồng mới này đã tồn tại' });
      }
    }

    const effectiveSignDate = signDate || startDate || new Date();

    // 1. Create new contract with Active status
    const newContract = await Contract.create({
      contractNumber,
      user: oldContract.user,
      contractType: contractType || oldContract.contractType,
      startDate,
      endDate: endDate || null,
      signDate: effectiveSignDate,
      basicSalary: basicSalary ? Number(basicSalary) : oldContract.basicSalary,
      allowance: allowance !== undefined ? Number(allowance) : oldContract.allowance,
      jobTitle: jobTitle || oldContract.jobTitle,
      workLocation: workLocation || oldContract.workLocation,
      signerName: signerName || oldContract.signerName || 'Đại diện công ty',
      paymentMethod: paymentMethod || oldContract.paymentMethod || 'Chuyển khoản',
      status: 'Active',
      note: note || `Tái ký từ hợp đồng ${oldContract.contractNumber || oldContract._id}`,
      documentUrl: documentUrl || '',
      parentContract: oldContract._id,
      history: [
        {
          date: effectiveSignDate,
          action: `Tạo hợp đồng lao động (Tái ký từ ${oldContract.contractNumber || 'HĐ cũ'})`,
        },
      ],
    });

    // 2. Transition old contract status to Renewed
    oldContract.status = 'Renewed';
    oldContract.renewedContract = newContract._id;
    oldContract.history = oldContract.history || [];
    oldContract.history.push({
      date: new Date(),
      action: `Đã tái ký sang hợp đồng mới (${newContract.contractNumber})`,
    });
    await oldContract.save();

    // 3. Update employee salary if changed
    if (newContract.basicSalary) {
      await User.findByIdAndUpdate(oldContract.user, { basicSalary: newContract.basicSalary });
    }

    const populated = await Contract.findById(newContract._id)
      .populate({
        path: 'user',
        select: 'name email employeeCode department position avatar isActive',
        populate: [
          { path: 'department', select: 'name code' },
          { path: 'position', select: 'name' }
        ]
      })
      .populate('parentContract', 'contractNumber contractType');

    res.status(201).json({
      message: 'Gia hạn và Tái ký Hợp đồng lao động thành công!',
      contract: populated
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Add contract appendix - UC-36
// @route   POST /api/contracts/:id/appendices
exports.createAppendix = async (req, res) => {
  try {
    const contract = await Contract.findById(req.params.id);
    if (!contract) {
      return res.status(404).json({ message: 'Không tìm thấy hợp đồng' });
    }

    if (contract.status !== 'Active') {
      return res.status(400).json({ message: 'Chỉ có thể lập phụ lục cho Hợp đồng đang có hiệu lực (ACTIVE)' });
    }

    const { 
      appendixNumber, signDate, effectiveDate, 
      adjustmentType, content, newBasicSalary, newAllowance, documentUrl 
    } = req.body;

    if (!appendixNumber || !content || !effectiveDate) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ Số phụ lục, Ngày hiệu lực và Nội dung điều chỉnh' });
    }

    // Check duplicate appendixNumber within contract
    const dup = contract.appendices.find(a => a.appendixNumber === appendixNumber);
    if (dup) {
      return res.status(400).json({ message: 'Số Phụ lục HĐLĐ đã tồn tại trong hợp đồng này' });
    }

    const newAppendix = {
      appendixNumber,
      signDate: signDate || new Date(),
      effectiveDate,
      adjustmentType: adjustmentType || 'Salary',
      content,
      newBasicSalary: newBasicSalary ? Number(newBasicSalary) : null,
      newAllowance: newAllowance ? Number(newAllowance) : null,
      documentUrl: documentUrl || '',
    };

    contract.appendices.push(newAppendix);
    contract.history = contract.history || [];
    contract.history.push({
      date: signDate || new Date(),
      action: `Lập phụ lục hợp đồng ${appendixNumber}: ${content}`,
    });

    // If new salary specified, update contract & user
    if (newBasicSalary) {
      contract.basicSalary = Number(newBasicSalary);
      await User.findByIdAndUpdate(contract.user, { basicSalary: Number(newBasicSalary) });
    }
    if (newAllowance !== undefined && newAllowance !== null) {
      contract.allowance = Number(newAllowance);
    }

    await contract.save();

    res.status(201).json({
      message: 'Tạo Phụ lục HĐLĐ thành công!',
      contract
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Update contract
// @route   PUT /api/contracts/:id
exports.updateContract = async (req, res) => {
  try {
    const { 
      contractNumber, contractType, startDate, endDate, signDate, basicSalary, 
      allowance, jobTitle, workLocation, signerName, paymentMethod, status, note, documentUrl 
    } = req.body;

    const contract = await Contract.findById(req.params.id);
    if (!contract) return res.status(404).json({ message: 'Không tìm thấy hợp đồng' });

    if (contractNumber !== undefined) contract.contractNumber = contractNumber;
    if (contractType !== undefined) contract.contractType = contractType;
    if (startDate !== undefined) contract.startDate = startDate;
    if (endDate !== undefined) contract.endDate = endDate;
    if (signDate !== undefined) contract.signDate = signDate;
    if (basicSalary !== undefined) contract.basicSalary = Number(basicSalary);
    if (allowance !== undefined) contract.allowance = Number(allowance);
    if (jobTitle !== undefined) contract.jobTitle = jobTitle;
    if (workLocation !== undefined) contract.workLocation = workLocation;
    if (signerName !== undefined) contract.signerName = signerName;
    if (paymentMethod !== undefined) contract.paymentMethod = paymentMethod;
    if (status !== undefined) contract.status = status;
    if (note !== undefined) contract.note = note;
    if (documentUrl !== undefined) contract.documentUrl = documentUrl;

    contract.history = contract.history || [];
    contract.history.push({
      date: new Date(),
      action: 'Cập nhật thông tin hợp đồng lao động',
    });

    await contract.save();

    if (contract.status === 'Active' && basicSalary) {
      await User.findByIdAndUpdate(contract.user, { basicSalary: Number(basicSalary) });
    }

    const updated = await Contract.findById(contract._id).populate({
      path: 'user',
      select: 'name email employeeCode department position avatar isActive',
      populate: [
        { path: 'department', select: 'name code' },
        { path: 'position', select: 'name' }
      ]
    });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Delete contract
// @route   DELETE /api/contracts/:id
exports.deleteContract = async (req, res) => {
  try {
    const contract = await Contract.findByIdAndDelete(req.params.id);
    if (!contract) return res.status(404).json({ message: 'Không tìm thấy hợp đồng' });
    res.json({ message: 'Đã xóa hợp đồng thành công' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

