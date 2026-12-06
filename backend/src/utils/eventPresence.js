const eventParticipantsMap = new Map();
const socketEventMembership = new Map();
const socketUserMap = new Map();

export function getConnectedParticipantCount(eventId) {
  if (!eventId) return 0;
  const eventKey = eventId.toString();
  return eventParticipantsMap.get(eventKey)?.size || 0;
}

export function addParticipantSocket(eventId, userId, socketId) {
  const eventKey = eventId.toString();
  const userKey = userId.toString();

  let usersMap = eventParticipantsMap.get(eventKey);
  if (!usersMap) {
    usersMap = new Map();
    eventParticipantsMap.set(eventKey, usersMap);
  }

  const existedForUser = usersMap.has(userKey);
  let userSockets = usersMap.get(userKey);
  if (!userSockets) {
    userSockets = new Set();
    usersMap.set(userKey, userSockets);
  }
  userSockets.add(socketId);

  let joinedEvents = socketEventMembership.get(socketId);
  if (!joinedEvents) {
    joinedEvents = new Set();
    socketEventMembership.set(socketId, joinedEvents);
  }
  joinedEvents.add(eventKey);
  socketUserMap.set(socketId, userKey);

  return {
    count: usersMap.size,
    changed: !existedForUser,
  };
}

export function removeParticipantSocket(eventId, userId, socketId) {
  const eventKey = eventId.toString();
  const userKey = userId.toString();

  const joinedEvents = socketEventMembership.get(socketId);
  if (joinedEvents) {
    joinedEvents.delete(eventKey);
    if (joinedEvents.size === 0) {
      socketEventMembership.delete(socketId);
      socketUserMap.delete(socketId);
    }
  }

  const usersMap = eventParticipantsMap.get(eventKey);
  if (!usersMap) {
    return { count: 0, changed: false };
  }

  const userSockets = usersMap.get(userKey);
  if (!userSockets) {
    return { count: usersMap.size, changed: false };
  }

  userSockets.delete(socketId);
  let changed = false;

  if (userSockets.size === 0) {
    usersMap.delete(userKey);
    changed = true;
    if (usersMap.size === 0) {
      eventParticipantsMap.delete(eventKey);
    }
  }

  return {
    count: eventParticipantsMap.get(eventKey)?.size || 0,
    changed,
  };
}

export function removeSocketFromAllEvents(socketId) {
  const joinedEvents = socketEventMembership.get(socketId);
  const userKey = socketUserMap.get(socketId);

  socketEventMembership.delete(socketId);
  socketUserMap.delete(socketId);

  if (!joinedEvents || !userKey) {
    return [];
  }

  const updates = [];
  for (const eventKey of joinedEvents) {
    const usersMap = eventParticipantsMap.get(eventKey);
    if (!usersMap) continue;

    const userSockets = usersMap.get(userKey);
    if (!userSockets) continue;

    userSockets.delete(socketId);
    if (userSockets.size === 0) {
      usersMap.delete(userKey);
      if (usersMap.size === 0) {
        eventParticipantsMap.delete(eventKey);
      }
      updates.push({
        eventId: eventKey,
        connectedParticipants: eventParticipantsMap.get(eventKey)?.size || 0,
      });
    }
  }

  return updates;
}

export function resetPresenceForTests() {
  eventParticipantsMap.clear();
  socketEventMembership.clear();
  socketUserMap.clear();
}
