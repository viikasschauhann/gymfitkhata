import { Router } from 'express';
import { requireAdmin } from '../auth/auth.middleware.js';
import { getMemberById, getMembers, patchMember, patchMemberStatus, postMember } from './members.controller.js';

export const membersRouter = Router();

membersRouter.use(requireAdmin);
membersRouter.get('/', getMembers);
membersRouter.post('/', postMember);
membersRouter.get('/:memberId', getMemberById);
membersRouter.patch('/:memberId', patchMember);
membersRouter.patch('/:memberId/status', patchMemberStatus);
