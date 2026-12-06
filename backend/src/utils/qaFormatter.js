export function sortQaQuestions(questions = []) {
  return [...questions].sort((a, b) => {
    if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
      return Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    }
    if (Boolean(b.isHighlighted) !== Boolean(a.isHighlighted)) {
      return Number(Boolean(b.isHighlighted)) - Number(Boolean(a.isHighlighted));
    }
    if ((b.upvotesCount || 0) !== (a.upvotesCount || 0)) {
      return (b.upvotesCount || 0) - (a.upvotesCount || 0);
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function formatQuestionForBroadcast(question) {
  return {
    id: question._id.toString(),
    eventId: question.eventId?._id ? question.eventId._id.toString() : question.eventId.toString(),
    questionText: question.questionText,
    status: question.status,
    upvotesCount: Number(question.upvotesCount || 0),
    isPinned: Boolean(question.isPinned),
    isHighlighted: Boolean(question.isHighlighted),
    answerText: question.answerText || '',
    answeredAt: question.answeredAt || null,
    createdAt: question.createdAt,
    updatedAt: question.updatedAt,
  };
}

export function formatQuestionForParticipant(question, currentUserId) {
  const userIdStr = currentUserId ? currentUserId.toString() : '';
  const participantRef = question.participantId?._id
    ? question.participantId._id.toString()
    : question.participantId?.toString();
  const upvotedBy = Array.isArray(question.upvotedBy) ? question.upvotedBy : [];

  return {
    ...formatQuestionForBroadcast(question),
    hasUpvoted: Boolean(userIdStr && upvotedBy.some((id) => id.toString() === userIdStr)),
    isOwnQuestion: Boolean(userIdStr && participantRef === userIdStr),
  };
}

export function formatQuestionForOrganizer(question, extra = {}) {
  return {
    ...formatQuestionForBroadcast(question),
    organizerId: question.organizerId?._id
      ? question.organizerId._id.toString()
      : question.organizerId.toString(),
    ...extra,
  };
}
