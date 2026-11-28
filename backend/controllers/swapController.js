const swapService = require('../services/swapService');
const shiftService = require('../services/shiftService');
const staffService = require('../services/staffService');
const { sendError } = require('../utils/http');
const { isValidDate, today, mondayOf } = require('../utils/time');

async function describeSwaps(swaps) {
  const users = await staffService.listUsers();
  const names = {};
  users.forEach((user) => { names[user.userId] = user.name; });
  const result = [];
  for (const swap of swaps) {
    const shift = await shiftService.getShift(swap.shiftId);
    result.push({
      ...swap,
      fromName: names[swap.fromUserId] || 'Removed employee',
      toName: names[swap.toUserId] || 'Removed employee',
      shift: shift ? { date: shift.date, startTime: shift.startTime, endTime: shift.endTime, status: shift.status } : null
    });
  }
  return result;
}

async function requestSwap(req, res, next) {
  try {
    const { assignmentId, toUserId } = req.body;
    const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    if (typeof assignmentId !== 'string' || assignmentId === '' || typeof toUserId !== 'string' || toUserId === '') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Choose one of your shifts and a colleague.');
    }
    if (reason.length > 200) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Reason must be at most 200 characters.');
    }

    const assignment = await shiftService.getAssignment(assignmentId);
    if (!assignment) return sendError(res, 404, 'ASSIGNMENT_NOT_FOUND', 'Shift assignment not found.');
    if (assignment.userId !== req.user.userId) {
      return sendError(res, 403, 'FORBIDDEN', 'You can only swap your own shifts.');
    }
    const shift = await shiftService.getShift(assignment.shiftId);
    if (!shift || shift.status !== 'Scheduled') return sendError(res, 400, 'SHIFT_CANCELLED', 'This shift has been cancelled.');
    if (shift.date < today()) return sendError(res, 400, 'VALIDATION_ERROR', 'Past shifts cannot be swapped.');

    if (toUserId === req.user.userId) return sendError(res, 400, 'VALIDATION_ERROR', 'Choose a colleague, not yourself.');
    const colleague = await staffService.getUser(toUserId);
    if (!colleague) return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', 'Colleague not found.');

    const existing = (await swapService.listSwaps())
      .find((swap) => swap.assignmentId === assignmentId && swapService.PENDING.includes(swap.status));
    if (existing) return sendError(res, 400, 'SWAP_ALREADY_PENDING', 'There is already a pending swap request for this shift.');

    const problem = await shiftService.checkEligibility(colleague, shift, assignment.jobRole, { skipHeadcount: true });
    if (problem) return sendError(res, 400, 'SWAP_NOT_ALLOWED', problem);

    const swap = await swapService.createSwap({
      assignmentId,
      shiftId: shift.shiftId,
      jobRole: assignment.jobRole,
      fromUserId: req.user.userId,
      toUserId,
      reason
    });
    res.status(201).json(swap);
  } catch (error) {
    next(error);
  }
}

async function listSwaps(req, res, next) {
  try {
    const status = req.query.status;
    if (status !== undefined && !swapService.STATUSES.includes(status)) {
      return sendError(res, 400, 'VALIDATION_ERROR', `Status must be one of: ${swapService.STATUSES.join(', ')}.`);
    }
    let swaps = await swapService.listSwaps();
    if (req.user.role !== 'manager') {
      swaps = swaps.filter((swap) => swap.fromUserId === req.user.userId || swap.toUserId === req.user.userId);
    }
    if (status) swaps = swaps.filter((swap) => swap.status === status);
    res.status(200).json(await describeSwaps(swaps));
  } catch (error) {
    next(error);
  }
}

