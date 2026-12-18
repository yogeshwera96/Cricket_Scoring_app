import { TeamRole } from '@/types/database';

export interface TeamPermissions {
  canEditTeamDetails: boolean;
  canAddRemovePlayers: boolean;
  canApproveMembership: boolean;
  canAssignLeadership: boolean;
  canManageInvitations: boolean;
  canTransferOwnership: boolean;
  canEditSquad: boolean;
  canScoreAssignedMatches: boolean;
}

export function getTeamPermissions(
  role: TeamRole | null | undefined,
  canEditSquadFlag = false,
): TeamPermissions {
  if (role === 'admin') {
    return {
      canEditTeamDetails: true,
      canAddRemovePlayers: true,
      canApproveMembership: true,
      canAssignLeadership: true,
      canManageInvitations: true,
      canTransferOwnership: true,
      canEditSquad: true,
      canScoreAssignedMatches: true,
    };
  }

  if (role === 'captain' || role === 'vice_captain') {
    return {
      canEditTeamDetails: false,
      canAddRemovePlayers: false,
      canApproveMembership: false,
      canAssignLeadership: false,
      canManageInvitations: false,
      canTransferOwnership: false,
      canEditSquad: true,
      canScoreAssignedMatches: false,
    };
  }

  if (role === 'scorer') {
    return {
      canEditTeamDetails: false,
      canAddRemovePlayers: false,
      canApproveMembership: false,
      canAssignLeadership: false,
      canManageInvitations: false,
      canTransferOwnership: false,
      canEditSquad: canEditSquadFlag,
      canScoreAssignedMatches: true,
    };
  }

  return {
    canEditTeamDetails: false,
    canAddRemovePlayers: false,
    canApproveMembership: false,
    canAssignLeadership: false,
    canManageInvitations: false,
    canTransferOwnership: false,
    canEditSquad: canEditSquadFlag,
    canScoreAssignedMatches: false,
  };
}
