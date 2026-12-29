import { ClanMemberRole } from '../types/game';

export const CLAN_MEMBER_LIMITS = [8, 15, 28, 35, 48, 55] as const;
export type ClanMemberLimit = (typeof CLAN_MEMBER_LIMITS)[number];

export interface ClanColorOption {
  id: string;
  label: string;
  hex: string;
}

export const CLAN_COLORS: ClanColorOption[] = [
  { id: 'sky', label: 'Sky Blue', hex: '#38bdf8' },
  { id: 'amber', label: 'Solar Gold', hex: '#f59e0b' },
  { id: 'crimson', label: 'Crimson', hex: '#ef4444' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'violet', label: 'Violet', hex: '#8b5cf6' },
  { id: 'rose', label: 'Neon Rose', hex: '#f43f5e' },
  { id: 'cyan', label: 'Cyber Cyan', hex: '#06b6d4' },
  { id: 'lime', label: 'Toxic Lime', hex: '#84cc16' },
  { id: 'orange', label: 'Blaze', hex: '#f97316' },
  { id: 'indigo', label: 'Indigo', hex: '#6366f1' },
  { id: 'fuchsia', label: 'Plasma', hex: '#d946ef' },
  { id: 'silver', label: 'Titanium', hex: '#cbd5e1' },
];

export const CLAN_ROLE_RANK: Record<ClanMemberRole, number> = {
  leader: 4,
  co_op: 3,
  manager: 2,
  member: 1,
};

export const CLAN_ROLE_LABEL: Record<ClanMemberRole, string> = {
  leader: 'Leader',
  co_op: 'Co-Op',
  manager: 'Manager',
  member: 'Member',
};

export function canKickTarget(actorRole: ClanMemberRole, targetRole: ClanMemberRole): boolean {
  if (targetRole === 'leader') return false;
  return CLAN_ROLE_RANK[actorRole] > CLAN_ROLE_RANK[targetRole];
}

export function canChangeRoleOf(actorRole: ClanMemberRole, targetRole: ClanMemberRole): boolean {
  if (targetRole === 'leader') return false;
  if (actorRole === 'leader') return true;
  if (actorRole === 'co_op') return targetRole === 'manager' || targetRole === 'member';
  return false;
}

export function getAllowedRolesToAssign(actorRole: ClanMemberRole): ClanMemberRole[] {
  if (actorRole === 'leader') return ['co_op', 'manager', 'member'];
  if (actorRole === 'co_op') return ['manager', 'member'];
  return [];
}