async function cancelSwap(req, res, next) {
  try {
    const swap = await swapService.getSwap(req.params.id);
    if (!swap) return sendError(res, 404, 'SWAP_NOT_FOUND', 'Swap request not found.');
    if (swap.fromUserId !== req.user.userId) return sendError(res, 403, 'FORBIDDEN', 'Only the person who asked can cancel this request.');
    if (!swapService.PENDING.includes(swap.status)) return sendError(res, 400, 'INVALID_STATUS', `This request is already ${swap.status}.`);
    const updated = await swapService.changeStatus(swap.swapId, swap.status, 'Cancelled');
    if (!updated) return sendError(res, 400, 'INVALID_STATUS', 'This request was changed by someone else. Reload the page.');
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}

async function respondToSwap(req, res, next) {
  try {
    const { decision } = req.body;
    if (decision !== 'accept' && decision !== 'decline') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Decision must be accept or decline.');
    }
    const swap = await swapService.getSwap(req.params.id);
    if (!swap) return sendError(res, 404, 'SWAP_NOT_FOUND', 'Swap request not found.');
    if (swap.toUserId !== req.user.userId) return sendError(res, 403, 'FORBIDDEN', 'Only the colleague who was asked can answer.');
    if (swap.status !== 'PendingColleague') return sendError(res, 400, 'INVALID_STATUS', `This request is already ${swap.status}.`);

    const newStatus = decision === 'accept' ? 'PendingManager' : 'Declined';
    const updated = await swapService.changeStatus(swap.swapId, 'PendingColleague', newStatus, { colleagueAnsweredAt: new Date().toISOString() });
    if (!updated) return sendError(res, 400, 'INVALID_STATUS', 'This request was changed by someone else. Reload the page.');
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}

async function decideSwap(req, res, next) {
  try {
    const { decision } = req.body;
    if (decision !== 'approve' && decision !== 'reject') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Decision must be approve or reject.');
    }
    const swap = await swapService.getSwap(req.params.id);
    if (!swap) return sendError(res, 404, 'SWAP_NOT_FOUND', 'Swap request not found.');
    if (swap.status !== 'PendingManager') {
      return sendError(res, 400, 'INVALID_STATUS', swap.status === 'PendingColleague'
        ? 'The colleague has not accepted this request yet.'
        : `This request is already ${swap.status}.`);
    }

    if (decision === 'reject') {
      const rejected = await swapService.changeStatus(swap.swapId, 'PendingManager', 'Rejected', { decidedBy: req.user.userId });
      if (!rejected) return sendError(res, 400, 'INVALID_STATUS', 'This request was changed by someone else. Reload the page.');
      return res.status(200).json(rejected);
    }

    const assignment = await shiftService.getAssignment(swap.assignmentId);
    const shift = await shiftService.getShift(swap.shiftId);
    const colleague = await staffService.getUser(swap.toUserId);
    if (!assignment || assignment.userId !== swap.fromUserId) {
      return sendError(res, 400, 'SWAP_NOT_ALLOWED', 'The original assignment no longer exists. Reject this request.');
    }
    if (!colleague) return sendError(res, 400, 'SWAP_NOT_ALLOWED', 'The colleague no longer exists. Reject this request.');
    const problem = await shiftService.checkEligibility(colleague, shift, swap.jobRole, { skipHeadcount: true });
    if (problem) return sendError(res, 400, 'SWAP_NOT_ALLOWED', `${problem} Reject this request.`);

    const moved = await shiftService.reassign(swap.assignmentId, swap.fromUserId, swap.toUserId);
    if (!moved) return sendError(res, 400, 'SWAP_NOT_ALLOWED', 'The assignment was changed by someone else. Reload the page.');

    const approved = await swapService.changeStatus(swap.swapId, 'PendingManager', 'Approved', { decidedBy: req.user.userId });
    res.status(200).json({ ...approved, assignment: moved });
  } catch (error) {
    next(error);
  }
}

async function getUncoveredShifts(req, res, next) {
  try {
    const date = req.query.weekStart || today();
    if (!isValidDate(date)) return sendError(res, 400, 'VALIDATION_ERROR', 'weekStart must be a date in the format YYYY-MM-DD.');
    res.status(200).json(await swapService.findUncoveredShifts(mondayOf(date)));
  } catch (error) {
    next(error);
  }
}

module.exports = { requestSwap, listSwaps, cancelSwap, respondToSwap, decideSwap, getUncoveredShifts };
