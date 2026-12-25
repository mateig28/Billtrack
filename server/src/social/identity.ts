// Who someone is to other people: handle, friend code, friendship requests, and the test friend.
import { prisma } from '../db';
import { isUniqueViolation } from '../lib/users';
import { notify } from '../notifications/notify';
import { BUDDY_HANDLE, makeFriendCode, publicHandle } from './rules';
import { SocialError, pairKey } from './service';

/** Vee, the test friend anyone can add. One account for everyone, made the first time it is asked for. */
export async function ensureBuddy() {
  const found = await prisma.user.findUnique({ where: { handle: BUDDY_HANDLE } });
  if (found) return found;
  try {
    return await prisma.user.create({
      // The dots make a username nobody can sign up with, and "!" is no password's hash.
      data: { username: 'bot.vireo.buddy', passwordHash: '!', displayName: 'Vee', handle: BUDDY_HANDLE, isBot: true, botPersona: 'punctual', ageConfirmedAt: new Date(), onboardingCompleted: true },
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    return prisma.user.findUniqueOrThrow({ where: { handle: BUDDY_HANDLE } });
  }
}

export async function ensureFriendCode(userId: string, fresh = false): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { friendCode: true } });
    if (user.friendCode && !fresh) return user.friendCode;
    const code = makeFriendCode();
    try {
      // Only fill an empty one, unless a new code was asked for: two first visits must agree.
      const { count } = await prisma.user.updateMany({ where: { id: userId, ...(!fresh && { friendCode: null }) }, data: { friendCode: code } });
      if (count) return code;
    } catch (err) {
      if (!isUniqueViolation(err) || attempt >= 4) throw err;
    }
  }
}

export async function setHandle(userId: string, handle: string) {
  const me = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { isDemo: true, handle: true } });
  if (publicHandle(me.handle) === handle) return;
  const stored = me.isDemo ? `${handle}~${userId.slice(-8)}` : handle;
  try {
    await prisma.user.update({ where: { id: userId }, data: { handle: stored } });
  } catch (err) {
    if (isUniqueViolation(err)) throw new SocialError('That handle is taken', 409);
    throw err;
  }
}

/** Exact matches only. Demo accounts and demo bots can't be found by anyone outside their own demo. */
export async function findByHandle(viewerId: string, handle: string) {
  if (handle === BUDDY_HANDLE) return ensureBuddy();
  if (handle.includes('~')) return null;
  const real = await prisma.user.findFirst({ where: { handle, isDemo: false, isBot: false } });
  return real ?? prisma.user.findFirst({ where: { demoOwnerId: viewerId, handle: { startsWith: `${handle}~` } } });
}

export const findByCode = (code: string) => prisma.user.findUnique({ where: { friendCode: code }, select: { id: true, displayName: true, handle: true, isDemo: true, isBot: true } });

export interface RequestResult {
  status: 'pending' | 'accepted';
  name: string;
  userId: string;
}

export async function sendFriendRequest(viewerId: string, targetId: string): Promise<RequestResult> {
  if (viewerId === targetId) throw new SocialError('That’s you. You’re already on good terms (hopefully).');
  const [me, target] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: viewerId } }),
    prisma.user.findUniqueOrThrow({ where: { id: targetId } }),
  ]);
  const nameOf = (u: { displayName: string | null; handle: string | null }) => u.displayName || (u.handle ? `@${publicHandle(u.handle)}` : 'A friend');
  const result = (status: 'pending' | 'accepted'): RequestResult => ({ status, name: nameOf(target), userId: target.id });

  const ownBot = target.isBot && (target.handle === BUDDY_HANDLE || target.demoOwnerId === viewerId);
  if (target.isDemo && !ownBot) throw new SocialError('That code belongs to a demo account. Add @vireo.buddy to try things out.');
  if (me.isDemo && !ownBot) throw new SocialError('The demo can’t add real people. Try @vireo.buddy, or sign up to add your friends.');

  const key = pairKey(viewerId, targetId);
  const existing = await prisma.friendship.findUnique({ where: { pairKey: key } });
  if (existing) {
    if (existing.status === 'accepted') return result('accepted');
    if (existing.status === 'blocked') {
      if (existing.blockedById === viewerId) throw new SocialError('You blocked them. Unblock first.');
      return result('pending'); // Looks sent; goes nowhere.
    }
    if (existing.addresseeId === viewerId) {
      await acceptRequest(viewerId, existing.id);
      return result('accepted');
    }
    return result('pending');
  }

  const instant = target.handle === BUDDY_HANDLE;
  try {
    await prisma.friendship.create({ data: { pairKey: key, requesterId: viewerId, addresseeId: targetId, status: instant ? 'accepted' : 'pending' } });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    return result('pending');
  }
  if (instant) return result('accepted');
  await notify(targetId, 'friend_request', { title: `${nameOf(me)} wants to be friends`, body: 'Say yes and you can split things fairly.', link: '/friends?tab=feed&filter=action' });
  return result('pending');
}

export async function acceptRequest(userId: string, id: string) {
  const { count } = await prisma.friendship.updateMany({ where: { id, addresseeId: userId, status: 'pending' }, data: { status: 'accepted' } });
  if (!count) throw new SocialError('That request is gone', 404);
  const row = await prisma.friendship.findUniqueOrThrow({ where: { id } });
  const me = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true, handle: true } });
  await notify(row.requesterId, 'friend_accepted', { title: `${me.displayName || `@${publicHandle(me.handle)}`} accepted your request`, body: 'Time to split something.', link: `/friends?person=${userId}`, dedupeKey: `friend:${row.id}` });
}

export async function blockUser(userId: string, otherId: string) {
  const key = pairKey(userId, otherId);
  const existing = await prisma.friendship.findUnique({ where: { pairKey: key } });
  if (!existing) throw new SocialError('There’s nobody there to block', 404);
  if (existing.status === 'blocked') return;
  await prisma.friendship.update({ where: { pairKey: key }, data: { status: 'blocked', blockedById: userId } });
}
