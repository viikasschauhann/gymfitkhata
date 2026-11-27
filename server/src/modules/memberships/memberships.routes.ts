import { Router } from 'express';
import { requireAdmin } from '../auth/auth.middleware.js';
import { getMemberMemberships, getMembershipById, postMembership, postMembershipRenewal, postMembershipTermination } from './memberships.controller.js';

export const memberMembershipsRouter = Router({ mergeParams: true });
memberMembershipsRouter.use(requireAdmin);
memberMembershipsRouter.get('/', getMemberMemberships);
memberMembershipsRouter.post('/', postMembership);

export const membershipsRouter = Router();

membershipsRouter.use(requireAdmin);
membershipsRouter.get('/:membershipId', getMembershipById);
membershipsRouter.post('/:membershipId/renew', postMembershipRenewal);
membershipsRouter.post('/:membershipId/terminate', postMembershipTermination);
