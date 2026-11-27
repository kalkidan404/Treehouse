import { Request, Response, NextFunction } from 'express';
import * as invitationService from '../services/clubInvitation.service.js';

export async function inviteUser(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id: clubId } = req.params;
    const { userId: inviteeId } = req.body;

    const invitation = await invitationService.inviteUserToClub(ownerId, clubId, inviteeId);

    res.status(201).json({
      statusCode: 201,
      success: true,
      message: 'Invitation sent.',
      data: invitation,
    });
  } catch (err) {
    next(err);
  }
}

export async function listClubInvitations(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.id;
    const { id: clubId } = req.params;

    const invitations = await invitationService.listClubPendingInvitations(ownerId, clubId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Pending club invitations retrieved.',
      data: invitations,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyInvitations(req: Request, res: Response, next: NextFunction) {
  try {
    const inviteeId = req.user!.id;
    const invitations = await invitationService.listMyInvitations(inviteeId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Your invitations retrieved.',
      data: invitations,
    });
  } catch (err) {
    next(err);
  }
}

export async function getInvitationPreview(req: Request, res: Response, next: NextFunction) {
  try {
    const inviteeId = req.user!.id;
    const { id } = req.params;
    const preview = await invitationService.getClubInvitationPreview(id, inviteeId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Club invitation preview retrieved.',
      data: preview,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptInvitation(req: Request, res: Response, next: NextFunction) {
  try {
    const inviteeId = req.user!.id;
    const { id } = req.params;

    const result = await invitationService.acceptClubInvitation(id, inviteeId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Invitation accepted! You are now a member of the club.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function declineInvitation(req: Request, res: Response, next: NextFunction) {
  try {
    const inviteeId = req.user!.id;
    const { id } = req.params;

    await invitationService.declineClubInvitation(id, inviteeId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Invitation declined.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelInvitation(req: Request, res: Response, next: NextFunction) {
  try {
    const senderId = req.user!.id;
    const { id } = req.params;

    await invitationService.cancelClubInvitation(id, senderId);

    res.json({
      statusCode: 200,
      success: true,
      message: 'Invitation cancelled.',
      data: null,
    });
  } catch (err) {
    next(err);
  }
}
